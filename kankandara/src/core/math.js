// 공통 수학. three.js에 기대지 않는다(Luau로 옮길 때 그대로 옮긴다).
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapPi = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
// 방향 약속: yaw=0이면 -z(북쪽)를 본다. 앞 = (-sin yaw, -cos yaw)
export const fwd = yaw => [-Math.sin(yaw), -Math.cos(yaw)];
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const turnTo = (a, b, max) => { const d = wrapPi(b - a); return wrapPi(a + clamp(d, -max, max)); };
export function rng(seed) { // mulberry32
  let s = seed >>> 0;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = n => Math.floor(r() * n);
  r.pick = a => a[r.int(a.length)];
  r.shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = r.int(i + 1);[a[i], a[j]] = [a[j], a[i]]; } return a; };
  return r;
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
export const fbm = (x, y, o = 4) => { let a = .5, s = 0, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, y); n += a; a *= .5; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; } return s / n; };
// 점과 꺾은선 사이의 거리, 선 위 진행 거리
export function polyDist(p, x, z) {
  let best = 1e9, along = 0, acc = 0, bx = 0, bz = 0;
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, az] = p[i], [cx, cz] = p[i + 1], dx = cx - ax, dz = cz - az, L = Math.hypot(dx, dz);
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (L * L)), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(x - px, z - pz);
    if (d < best) { best = d; along = acc + L * t; bx = px; bz = pz; }
    acc += L;
  }
  return { d: best, s: along, x: bx, z: bz, len: acc };
}
export function polyAt(p, s) {
  for (let i = 0; i + 1 < p.length; i++) {
    const [ax, az] = p[i], [cx, cz] = p[i + 1], L = Math.hypot(cx - ax, cz - az);
    if (s <= L || i + 2 === p.length) { const t = clamp(s / L); return [lerp(ax, cx, t), lerp(az, cz, t), Math.atan2(-(cx - ax), -(cz - az))]; }
    s -= L;
  }
  return [p[0][0], p[0][1], 0];
}
// 한국어 조사. "{A:이/가}" 형태를 이름 받침에 맞춘다.
export function josa(name, pair) {
  const c = name.charCodeAt(name.length - 1), [a, b] = pair.split('/');
  if (c < 0xac00 || c > 0xd7a3) return /[0-9a-z]/i.test(name.slice(-1)) ? (/[136780lmnr]$/i.test(name) ? a : b) : b;
  const f = (c - 0xac00) % 28; if (a === '으로') return f && f !== 8 ? a : b; return f ? a : b;
}
export const fillText = (s, names) => s.replace(/\{(\w+)(?::([^}]+))?\}/g, (m, k, j) => { const n = names[k] ?? m; return j ? n + josa(n, j) : n; });
