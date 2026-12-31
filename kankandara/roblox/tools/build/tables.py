"""만든 GLB를 모두 다시 열어 재고(MODELS.md), 텍스처 쓰임(textures.json)과 Luau 자료(Models, Materials, Rigs, Place)를 만든다."""
import glob, json, math, os, numpy as np
from glb import load, acc, norm
H = os.path.dirname(os.path.abspath(__file__)); R = H + '/../../'; D = R + 'src/shared/kankandara/data/'; K = 3.57; SRC = R + '../models/'
MATS = json.load(open(H + '/materials.json')); INFO = {k: json.load(open(f'{H}/info/{k}.json')) for k in ['kankandara', 'kk_tail', 'susumu', 'hiroshi', 'yutaka', 'fumi', 'man1', 'man2', 'mother', 'forest', 'props', 'stage', 'ground', 'house', 'class']}
def lua(v, ind=0):
    if v is None: return 'nil'
    if isinstance(v, bool): return 'true' if v else 'false'
    if isinstance(v, float): s = ('%.5f' % v).rstrip('0').rstrip('.'); return '0' if s == '-0' else s
    if isinstance(v, int): return str(v)
    if isinstance(v, str): return json.dumps(v, ensure_ascii=False)
    if isinstance(v, (list, tuple)): return '{ ' + ', '.join(lua(x) for x in v) + ' }' if v else '{}'
    return '{ ' + ', '.join((k if k.isidentifier() else '["%s"]' % k) + ' = ' + lua(x) for k, x in v.items()) + ' }'
