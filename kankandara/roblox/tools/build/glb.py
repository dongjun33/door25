"""GLB 읽기·쓰기(numpy만 쓴다)."""
import json, struct, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}

def load(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]
    return json.loads(b[20:20 + n]), b[20 + n + 8:]

def acc(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = CT[a['componentType']]; c = NC[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); s = v.get('byteStride')
    if s and s != t().itemsize * c: return np.stack([np.frombuffer(B, t, c, o + k * s) for k in range(a['count'])])
    return np.frombuffer(B, t, a['count'] * c, o).reshape(-1, c)

def norm(a):  # 정수로 담긴 0~1 값
    return a.astype(float) if a.dtype == np.float32 else a.astype(float) / np.iinfo(a.dtype).max

def trs(n):
    if 'matrix' in n: return np.array(n['matrix'], float).reshape(4, 4).T
    m = np.eye(4); x, y, z, w = n.get('rotation', (0, 0, 0, 1)); s = n.get('scale', (1, 1, 1))
    m[:3, :3] = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]) * np.array(s)
    m[:3, 3] = n.get('translation', (0, 0, 0)); return m

def worlds(j):
    W = {}
    def go(i, p): W[i] = p @ trs(j['nodes'][i]); [go(c, W[i]) for c in j['nodes'][i].get('children', [])]
    for r in j['scenes'][j.get('scene', 0)]['nodes']: go(r, np.eye(4))
    return W

class Writer:
    def __init__(s, gen='kankandara roblox build'):
        s.j = {'asset': {'version': '2.0', 'generator': gen}, 'scene': 0, 'scenes': [{'nodes': []}], 'nodes': [], 'meshes': [], 'materials': [], 'accessors': [], 'bufferViews': []}
        s.b = bytearray(); s.mats = {}; s.imgs = {}
    def view(s, raw, target=None):
        while len(s.b) % 4: s.b.append(0)
        v = {'buffer': 0, 'byteOffset': len(s.b), 'byteLength': len(raw)}
        if target: v['target'] = target
        s.b += raw; s.j['bufferViews'].append(v); return len(s.j['bufferViews']) - 1
    def accessor(s, a, typ, ct, target=None, mm=False):
        a = np.ascontiguousarray(a, CT[ct]); o = {'bufferView': s.view(a.tobytes(), target), 'componentType': ct, 'count': len(a), 'type': typ}
        if mm: o['min'] = [float(x) for x in a.min(0)]; o['max'] = [float(x) for x in a.max(0)]
        s.j['accessors'].append(o); return len(s.j['accessors']) - 1
    def image(s, path, name):
        if path in s.imgs: return s.imgs[path]
        raw = open(path, 'rb').read(); s.j.setdefault('images', []).append({'name': name, 'mimeType': 'image/png' if path.endswith('png') else 'image/jpeg', 'bufferView': s.view(raw)})
        s.j.setdefault('samplers', [{'wrapS': 10497, 'wrapT': 10497}]); s.j.setdefault('textures', []).append({'source': len(s.j['images']) - 1, 'sampler': 0, 'name': name})
        s.imgs[path] = len(s.j['textures']) - 1; return s.imgs[path]
    def mesh(s, name, m, mat, skin=None, parent=None):
        at = {'POSITION': s.accessor(m.p, 'VEC3', 5126, 34962, True), 'NORMAL': s.accessor(m.n, 'VEC3', 5126, 34962), 'TEXCOORD_0': s.accessor(m.uv, 'VEC2', 5126, 34962)}
        if m.c is not None:
            c = np.round(np.clip(np.c_[m.c, np.ones(len(m.c))], 0, 1) * 255); at['COLOR_0'] = s.accessor(c, 'VEC4', 5121, 34962); s.j['accessors'][at['COLOR_0']]['normalized'] = True
        if skin is not None: at['JOINTS_0'] = s.accessor(m.J, 'VEC4', 5123, 34962); at['WEIGHTS_0'] = s.accessor(m.W, 'VEC4', 5126, 34962)
        idx = m.t.reshape(-1, 1); s.j['meshes'].append({'name': name + '_mesh', 'primitives': [{'attributes': at, 'indices': s.accessor(idx, 'SCALAR', 5123 if len(m.p) < 65535 else 5125, 34963), 'material': mat}]})
        n = {'name': name, 'mesh': len(s.j['meshes']) - 1}
        if skin is not None: n['skin'] = skin
        s.j['nodes'].append(n); i = len(s.j['nodes']) - 1
        if parent is None: s.j['scenes'][0]['nodes'].append(i)
        else: s.j['nodes'][parent].setdefault('children', []).append(i)
        return i
    def save(s, f):
        while len(s.b) % 4: s.b.append(0)
        s.j['buffers'] = [{'byteLength': len(s.b)}]; h = json.dumps(s.j, separators=(',', ':'), ensure_ascii=False).encode(); h += b' ' * (-len(h) % 4)
        open(f, 'wb').write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(h) + 8 + len(s.b)) + struct.pack('<II', len(h), 0x4E4F534A) + h + struct.pack('<II', len(s.b), 0x004E4942) + bytes(s.b))
