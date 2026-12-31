"""원본 GLB(kankandara/models) → 로블록스용 GLB(roblox/models). 쓰는 법: python textures.py && python models.py
- 길이는 미리 스터드로 바꿔 둔다(1m = 3.57). Importer의 Scale Unit은 모두 기본값 Studs.
- 메시 하나에 재질 하나, 삼각형 20,000개 이하, 뼈 영향 4개 이하, UV는 한 벌만 0~1 안.
- 뼈의 회전과 크기는 초기화하고, 원점에 영향 없는 Root 뼈를 둔다. 원래 쉬는 회전은 Rigs.luau에 남긴다.
- 정점 색 = 그늘(AO) × 이끼. 웹판 셰이더가 하던 일을 굽는다."""
import json, math, os, re, sys, numpy as np
from collections import defaultdict
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from glb import load, acc, norm, worlds, Writer
H = os.path.dirname(os.path.abspath(__file__)); SRC = H + '/../../../models/'; OUT = H + '/../../models/'; TEX = H + '/../../textures/'; DATA = H + '/../../../data/'
K = 3.57; LIMIT = 20000; MATS = json.load(open(H + '/materials.json')); L2S = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
MOSS = {'bark_s': 1, 'bark_p': .8, 'bark_f': 1, 'rock': 1.1, 'stone': 1, 'log': 1.1, 'stump': 1, 'root': 1, 'root2': 1, 'beam': .35, 'wood': .3, 'cedar': .5}
os.makedirs(OUT, exist_ok=True)

class M:  # 메시 조각
    F = ('p', 'n', 'uv', 'c', 'J', 'W')
    def __init__(s, p, n, uv, t, c=None, J=None, W=None): s.p, s.n, s.uv, s.t, s.c, s.J, s.W = np.asarray(p, float), np.asarray(n, float), np.asarray(uv, float), np.asarray(t, int).reshape(-1, 3), c, J, W
    def copy(s): return M(*(None if v is None else v.copy() for v in (s.p, s.n, s.uv, s.t, s.c, s.J, s.W)))
    def xf(s, m):  # 4x4로 옮긴 사본
        m = np.asarray(m, float).reshape(4, 4); o = s.copy(); o.p = s.p @ m[:3, :3].T + m[:3, 3]; q = s.n @ np.linalg.inv(m[:3, :3]); o.n = q / np.maximum(np.linalg.norm(q, axis=1, keepdims=True), 1e-9)
        if np.linalg.det(m[:3, :3]) < 0: o.t = o.t[:, ::-1]
        return o
    def sub(s, k):  # 삼각형 일부만
        t = s.t[k]; u, i = np.unique(t, return_inverse=True); return M(s.p[u], s.n[u], s.uv[u], i.reshape(-1, 3), *(None if v is None else v[u] for v in (s.c, s.J, s.W)))
def join(L):
    L = [m for m in L if m is not None and len(m.t)]
    if not L: return None
    o = np.cumsum([0] + [len(m.p) for m in L]); c = lambda k: None if getattr(L[0], k) is None else np.concatenate([getattr(m, k) for m in L]); return M(c('p'), c('n'), c('uv'), np.concatenate([m.t + o[i] for i, m in enumerate(L)]), c('c'), c('J'), c('W'))
def cm(a): return np.array(a, float).reshape(4, 4).T  # three.js 행렬(세로 우선)

def comps(m):
    n = len(m.p); e = np.concatenate([m.t[:, [0, 1]], m.t[:, [1, 2]]]); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), directed=False)[1]
def fituv(m, free=True, stretch=1.35):
    """조각마다 UV를 0~1로 옮긴다. 자유롭게 밀어도 되는 무늬(free)는 밀거나 살짝 줄이고, 그래도 넘치면 자른다."""
    m = m.copy(); lab = comps(m); k = lab.max() + 1
    for a in (0, 1):
        lo = np.full(k, 1e9); hi = np.full(k, -1e9); np.minimum.at(lo, lab, m.uv[:, a]); np.maximum.at(hi, lab, m.uv[:, a]); ext = hi - lo; base = np.floor(lo + 1e-4); inside = hi - base <= 1 + 1e-3; off = base.copy(); sc = np.ones(k)
        if free: f = ~inside & (ext <= stretch); off[f] = lo[f]; sc[f] = np.minimum(1, 1 / np.maximum(ext[f], 1e-9))
        m.uv[:, a] = (m.uv[:, a] - off[lab]) * sc[lab]
    for a in (0, 1): m = cut(m, a)
    m.uv = np.clip(m.uv, 0, 1); return m