def write(name, head, rows, foot=''): open(D + name + '.luau', 'w').write('--!nocheck\n-- ' + head + '\n-- 자동으로 만든 파일이다. 고치려면 tools/build/tables.py를 다시 돌린다.\nreturn {\n' + ''.join('\t' + r + ',\n' for r in rows) + '}\n')
# ── 다시 재기 ──
bad = []; rows = []; big = []
for f, info in INFO.items():
    j, B = load(R + f'models/{f}.glb'); T = V = 0; mx = infl = 0; uvs = []; mats = set(); nm = 0
    for m in j['meshes']:
        assert len(m['primitives']) == 1, m['name']; p = m['primitives'][0]; A = p['attributes']; t = j['accessors'][p['indices']]['count'] // 3; nm += 1; T += t; V += j['accessors'][A['POSITION']]['count']; mx = max(mx, t); u = acc(j, B, A['TEXCOORD_0']); uvs += [u.min(), u.max()]; mats.add(j['materials'][p['material']]['name']); 'TEXCOORD_1' in A and bad.append(m['name'] + ' UV 두 벌')
        if t > 20000: bad.append(f'{m["name"]} 삼각형 {t}')
        if t > 9000: big.append(f'{m["name"][:-5]} {t:,}')
        if 'WEIGHTS_0' in A:
            w = acc(j, B, A['WEIGHTS_0']); J = acc(j, B, A['JOINTS_0']); infl = max(infl, int((w > 0).sum(1).max())); abs(w.sum(1) - 1).max() > 1e-3 and bad.append(m['name'] + ' 영향 합'); (w[J == 0]).sum() > 0 and bad.append(m['name'] + ' Root에 영향이 있다')
    bones = len(j['skins'][0]['joints']) if 'skins' in j else 0
    if bones:
        for i in j['skins'][0]['joints']: n = j['nodes'][i]; ('rotation' in n or 'scale' in n) and bad.append(n['name'] + ' 회전·크기'); n['name'] == 'Root' and n['translation'] != [0, 0, 0] and bad.append('Root 원점')
    if infl > 4: bad.append(f + ' 영향 %d' % infl)
    if min(uvs) < -1e-4 or max(uvs) > 1.0001: bad.append(f + ' UV 범위')
    for i in j.get('images', []): i['mimeType'] not in ('image/png', 'image/jpeg') and bad.append(f + ' 그림 형식')
    o = None
    if os.path.exists(SRC + f + '.glb'): q, _ = load(SRC + f + '.glb'); o = sum(q['accessors'][p['indices']]['count'] // 3 for m in q['meshes'] for p in m['primitives'])
    rows.append(f"| {f}.glb | {'첫째 밤' if info['group'] == 'night1' else '나중'} | {nm} | {T:,} | {f'{o:,}' if o else '-'} | {mx:,} | {len(mats)} | {bones or '-'}{f' (원본 {info["bonesWeb"]})' if info.get('bonesWeb', 0) + 1 > bones and bones else ''} | {infl or '-'} | {os.path.getsize(R + f'models/{f}.glb') / 1e6:.1f}MB | Studs | {info['note']} |")
md = ['# 모델 표', '', '모든 GLB를 만든 뒤 다시 열어 잰 값이다(`tools/build/tables.py`).', '', '**가져올 때 단위(Scale Unit)는 모든 파일이 기본값 `Studs`다.** 1m = 3.57스터드로 미리 바꿔 두었다. 설치 스크립트가 크기를 다시 재서, 다른 단위로 들어왔으면 고친다.', '', '| 파일 | 쓰는 때 | 메시 | 삼각형 합 | 원본 삼각형 | 가장 큰 메시 | 재질 | 뼈(Root 포함) | 꼭짓점당 뼈 | 크기 | 단위 | 설명 |', '|---|---|--:|--:|--:|--:|--:|--:|--:|--:|---|---|', *rows, '', '- 메시 하나에 재질 하나다. 원본 삼각형보다 늘어난 것은 반복 무늬의 UV를 0~1 안에 넣으려고 무늬 경계에서 잘랐기 때문이다. 모양은 같다.', '- 울타리와 방울 줄(stage)은 웹판이 실시간으로 늘어놓던 것을 자리 그대로 묶었다. 땅(ground)도 웹판의 높이 자료 그대로다.', '- 삼각형이 많은 메시: ' + ', '.join(big), '- 검사: ' + ('**문제 ' + '; '.join(bad) + '**' if bad else '메시당 20,000 이하, 재질 하나, UV 한 벌·0~1, 영향 4개 이하, 뼈 회전·크기 초기화, Root 원점·영향 없음, 그림은 PNG·JPG만 — 모두 통과'), '', '칸칸다라는 뼈 175개 가운데 손가락 끝마디 30개를 앞 마디에 합치고, 뱀 몸의 꼬리 뼈 46개는 따로 둔 파일(kk_tail)로 옮겼다. 공식 문서에는 뼈 개수 제한 숫자가 없고 "기기 성능이 정한다"고만 적혀 있다(creator-docs `onboarding/artists.md`). 원본과 나란히 찍은 그림은 `compare/`에 있다.']
open(R + 'models/MODELS.md', 'w').write('\n'.join(md) + '\n'); print('\n'.join(rows)); print('문제:', bad)
json.dump(INFO, open(R + 'models/models.json', 'w'), ensure_ascii=False, indent=1)
# ── 텍스처 쓰임 ──
use = {}
for f, i in INFO.items():
    for n, m in i['meshes'].items(): use.setdefault(m['mat'], []).append(f'{f}.glb/{n}')
PROP = {'color': 'ColorMap', 'normal': 'NormalMap', 'rough': 'RoughnessMap'}; tj = {'규칙': {'법선': 'OpenGL 탄젠트 공간(+Y). 원본도 같은 방향이라 뒤집지 않았다', '거칠기': '회색 한 줄. 1이 거칠다', '자리': 'SurfaceAppearance의 ColorMap·NormalMap·RoughnessMap. MetalnessMap은 쓰지 않는다'}, 'textures': {}, 'materials': {}, 'flat': {}}
from PIL import Image
for m, d in MATS.items():
    u = use.get(m, [])
    if not u: continue
    if 'flat' in d: tj['flat'][m] = {'color': d['flat'], 'roughness': d['roughness'], 'meshes': u}; continue
    tj['materials'][m] = {**{PROP[k]: d[k] for k in PROP if k in d}, 'AlphaMode': 'Transparency' if d.get('alpha') else 'Overlay', 'DoubleSided': bool(d.get('double')), 'first': d['night1'], **({'note': d['note']} if 'note' in d else {}), 'meshes': u}
    for k in PROP:
        if k in d: t = tj['textures'].setdefault(d[k], {'size': list(Image.open(R + 'textures/' + d[k]).size), 'slot': PROP[k], 'materials': []}); t['materials'].append(m)
json.dump(tj, open(R + 'textures/textures.json', 'w'), ensure_ascii=False, indent=1); left = [f for f in os.listdir(R + 'textures') if f.endswith(('png', 'jpg')) and f not in tj['textures']]; print('안 쓰는 그림', left); [os.remove(R + 'textures/' + f) for f in left]
# ── Luau ──
rs = []
for f, i in INFO.items():
    for n, m in i['meshes'].items(): rs.append(f'["{n}"] = ' + lua({'file': f, 'obj': m['obj'], 'mat': m['mat'], 'center': m['center'], 'size': m['size'], 'tri': m['tri']}))
write('Models', '가져온 메시의 이름 → 어느 물건의 어느 재질인가, 원점에서 본 중심과 크기(스터드)', rs)
write('Materials', '재질. flat: 그림 없이 색만(sRGB 0~1). 그림 이름은 textures/ 폴더의 파일', [f'["{m}"] = ' + lua({k: v for k, v in {'flat': d.get('flat'), 'color': d.get('color'), 'normal': d.get('normal'), 'rough': d.get('rough'), 'alpha': d.get('alpha'), 'double': d.get('double'), 'roughness': d.get('roughness')}.items() if v is not None}) for m, d in MATS.items() if m in use])
write('Rigs', '뼈: { 이름, 부모 순번(0은 Root), 자리 x y z(m), 쉬는 회전 x y z w }', [f'["{n}"] = {{\n' + ''.join('\t\t' + lua([b[0], b[1], *map(float, b[2:])]) + ',\n' for b in bs) + '\t}' for n, bs in json.load(open(H + '/rigs.json')).items()])
S = json.load(open(H + '/stage.json')); r4 = lambda a: [round(float(x), 4) for x in a]
pl = [p for p in S['place'] if p['n'] != 'truck']; tk = next(p for p in S['place'] if p['n'] == 'truck')
write('Place', '웹판 무대에서 물건이 놓인 자리(m). place: { 이름, x, y, z, 돌림, 크기 x y z }. mask: 1m 간격 산길 정도(16단계), leads: 흰 종이 { x, y, z, 돌림, 크기, 표식 순번(없으면 0), 땅 높이 }', ['place = {\n' + ''.join('\t\t' + lua([p['n'], *map(float, p['p']), float(p['yaw']), *map(float, p['s'])]) + ',\n' for p in pl) + '\t}', 'truck = ' + lua([*map(float, tk['p']), float(tk['yaw'])]), 'leads = {\n' + ''.join('\t\t' + lua([*map(float, l[0]), float(l[1]), float(l[2]), l[3] + 1, float(l[4])]) + ',\n' for l in S['leads']) + '\t}', 'leadStakes = {\n' + ''.join('\t\t' + lua([*map(float, p), float(s[1])]) + ',\n' for p, s in S['leadStakes']) + '\t}', 'exit = ' + lua({'p': S['exit']['p'], 'stake': [*S['exit']['kids'][0]['p'], *S['exit']['kids'][0]['s']], 'lamp': [*S['exit']['kids'][1]['p'], S['exit']['kids'][1]['s'][0]]}), 'bells = {\n' + ''.join('\t\t' + lua([*map(float, b)]) + ',\n' for b in S['bellP']) + '\t}', 'mask = ' + lua({'x0': S['mask']['x0'], 'z0': S['mask']['z0'], 'w': S['mask']['W'], 'h': S['mask']['H'], 'r': S['mask']['r']})])
