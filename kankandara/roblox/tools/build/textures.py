"""웹판 텍스처(webp)와 캐릭터 GLB 속 그림 → 로블록스용 PNG/JPG.
색(color), 법선(normal, OpenGL +Y), 거칠기(rough, 회색 한 줄)로 나눈다. 쓰는 법: python textures.py
재질표(materials.json)와 어떤 메시에 들어가는지(textures.json은 models.py가 마저 채운다)를 남긴다."""
import io, json, os, numpy as np
from PIL import Image
from glb import load
H = os.path.dirname(os.path.abspath(__file__)); W = os.path.join(H, '../../..'); A = W + '/assets/tex/'; OUT = os.path.join(H, '../../textures/'); os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    if f.endswith(('.png', '.jpg')): os.remove(OUT + f)
MAT = {}
def put(a, name, alpha=False, gray=False, q=93):
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype('uint8')); assert max(im.size) <= 1024, name
    f = name + ('.png' if alpha else '.jpg')
    im.save(OUT + f, optimize=True) if alpha else im.save(OUT + f, quality=q, subsampling=0)
    return f
WET = .80  # 첫째 밤 숲은 젖어 있다(mood.js wet .55): 웹 셰이더가 거칠기에 곱하던 값의 평균
def putr(a, name, wet=1):  # 거칠기. 거의 한 값이면 작은 회색 그림 하나를 같이 쓴다
    a = np.clip(a * wet, 0, 1)
    if a.std() < .012:
        k = 'flat_rough_%03d' % (min(20, round(a.mean() * 20)) * 5); Image.new('L', (16, 16), round(int(k[-3:]) * 2.55)).save(OUT + k + '.png'); return k + '.png'
    return put(a, name, q=88)
def rd(p, mode='RGB'): return np.asarray(Image.open(p).convert(mode), float) / 255
S2L = lambda a: np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
L2S = lambda a: np.where(a <= .0031308, a * 12.92, 1.055 * np.clip(a, 0, None) ** (1 / 2.4) - .055)
def tint(a, c): b = a.copy(); b[..., :3] = L2S(np.clip(S2L(a[..., :3]) * np.array(c), 0, 1)); return b
def nrm(n, k=1):  # 파랑 자리를 되살린다. 방향은 원본도 +Y라 뒤집지 않는다
    x, y = (n[..., 0] * 2 - 1) * k, (n[..., 1] * 2 - 1) * k; r = np.maximum(1, np.hypot(x, y) / .98); x, y = x / r, y / r; z = np.sqrt(1 - x * x - y * y); return np.dstack([x, y, z]) * .5 + .5
def reg(name, color, normal=None, rough=None, alpha=False, double=False, avg=None, roughv=.9, night1=True, note=''):
    MAT[name] = {k: v for k, v in dict(color=color, normal=normal, rough=rough, alpha=alpha, double=double, avg=[round(float(v), 4) for v in avg], roughness=roughv, night1=night1, note=note).items() if v not in (None, '')}
def avgc(a): l = S2L(a[..., :3]); w = a[..., 3] > .4 if a.shape[2] == 4 else np.ones(l.shape[:2], bool); return l[w].mean(0)
# ── 재질(숲, 물건, 집) ── web: gfx.js named()의 거칠기 배율(rough×B×1.6)까지 구워 넣는다
ROUGH = {'bark_s': .95, 'brass': .55}; LATER = {'floor', 'tatami', 'cedar', 'pillar', 'wall', 'board', 'plaster', 'yard'}
for n in ['bark_s', 'bark_p', 'bark_f', 'rock', 'stone', 'log', 'stump', 'root', 'root2', 'beam', 'wood', 'brass', 'rust', 'paper', 'dirt', 'cloth', 'cedar', 'pillar', 'floor', 'tatami', 'wall', 'leaf', 'fern', 'grass']:
    al = n in ('leaf', 'fern', 'grass'); c = rd(A + n + '.webp', 'RGBA' if al else 'RGB'); b = rd(A + n + '_n.webp'); r = ROUGH.get(n, .75 if al else .9)
    reg(n, put(c, n + '_color', al), put(nrm(b, .7 if al else 1), n + '_normal'), putr(b[..., 2] * 1.6 * r, n + '_rough', 1 if n in LATER or n in ('paper', 'cloth') else WET), al, al or n == 'paper', avgc(c), r, n not in LATER)
# 밧줄: 길이 방향으로 네 번 이어 붙인 한 장(메시를 덜 자르려고)
c = rd(A + 'rope.webp'); b = rd(A + 'rope_n.webp'); lz = lambda a: np.asarray(Image.fromarray((a * 255 + .5).astype('uint8')).resize((256, 256), Image.LANCZOS), float) / 255; c4 = np.tile(lz(c), (1, 4, 1)); b4 = np.tile(lz(b), (1, 4, 1))
reg('rope', put(c4, 'rope_color'), put(nrm(b4), 'rope_normal'), putr(b4[..., 2] * 1.6 * .9, 'rope_rough', WET), avg=avgc(c), note='가로로 네 번 반복된 그림이다')
# 땅: 낙엽(바탕)과 흙(마당), 가장자리가 투명한 흙(산길)
for n, o in (('g_leaf', 'ground_leaf'), ('g_soil', 'ground_soil')):
    c = rd(A + n + '.webp'); b = rd(A + n + '_n.webp'); reg(o, put(c, o + '_color'), put(nrm(b), o + '_normal'), putr(b[..., 2], o + '_rough', WET), avg=avgc(c))
rs = np.random.default_rng(5)
def wave(n, k):  # 이어지는 물결
    x = np.arange(n) / n; return sum(rs.uniform(.4, 1) / f ** .7 * np.sin(2 * np.pi * (f * x + rs.random())) for f in k)