def cut(m, a, eps=1e-3):
    """UV 축 a의 정수 선에서 삼각형을 자르고 0~1로 되돌린다."""
    u = m.uv[:, a]; tu = u[m.t]; lo = np.floor(tu.min(1) + eps); hi = np.ceil(tu.max(1) - eps); bad = hi - lo > 1
    if not bad.any() and (lo == 0).all(): return m
    P, N, U, C, J, W = [], [], [], [], [], []; T = []; key = {}
    def vert(w, ids, cell):  # 꼭짓점 섞기
        ky = (cell,) + tuple(sorted((int(i), round(float(x), 5)) for i, x in zip(ids, w) if x > 1e-6))
        if ky in key: return key[ky]
        w = np.asarray(w)[:, None]; P.append((m.p[ids] * w).sum(0)); n = (m.n[ids] * w).sum(0); N.append(n / max(np.linalg.norm(n), 1e-9)); q = (m.uv[ids] * w).sum(0); q[a] -= cell; U.append(q)
        if m.c is not None: C.append((m.c[ids] * w).sum(0))
        if m.J is not None:
            d = defaultdict(float)
            for i, x in zip(ids, w[:, 0]):
                for b, y in zip(m.J[i], m.W[i]): d[int(b)] += x * y
            e = sorted(d.items(), key=lambda q: -q[1])[:4]; e += [(0, 0)] * (4 - len(e)); s = sum(y for _, y in e); J.append([b for b, _ in e]); W.append([y / s for _, y in e])
        key[ky] = len(P) - 1; return key[ky]
    I = np.eye(3)
    for t, l, h, b in zip(m.t, lo, hi, bad):
        if not b: T.append([vert(I[i], t, l) for i in range(3)]); continue
        poly = [I[0], I[1], I[2]]; uu = u[t]
        for c in np.arange(l, h):
            q = poly
            for side, line in ((1, c), (-1, c + 1)):
                r = []
                for i in range(len(q)):
                    A, B = q[i], q[(i + 1) % len(q)]; da, db = side * (A @ uu - line), side * (B @ uu - line)
                    if da >= -1e-9: r.append(A)
                    if (da > 1e-9 and db < -1e-9) or (da < -1e-9 and db > 1e-9): r.append(A + (B - A) * (da / (da - db)))
                q = r
                if len(q) < 3: break
            if len(q) < 3: continue
            v = [vert(x, t, c) for x in q]
            for i in range(1, len(v) - 1):
                if len({v[0], v[i], v[i + 1]}) == 3: T.append([v[0], v[i], v[i + 1]])
    return M(np.array(P), np.array(N), np.array(U), np.array(T), np.array(C) if C else None, np.array(J) if J else None, np.array(W) if W else None)

def hashn(p, f):  # 매끈한 자리별 난수 0~1
    q = p * f; return .5 + .25 * (np.sin(q[:, 0] * 2.1 + q[:, 1] * 1.3) * np.cos(q[:, 2] * 1.7 - q[:, 1] * .9) + np.sin(q[:, 0] * 4.7 + q[:, 2] * 3.9 + 1.3) * .8 * np.cos(q[:, 1] * 3.1 + 2.1))
def bake(m, mat):
    """웹 정점 색(r=그늘, g=이끼) → 색."""
    c = m.c if m.c is not None else np.tile([1., 0, 0], (len(m.p), 1)); ao = np.clip(c[:, 0], 0, 1)[:, None]; f = np.ones((len(m.p), 3)); k = c[:, 1] * MOSS.get(mat, 0)
    if MOSS.get(mat) and k.max() > .01:
        avg = np.array(MATS[mat]['avg']); x = np.clip((k * (.55 + .9 * hashn(m.p, 2.4)) + np.clip(m.n[:, 1], 0, 1) * k * .35 - .25) / .55, 0, 1); x = (x * x * (3 - 2 * x) * .85)[:, None]; f = 1 - x + x * np.clip(np.array([.055, .095, .022]) / avg, 0, 1)
    m.c = L2S(np.clip(f * ao, 0, 1)); return m

INFO = {}; RIGS = {}
def pick(f, prims=('house',)): return f
def read(f):
    """이름 → [(재질, M)] (정점 색은 웹 뜻 그대로 r=그늘 g=이끼)"""
    j, B = load(SRC + f); wd = worlds(j); par = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}; out = defaultdict(list)
    for i, n in enumerate(j['nodes']):
        if 'mesh' not in n: continue
        r = i
        while r in par: r = par[r]
        for p in j['meshes'][n['mesh']]['primitives']:
            A = p['attributes']; c = norm(acc(j, B, A['COLOR_0']))[:, :3] if 'COLOR_0' in A else None; m = M(acc(j, B, A['POSITION']), acc(j, B, A['NORMAL']), acc(j, B, A['TEXCOORD_0']), acc(j, B, p['indices']).astype(int).reshape(-1, 3), c); out[j['nodes'][r]['name']].append((j['materials'][p['material']]['name'], m.xf(wd[i])))
    return out
class File:
    def __init__(s, name, group, note): s.w = Writer(); s.name = name; s.m = {}; s.info = INFO[name] = {'group': group, 'unit': 'Studs', 'scale': '이미 1m = 3.57스터드로 바꿔 둠', 'note': note, 'meshes': {}}
    def mat(s, n):
        if n in s.m: return s.m[n]
        d = MATS[n]; o = {'name': n, 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': 1 if d.get('rough') else d.get('roughness', .9)}, 'doubleSided': bool(d.get('double'))}
        if 'flat' in d: o['pbrMetallicRoughness']['baseColorFactor'] = [*[float(x) for x in np.where(np.array(d['flat']) <= .04045, np.array(d['flat']) / 12.92, ((np.array(d['flat']) + .055) / 1.055) ** 2.4)], 1]
        else:
            t = lambda k: {'index': s.w.image(TEX + d[k], d[k].rsplit('.', 1)[0])}; o['pbrMetallicRoughness']['baseColorTexture'] = t('color')
            if d.get('normal'): o['normalTexture'] = t('normal')
            if d.get('rough'): o['pbrMetallicRoughness']['metallicRoughnessTexture'] = t('rough')
            if d.get('alpha'): o['alphaMode'] = 'BLEND' if n == 'ground_path' else 'MASK'; o.update({} if n == 'ground_path' else {'alphaCutoff': .42})
        s.w.j['materials'].append(o); s.m[n] = len(s.w.j['materials']) - 1; return s.m[n]
    def add(s, obj, mat, m, skin=None, free=True, do=True, parent=None):
        if m is None or not len(m.t): return
        if do: m = bake(m, mat)
        if 'flat' in MATS[mat]: m.uv = np.zeros_like(m.uv) + .5  # 그림이 없으니 UV도 필요 없다
        else: m = fituv(m, free)
        a = m.p[m.t]; ok = np.linalg.norm(np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0]), axis=1) > 1e-12; m = m.sub(ok)
        parts = [m] if len(m.t) <= LIMIT else split(m); name = f'{obj}__{mat}'
        for i, q in enumerate(parts):
            nm = name if len(parts) == 1 else f'{name}_{"ab cdef"[i] if i < 2 else "cdef"[i - 2]}'; q = q.copy(); q.p = q.p * K; s.w.mesh(nm, q, s.mat(mat), skin, parent); lo, hi = q.p.min(0), q.p.max(0)
            s.info['meshes'][nm] = {'obj': obj, 'mat': mat, 'tri': len(q.t), 'vert': len(q.p), 'center': [round(float(x), 4) for x in (lo + hi) / 2], 'size': [round(float(x), 4) for x in hi - lo], **({'infl': int((q.W > 0).sum(1).max())} if q.W is not None else {})}
    def axis(s):  # 원점과 방향 표시: 가져온 뒤 크기·방향·원점을 재는 데 쓰고 지운다
        c = .5 * np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]); f = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]; t = [x for a, b, d, e in f for x in ((a, b, d), (a, d, e))]
        for n, p in (('axis_o', (0, 0, 0)), ('axis_x', (10, 0, 0)), ('axis_z', (0, 0, 10))): m = M((c * .2 + np.array(p)) / K, c / np.linalg.norm(c, axis=1, keepdims=True), np.full((8, 2), .5), t, np.ones((8, 3))); s.add(n, 'dark', m, do=False)
    def save(s): s.w.save(OUT + s.name + '.glb'); b = os.path.getsize(OUT + s.name + '.glb'); s.info['tri'] = sum(m['tri'] for m in s.info['meshes'].values()); s.info['bytes'] = b; print(f"{s.name:12s} 메시 {len(s.info['meshes']):3d} 삼각형 {s.info['tri']:6d} 최대 {max(m['tri'] for m in s.info['meshes'].values()):6d} {b/1e6:.1f}MB")
def split(m):
    """이어진 조각(머리카락 다발 등)을 자르지 않고 두 무리로 나눈다: 뒤쪽과 앞쪽"""
    lab = comps(m); tl = lab[m.t[:, 0]]; k = lab.max() + 1; z = np.array([m.p[lab == i, 2].mean() for i in range(k)]); cnt = np.bincount(tl, minlength=k); o = np.argsort(z); half = np.cumsum(cnt[o]) <= len(m.t) / 2; g = np.zeros(k, bool); g[o[half]] = True; r = []
    for q in (m.sub(g[tl]), m.sub(~g[tl])): r += [q] if len(q.t) <= LIMIT else split(q)
    return r

# ── 캐릭터 ──
def quat(R):
    U, _, V = np.linalg.svd(R); R = U @ V; q = np.array([1 + R[0, 0] - R[1, 1] - R[2, 2], 1 - R[0, 0] + R[1, 1] - R[2, 2], 1 - R[0, 0] - R[1, 1] + R[2, 2], 1 + R[0, 0] + R[1, 1] + R[2, 2]]); i = int(np.argmax(q)); s = math.sqrt(q[i]) * 2; a, b, c, d = R[2, 1], R[1, 2], R[0, 2], R[2, 0]; e, f = R[1, 0], R[0, 1]
    r = {3: ((a - b) / s, (c - d) / s, (e - f) / s, s / 4), 0: (s / 4, (f + e) / s, (c + d) / s, (a - b) / s), 1: ((f + e) / s, s / 4, (b + a) / s, (c - d) / s), 2: ((c + d) / s, (b + a) / s, s / 4, (e - f) / s)}[i]; return np.array(r)