from scipy import ndimage as nd
N = 1024; g = rs.random((N, N)); fine = sum(a * (lambda q: (q - q.mean()) / q.std())(nd.gaussian_filter(g, s, mode='wrap')) for s, a in ((3, .25), (9, .35), (26, .4)))
x = np.abs(np.linspace(-1, 1, N))[None, :]; e = np.where(np.linspace(-1, 1, N)[None, :] < 0, wave(N, range(1, 9))[:, None], wave(N, range(1, 9))[:, None]) * .045
t = np.clip((.90 + e + fine * .055 - x) / .34, 0, 1); al = t * t * (3 - 2 * t); al[:, [0, 1, -2, -1]] = 0
c = rd(A + 'g_soil.webp'); reg('ground_path', put(np.dstack([c, al]), 'ground_path_color', True), 'ground_soil_normal.jpg', 'ground_soil_rough.jpg', True, False, avgc(c), note='법선과 거칠기는 ground_soil과 같은 그림')
# 무늬·글자판, 교실 칠판, 마당 그림
c = rd(A + 'print.webp', 'RGBA'); reg('print', put(c, 'print_color', True), alpha=True, double=True, avg=avgc(c), roughv=.9)
c = rd(A + 'board.webp'); reg('board', put(c, 'board_color'), avg=avgc(c), roughv=.85, night1=False)
c = tint(rd(A + 'wall.webp'), (1.35, 1.5, 1.72)); reg('plaster', put(c, 'plaster_color'), 'wall_normal.jpg', MAT['wall']['rough'], avg=avgc(c), night1=False)
c = rd(A + 'yard.webp'); reg('yard', put(c, 'yard_color'), avg=avgc(c), roughv=1, double=True, night1=False, note='창밖 마당 그림. 스스로 빛난다')
for n in ['Television_01', 'vintage_grandfather_clock_01', 'wooden_bucket_01', 'tea_set_01', 'brass_candleholders_01']:
    c = rd(A + f'ph_{n}.webp'); b = rd(A + f'ph_{n}_n.webp'); m = 'P_' + n; reg(m, put(c, m + '_color'), put(nrm(b), m + '_normal'), putr(b[..., 2] * 1.6 * .9, m + '_rough'), avg=avgc(c), night1=False)
# ── 캐릭터 ── 원본 GLB 안의 PNG를 쓴다. 웹판이 셰이더에서 곱하던 색은 그림에 굽는다
def imgs(g):
    j, B = load(f'{W}/models/{g}.glb'); T = {}
    for i, im in enumerate(j['images']): v = j['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0); T[i] = Image.open(io.BytesIO(B[o:o + v['byteLength']]))
    src = lambda t: T[j['textures'][t['index']]['source']] if t else None; return {m['name']: (src(m['pbrMetallicRoughness'].get('baseColorTexture')), src(m.get('normalTexture')), src(m['pbrMetallicRoughness'].get('metallicRoughnessTexture')), m) for m in j['materials']}
KK = {'kk_skin': ((.66, .68, .69), .42, 1), 'kk_head': ((.70, .71, .71), .42, .9), 'kk_hair': ((.8, .8, .85), .5, 1), 'kk_robe': ((.62, .62, .60), .58, 1), 'kk_scale': ((1, 1, 1), .26, 1.1)}
def fit(im, mode): im = im.convert(mode); return np.asarray(im if max(im.size) <= 1024 else im.resize([s * 1024 // max(im.size) for s in im.size], Image.LANCZOS), float) / 255
for g in ['kankandara', 'susumu', 'hiroshi', 'yutaka', 'fumi', 'man1', 'man2', 'mother']:
    for n, (ci, ni, ri, m) in imgs(g).items():
        if ci is None: 0 and print('그림 없음', g, n, m['pbrMetallicRoughness']); continue
        if n.startswith('P_'): continue
        al = m.get('alphaMode') in ('BLEND', 'MASK') or 'hair' in n; col, ro, nk = KK.get(n, ((1, 1, 1), .62 if 'head' in n else .85, .8)); c = tint(fit(ci, 'RGBA' if al else 'RGB'), col)
        rm = putr(fit(ri, 'RGB')[..., 1], n + '_rough') if ri else None
        reg(n, put(c, n + '_color', al), put(nrm(fit(ni, 'RGB'), nk), n + '_normal') if ni else None, rm, al, True, avgc(c), ro, g in ('kankandara', 'susumu', 'hiroshi', 'yutaka') and n != 'kk_scale')
# ── 그림 없이 색만 쓰는 재질 ── gfx.js의 FL 표
import re
src = open(W + '/src/client/gfx.js').read(); fl = re.search(r'const FL = \{(.*?)\};', src, re.S).group(1); flat = {k: [float(x) for x in v.split(',')] for k, v in re.findall(r'(\w+): \[([^\]]+)\]', fl)}
flat['wire'] = [.004, .004, .004, .9]; flat['spec_frame'] = [.030, .022, .016, .28]
for n, v in flat.items(): MAT[n] = {'flat': [round(float(x), 4) for x in L2S(np.array(v[:3]))], 'roughness': v[3], 'night1': n in ('dark', 'redtip', 'glaze', 'bib', 'charcoal', 'steel', 'lens', 'bulb', 'lampshade', 'paintg', 'tarp', 'straw', 'paintw', 'glass', 'headlight', 'taillight', 'tire', 'wire', 'spec_frame')}
json.dump(MAT, open(H + '/materials.json', 'w'), ensure_ascii=False, indent=1); fs = os.listdir(OUT); print(len(MAT), '재질', len(fs), '장', sum(os.path.getsize(OUT + f) for f in fs) / 1e6, 'MB')