def rig(src, name, group, note, keep=None, only=None, short=None, big=1):
    """keep(뼈 이름) → 남길 뼈인가. 안 남기는 뼈의 영향은 가장 가까운 남는 조상에게 준다."""
    j, B = load(SRC + src + '.glb'); wd = worlds(j); sk = j['skins'][0]; jn = [j['nodes'][i]['name'].replace(' ', '_') for i in sk['joints']]; ib = acc(j, B, sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); par = {c: i for i, n in enumerate(j['nodes']) for c in n.get('children', [])}; idx = {n: i for i, n in enumerate(sk['joints'])}
    pj = [idx.get(par.get(i), -1) for i in sk['joints']]; keep = keep or (lambda n: True); kept = [i for i, n in enumerate(jn) if keep(n)]; up = {}
    for i in range(len(jn)):
        q = i
        while q >= 0 and not keep(jn[q]): q = pj[q]
        up[i] = q
    lost = [i for i in up if up[i] < 0]
    for i in lost: up[i] = kept[0]
    G = [wd[i] for i in sk['joints']]; pos = {i: G[i][:3, 3] for i in kept}; new = {i: k + 1 for k, i in enumerate(kept)}  # 0번은 Root
    f = File(name, group, note); w = f.w; root = len(w.j['nodes']); w.j['nodes'].append({'name': 'Root', 'translation': [0, 0, 0]}); nodes = {-1: root}; bones = []
    for i in kept:
        q = pj[i]
        while q >= 0 and q not in new: q = pj[q]
        o = pos[i] - (pos[q] if q >= 0 else 0); w.j['nodes'].append({'name': jn[i], 'translation': [float(x) for x in o * K * big]}); nodes[i] = len(w.j['nodes']) - 1; w.j['nodes'][nodes[q]].setdefault('children', []).append(nodes[i])
        sc = np.linalg.norm(G[i][:3, :3], axis=0); assert abs(sc - 1).max() < .02, (jn[i], sc); bones.append([jn[i], new[q] if q >= 0 else 0, *pos[i], *quat(G[i][:3, :3] / sc)])
    w.j['scenes'][0]['nodes'].append(root); ibm = np.tile(np.eye(4), (len(kept) + 1, 1, 1))
    for i in kept: ibm[new[i], :3, 3] = -pos[i] * K * big
    w.j['skins'] = [{'name': name, 'skeleton': root, 'joints': [root] + [nodes[i] for i in kept], 'inverseBindMatrices': w.accessor(ibm.transpose(0, 2, 1).reshape(-1, 16), 'MAT4', 5126)}]
    S = np.array([G[i] @ ib[i] for i in range(len(jn))]); remap = np.array([new[up[i]] for i in range(len(jn))])
    for n in j['nodes']:
        if 'mesh' not in n: continue
        for p in j['meshes'][n['mesh']]['primitives']:
            mt = j['materials'][p['material']]['name']; mt = 'spec_frame' if 'spectacles' in mt else mt
            if only and not only(mt): continue
            A = p['attributes']; P = acc(j, B, A['POSITION']).astype(float); N = acc(j, B, A['NORMAL']).astype(float); J = acc(j, B, A['JOINTS_0']).astype(int); W = norm(acc(j, B, A['WEIGHTS_0'])); W /= W.sum(1, keepdims=True); X = np.einsum('vk,vkab->vab', W, S[J]); P2 = np.einsum('vab,vb->va', X[:, :3, :3], P) + X[:, :3, 3]; N2 = np.einsum('vab,vb->va', X[:, :3, :3], N); N2 /= np.maximum(np.linalg.norm(N2, axis=1, keepdims=True), 1e-9)
            if lost: lw = W[np.isin(J, lost)].sum(); lw > .01 and print('  ', mt, '없앤 뼈의 영향 합', round(float(lw), 2), '/', len(W))
            J2 = np.zeros_like(J); W2 = np.zeros_like(W)
            for v in range(len(P)):
                d = defaultdict(float)
                for b, x in zip(J[v], W[v]):
                    if x > 1e-4: d[remap[b]] += x
                e = sorted(d.items(), key=lambda q: -q[1])[:4]; s = sum(x for _, x in e)
                for k, (b, x) in enumerate(e): J2[v, k] = b; W2[v, k] = x / s
            m = M(P2 * big, N2, acc(j, B, A['TEXCOORD_0']), acc(j, B, p['indices']).astype(int).reshape(-1, 3), None, J2, W2); f.add(name, mt, m, skin=0, free=False, do=False)
    f.info['bones'] = len(kept) + 1; f.info['bonesWeb'] = len(jn); f.info['short'] = short; RIGS[name] = bones; f.save()
def chars():
    tip = re.compile(r'Finger\d2$'); night1 = lambda n: not n.startswith('Tail') and not tip.search(n)
    rig('kankandara', 'kankandara', 'night1', '칸칸다라 윗몸(첫째 밤, 둘째 밤 공용). 손가락 끝마디 30개와 꼬리 뼈 46개를 뺐다', night1, lambda m: m != 'kk_scale')
    rig('kankandara', 'kk_tail', 'later', '칸칸다라 뱀 몸(둘째 밤). 윗몸과 같은 자리에 겹쳐 놓는다', lambda n: n == 'Pelvis' or n.startswith('Tail'), lambda m: m == 'kk_scale')
    for n in ('susumu', 'hiroshi', 'yutaka'): rig(n, n, 'night1', '주인공. 웹판처럼 1.09배로 키워 둠', big=1.09)
    for n in ('man1', 'man2'): rig(n, n, 'night1', '산 입구에서 기다리는 어른', lambda b: not tip.search(b))
    for n in ('fumi', 'mother'): rig(n, n, 'later', '이튿날부터 나온다', lambda b: not tip.search(b))

# ── 숲 ──
def forest():
    P = read('forest.glb'); f = File('forest', 'night1', '나무(이름 끝 _l0 가까운 것, _l1 먼 것)와 풀·돌·뿌리. 원점에 겹쳐 있다: 틀로만 쓴다'); f.axis()
    for n, L in P.items():
        for mt, m in L:
            if n.endswith('_l1') and mt.startswith(('bark', 'log')): m.uv = m.uv * .5  # 먼 나무 껍질은 무늬를 크게 써서 덜 자른다
            f.add(n, mt, m)
    f.save()

# ── 물건 ──
def cyl(r0, r1, h, seg, y0=0, cap=True):  # y0에서 위로 h
    P, N, U, T = [], [], [], []
    for i in range(seg + 1):
        a = i / seg * 2 * math.pi
        for k, (r, y) in enumerate(((r0, y0), (r1, y0 + h))): P.append((math.cos(a) * r, y, math.sin(a) * r)); N.append((math.cos(a), 0, math.sin(a))); U.append((i / seg * .5, k))
        if i: b = i * 2; T += [(b - 2, b - 1, b), (b, b - 1, b + 1)]
    if cap:
        c = len(P); P.append((0, y0 + h, 0)); N.append((0, 1, 0)); U.append((.5, .5))
        for i in range(seg + 1): a = i / seg * 2 * math.pi; P.append((math.cos(a) * r1, y0 + h, math.sin(a) * r1)); N.append((0, 1, 0)); U.append((.5 + .3 * math.cos(a), .5 + .3 * math.sin(a)))
        T += [(c, c + i + 2, c + i + 1) for i in range(seg)]
    return M(P, N, U, T, np.tile([1., 0, 0], (len(P), 1)))
def bead(r, a=6, b=4):  # 먼 방울
    P, N, U, T = [], [], [], []
    for i in range(b + 1):
        for k in range(a + 1): t, q = i / b * math.pi, k / a * 2 * math.pi; n = (math.sin(t) * math.cos(q), math.cos(t), math.sin(t) * math.sin(q)); N.append(n); P.append((n[0] * r, n[1] * r - r * 1.25, n[2] * r)); U.append((k / a, i / b))
    for i in range(b):
        for k in range(a): x = i * (a + 1) + k; T += [(x, x + 1, x + a + 1), (x + 1, x + a + 2, x + a + 1)]
    return M(P, N, U, T, np.tile([1., 0, 0], (len(P), 1)))
def rope4(m): m = m.copy(); m.uv[:, 0] *= .25; return m  # 밧줄 그림에는 반복이 네 번 들어 있다
def fixrope(L): return [(mt, rope4(m) if mt == 'rope' else m) for mt, m in L]
ST = json.load(open(H + '/stage.json')); BE = {k: [cm(a) for a in v] for k, v in ST['bells'].items()}; BR = {'bell_s': .032, 'bell_m': .05, 'bell_b': .085}
def geo(o): c = np.tile([1., 0, 0], (len(o['p']) // 3, 1)); u = np.array(o['uv']).reshape(-1, 2); r = o.get('rep', [1, 1, 0, 0]); return M(np.array(o['p']).reshape(-1, 3), np.array(o['n']).reshape(-1, 3), u * r[:2] + r[2:], o['i'], c)
def shide(): m = geo({**ST['shide']}); g = ST['shide']; m.c[:, 0] = 1; return m
def props():
    P = read('props.glb'); f = File('props', 'night1', '물건 틀. 원점에 겹쳐 있다: 틀로만 쓴다'); f.axis(); near = {k: P[k] for k in BE}
    for n, L in P.items():
        if n.startswith('fence'): continue
        L = dict(fixrope(L))
        if n == 'bellpost':  # 방울 일곱 개를 달아 둔다(웹판은 따로 붙인다)
            R = np.random.default_rng(77); bl = defaultdict(list)
            for k, b in enumerate(['bell_b', 'bell_m', 'bell_m', 'bell_s', 'bell_b', 'bell_m', 'bell_s']):
                a = R.uniform(0, 6.28); c, s = math.cos(a) * 1.15, math.sin(a) * 1.15; X = np.array([[c, 0, s, R.uniform(-.035, .035)], [0, 1.15, 0, 2.0 - k * .15], [-s, 0, c, R.uniform(-.035, .035)], [0, 0, 0, 1]])
                for mt, m in near[b]: bl[mt].append(m.xf(X))
            for mt, a in bl.items(): L[mt] = join(([L[mt]] if mt in L else []) + a)
        for mt, m in L.items(): f.add(n, mt, m)
    f.add('stake', 'wood', cyl(.032, .022, 1, 6)); f.add('shide', 'paper', shide()); f.save()

# ── 무대: 첫째 밤 자리 그대로 놓인 것 ──
def stage():
    P = read('props.glb'); f = File('stage', 'night1', '울타리·방울 줄·금줄. 세상 좌표 그대로라 원점을 (0,0,0)에 맞춰 놓는다'); f.axis(); near = {k: P[k] for k in BE}; far = {k: bead(r) for k, r in BR.items()}; mid = {k: bead(r, 9, 6) for k, r in BR.items()}; segs = ST['segs']; n = len(segs)
    ctr = np.array([cm(s['m'])[:3, 3] + cm(s['m'])[:3, 0] * 1.91 for s in segs]); posts = np.array(ST['bellP']); RP = [geo(r) for r in ST['ropes']]; G = defaultdict(list); chunk = lambda i: 'fence_%d' % (i * 8 // n)
    climb = lambda x, z: abs(x) < 6 and abs(z - 22) < 1.5
    for i, s in enumerate(segs):  # 넘는 자리(북쪽 문 앞)만 가까운 모양으로
        c = climb(ctr[i][0], ctr[i][2]) or climb(ctr[i][0] - 2, ctr[i][2]) or climb(ctr[i][0] + 2, ctr[i][2])
        for mt, m in fixrope(P[('fence1_l0' if s['v'] else 'fence0_l0') if c else 'fence0_l1']):
            if not c and mt in ('rust', 'wood'): m = m.copy(); m.uv *= .3
            G['fence_climb' if c else chunk(i), mt].append(m.xf(cm(s['m'])))
    cnt = defaultdict(int)
    for k, L in BE.items():
        for X in L:
            p = X[:3, 3]
            if np.hypot(posts[:, 0] - p[0], posts[:, 2] - p[2]).min() < .12: cnt['post'] += 1; continue  # 방울 기둥은 틀에 들어 있다
            d = np.hypot(ctr[:, 0] - p[0], ctr[:, 2] - p[2]); i = int(d.argmin()); dr = [np.linalg.norm(r.p - p, axis=1).min() for r in RP]
            if min(dr) < d[i] and min(dr) < .4: g = 'ropes_%d' % (int(np.argmin(dr)) * 3 // len(RP)); hi = False; cnt['rope'] += 1
            else: hi = climb(p[0], p[2]); g = 'fence_climb' if hi else chunk(i); cnt['fence'] += 1
            for mt, m in (near[k] if hi else [('brass', (mid if g[0] == 'r' else far)[k])]): G[g, mt].append(m.xf(X))
    for i, r in enumerate(RP): G['ropes_%d' % (i * 3 // len(RP)), 'rope'].append(rope4(r))
    sh = shide()
    for a in ST['shideG'][0]: X = cm(a); p = X[:3, 3]; i = int(np.hypot(ctr[:, 0] - p[0], ctr[:, 2] - p[2]).argmin()); G['fence_climb' if climb(p[0], p[2]) else chunk(i), 'paper'].append(sh.xf(X))
    for i, L in enumerate(ST['shideG'][1:16]): [G['ropes_%d' % (i * 3 // len(RP)), 'paper'].append(sh.xf(cm(a))) for a in L]
    for i, (p, s) in enumerate(ST['stakes']): X = np.diag([*s, 1.]); X[:3, 3] = p; G['ropes_%d' % (i // 2 * 3 // len(RP)), 'wood'].append(cyl(.032, .022, 1, 6, -.5).xf(X))
    for r in ST['sacred']: G['sacred', 'rope'].append(rope4(geo(r)))
    for L in ST['shideCast']: [G['sacred', 'paper'].append(sh.xf(cm(a))) for a in L]
    for l in ST['wires']:  # 전깃줄
        p = np.array(l).reshape(-1, 3); r = .012; V, N, T = [], [], []
        for q in p:
            for a in range(3): d = (0, math.cos(a * 2.094), math.sin(a * 2.094)); V.append(q + r * np.array(d)); N.append(d)
        for i in range(len(p) - 1):
            for a in range(3): x, y = i * 3 + a, i * 3 + (a + 1) % 3; T += [(x, y, x + 3), (y, y + 3, x + 3)]
        G['wires', 'wire'].append(M(V, N, np.full((len(V), 2), .5), T, np.tile([1., 0, 0], (len(V), 1))))
    print('  방울', dict(cnt))
    for (g, mt), L in sorted(G.items()): f.add(g, mt, join(L))
    f.save()

# ── 땅 ──
def ground():
    import base64
    mp = json.load(open(DATA + 'map.json')); g = mp['ground']; key = next(k for k in g if isinstance(g[k], str)); h = np.frombuffer(base64.b64decode(g[key]), '<u2').reshape(g['nz'], g['nx']) / 65535 * (g['max'] - g['min']) + g['min']; x0, z0, st = g['x0'], g['z0'], g['step']
    def bil(x, z):
        fx = np.clip((np.asarray(x, float) - x0) / st, 0, g['nx'] - 1.001); fz = np.clip((np.asarray(z, float) - z0) / st, 0, g['nz'] - 1.001); i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j; return (h[j, i] * (1 - u) + h[j, i + 1] * u) * (1 - v) + (h[j + 1, i] * (1 - u) + h[j + 1, i + 1] * u) * v
    def tri(x, z):  # 실제로 그려지는 땅(칸마다 삼각형 둘, 대각선은 (i+1,j)-(i,j+1))
        fx = np.clip((np.asarray(x, float) - x0) / st, 0, g['nx'] - 1.001); fz = np.clip((np.asarray(z, float) - z0) / st, 0, g['nz'] - 1.001); i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j; a, b, c, d = h[j, i], h[j, i + 1], h[j + 1, i], h[j + 1, i + 1]; return np.where(u + v <= 1, a + (b - a) * u + (c - a) * v, d + (c - d) * (1 - u) + (b - d) * (1 - v))
    def nor(x, z): e = .7; n = np.stack([bil(x - e, z) - bil(x + e, z), np.full(np.shape(x), 2 * e), bil(x, z - e) - bil(x, z + e)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
    mk = ST['mask']; G = np.array([int(c, 16) for c in mk['g']]).reshape(mk['H'], mk['W']) / 15
    def ao(x, z): i = np.clip((x - mk['x0']).astype(int), 0, mk['W'] - 1); j = np.clip((z - mk['z0']).astype(int), 0, mk['H'] - 1); return G[j, i]
    def color(p, soil):  # 나무 밑 그늘, 이끼 얼룩, 큰 얼룩
        nz = hashn(p, .9); q = 1 - ao(p[:, 0], p[:, 2]) * .62; mo = np.clip((hashn(p + 7, .4) - .5) / .3, 0, 1)[:, None] * (0 if soil else .55); av = np.array(MATS['ground_leaf']['avg']); f = (1 - mo) + mo * np.clip(np.array([.045, .075, .018]) / av, 0, 1); return L2S(np.clip(f * (q * (.76 + .48 * nz))[:, None], 0, 1))
    f = File('ground', 'night1', '땅(39m 조각), 산길과 마당. 세상 좌표 그대로라 원점을 (0,0,0)에 맞춰 놓는다'); f.axis(); PX = 3; X0, X1, Z0, Z1, S = -78, 78, -114, 186, 39
    for a in range(X0, X1, S):
        for b in range(Z0, Z1, S):
            L = []; xe, ze = min(a + S, X1), min(b + S, Z1)
            for cx in range(a, xe, PX):  # 무늬 한 칸(3m)과 땅 격자(2m)의 선이 모두 모서리가 되게
                for cz in range(b, ze, PX):
                    xs = sorted({cx, cx + PX} | {x for x in range(cx, cx + PX) if (x - x0) % st == 0}); zs = sorted({cz, cz + PX} | {z for z in range(cz, cz + PX) if (z - z0) % st == 0}); XX, ZZ = np.meshgrid(xs, zs); x, z = XX.ravel().astype(float), ZZ.ravel().astype(float); nx = len(xs); T = []
                    for j in range(len(zs) - 1):
                        for i in range(nx - 1):
                            k = j * nx + i; T += [(k, k + nx, k + 1), (k + 1, k + nx, k + nx + 1)]
                    p = np.stack([x, tri(x, z), z], 1); L.append(M(p, nor(x, z), np.stack([(x - cx) / PX, (z - cz) / PX], 1), T, color(p, 0)))
            f.add('ground_%d_%d' % ((a - X0) // S, (b - Z0) // S), 'ground_leaf', join(L), do=False)
    UP = .02
    def rib(pts, half, step=.8):  # 산길 띠: u는 가로, v는 길이
        pts = np.array(pts, float); d = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]; per = half * 2; n = max(2, int(round(d[-1] / step))); s = np.linspace(0, d[-1], n + 1); c = np.stack([np.interp(s, d, pts[:, i]) for i in (0, 1)], 1); c = np.stack([np.convolve(np.pad(c[:, i], 2, 'edge'), [.1, .2, .4, .2, .1], 'valid') for i in (0, 1)], 1); t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); w = np.linspace(-1, 1, 5); V, U, T = [], [], []
        for i in range(n + 1):
            for k in w: V.append((c[i, 0] - t[i, 1] * k * half, c[i, 1] + t[i, 0] * k * half)); U.append(((k + 1) / 2, s[i] / per))
        for i in range(n):
            for k in range(4): q = i * 5 + k; T += [(q, q + 1, q + 5), (q + 1, q + 6, q + 5)]
        V = np.array(V); p = np.stack([V[:, 0], tri(V[:, 0], V[:, 1]) + UP, V[:, 1]], 1); m = M(p, nor(V[:, 0], V[:, 1]), U, T, color(p, 1)); m.n = np.abs(m.n * [0, 1, 0]) + m.n * [1, 0, 1]; return face(m)
    def face(m):  # 위를 보게
        a = m.p[m.t]; k = np.cross(a[:, 1] - a[:, 0], a[:, 2] - a[:, 0])[:, 1] < 0; m.t[k] = m.t[k][:, ::-1]; return m
    gap = []
    def check(m):  # 띠가 땅에 묻히지 않는가
        w = np.array([(a / 6, b / 6, (6 - a - b) / 6) for a in range(7) for b in range(7 - a)])
        for it in range(40):  # 묻히는 곳이 있으면 그 삼각형을 조금씩 든다
            q = np.einsum('kc,tcx->tkx', w, m.p[m.t]); d = (q[..., 1] - tri(q[..., 0], q[..., 2])).min(1); bad = d < .012
            if not bad.any(): break
            up = np.zeros(len(m.p)); np.maximum.at(up, m.t[bad].ravel(), np.repeat(.014 - d[bad], 3)); m.p[:, 1] += up * .6
        gap.append(d.min()); return m
    def disc(cx, cz, R, rim=1.6, step=1.):  # 마당: 가운데는 흙, 가장자리는 띠의 바깥 절반
        n = int(2 * math.pi * R / .6); V, U, T = [], [], []; per = rim * 2; turns = max(1, round(2 * math.pi * R / per))
        for i in range(n + 1):
            for k in range(5): r = R - rim + rim * k / 4 * 1.0; a = i / n * 2 * math.pi; V.append((cx + math.cos(a) * r, cz + math.sin(a) * r)); U.append((.5 + .5 * k / 4, i / n * turns))
        for i in range(n):
            for k in range(4): q = i * 5 + k; T += [(q, q + 1, q + 5), (q + 1, q + 6, q + 5)]
        V = np.array(V); p = np.stack([V[:, 0], tri(V[:, 0], V[:, 1]) + UP, V[:, 1]], 1); ring = face(M(p, nor(V[:, 0], V[:, 1]), U, T, color(p, 1))); R2 = R - rim + .01; V, U, T = [], [], []; m = int(math.ceil(R2 / .75)); rs = [R2 * i / m for i in range(m + 1)]
        for r in rs:
            for i in range(n + 1): a = i / n * 2 * math.pi; x, z = cx + math.cos(a) * r, cz + math.sin(a) * r; V.append((x, z)); U.append((x / 3.2, z / 3.2))
        for j in range(m):
            for i in range(n): q = j * (n + 1) + i; T += [(q, q + 1, q + n + 1), (q + 1, q + n + 2, q + n + 1)]
        V = np.array(V); p = np.stack([V[:, 0], tri(V[:, 0], V[:, 1]) + UP - .004, V[:, 1]], 1); return ring, face(M(p, nor(V[:, 0], V[:, 1]), U, T, color(p, 1)))
    tr = mp['trail']; G2 = defaultdict(list); G2['trail'].append(check(rib(tr, 1.75))); G2['paths'].append(check(rib([(-6, 22), (6, 22)], 1.7)))
    for p in mp['paths']: G2['paths'].append(check(rib(p['pts'], 1.05)))
    for nm, a in (('yard', (0, -34, 7.4)), ('entry', (0, 156, 8.5))):
        r, c = disc(*a); check(r); check(c); G2[nm].append(r); f.add('soil_' + nm, 'ground_soil', c, do=False)
    for nm, L in G2.items(): f.add('soil_' + nm, 'ground_path', join(L), do=False)
    steep = 1 - nor(*np.meshgrid(np.arange(-76, 76, 2.), np.arange(-110, 180, 2.)))[..., 1]; print('  띠와 땅 사이 가장 좁은 곳 %.1fcm, 바위 비탈(1-Ny>.25) 비율 %.2f%%' % (min(gap) * 100, (steep > .25).mean() * 100)); f.save()

# ── 집과 교실(나중) ──
def rooms():
    for src, note in (('house', '할머니 집(이튿날). 재질마다 메시 하나'), ('class', '교실(엔딩). 재질마다 메시 하나')):
        P = read(src + '.glb'); f = File(src, 'later', note + '. 제 좌표 그대로다'); f.axis()
        for n, L in P.items():
            for mt, m in fixrope(L): f.add(n, mt, m, free=mt not in ('print', 'board', 'yard') and not mt.startswith('P_'))
        f.save()
if __name__ == '__main__':
    only = sys.argv[1:]
    for fn in (chars, forest, props, stage, ground, rooms):
        if not only or fn.__name__ in only: fn()
    os.makedirs(H + '/info', exist_ok=True)
    for k, v in INFO.items(): json.dump(v, open(f'{H}/info/{k}.json', 'w'), ensure_ascii=False)
    if RIGS: json.dump(RIGS, open(H + '/rigs.json', 'w'))
