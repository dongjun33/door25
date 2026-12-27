// 맵 생성기: data/map.json을 만든다. node tools/map/gen_map.mjs
import fs from 'fs';
import { rng, fbm, polyDist, polyAt, smooth, clamp, dist2, lerp } from '../../src/core/math.js';
const R = rng(19630831), r1 = v => Math.round(v * 100) / 100;
// 산길: 각진 꺾은선을 부드러운 곡선으로
const ctrl = [[0, 160], [1, 148], [7, 132], [-6, 114], [-17, 95], [-7, 76], [10, 60], [11, 44], [2, 32], [0, 22]];
const smoothPoly = (c, n = 6) => { const o = []; for (let i = 0; i + 1 < c.length; i++) { const p0 = c[Math.max(0, i - 1)], p1 = c[i], p2 = c[i + 1], p3 = c[Math.min(c.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, f = j => .5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t ** 3); o.push([r1(f(0)), r1(f(1))]); } } o.push(c[c.length - 1]); return o; };
const trail = smoothPoly(ctrl);
const center = [0, -36], shrine = [0, -34];
// 울타리: 울퉁불퉁한 고리. 남쪽 한 점이 산길과 만난다.
const N = 96, fence = [];
for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, w = 1 - Math.exp(-((a - Math.PI / 2) ** 2) / .08); const rad = 58 + w * (Math.sin(a * 3 + 1) * 3.2 + Math.sin(a * 5 + 4) * 2); fence.push([r1(center[0] + Math.cos(a) * rad), r1(center[1] + Math.sin(a) * rad)]); }
const inPoly = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
const fenceD = (x, z) => polyDist([...fence, fence[0]], x, z).d;
const landmarks = [
  { id: 'lantern', name: '이끼 낀 돌등', x: -31, z: 3, r: 1.0 },
  { id: 'jizo', name: '돌부처 세 구', x: 32, z: 0, r: 1.3 },
  { id: 'well', name: '마른 우물', x: -43, z: -30, r: 1.5 },
  { id: 'fallen', name: '쓰러진 나무', x: 41, z: -30, r: 1.2 },
  { id: 'gate', name: '썩은 문', x: -29, z: -66, r: .5 },
  { id: 'boulder', name: '큰 바위', x: 29, z: -69, r: 3.0 },
  { id: 'kiln', name: '무너진 숯가마', x: 1, z: -81, r: 2.6 }];
const LM = Object.fromEntries(landmarks.map(l => [l.id, l]));
const node = { entry: [0, 17], shrine: [0, -20], north: [0, -48], west: [-14, -36], east: [14, -36], ...Object.fromEntries(landmarks.map(l => [l.id, [l.x, l.z]])) };
// 길: 살짝 휘게
const link = (a, b, bend) => { const p = node[a], q = node[b], mx = (p[0] + q[0]) / 2, mz = (p[1] + q[1]) / 2, dx = q[0] - p[0], dz = q[1] - p[1], L = Math.hypot(dx, dz); return smoothPoly([p, [r1(mx - dz / L * bend), r1(mz + dx / L * bend)], q], 5); };
const E = [['entry', 'shrine', 1.5], ['entry', 'lantern', 3], ['entry', 'jizo', -3], ['lantern', 'west', 3], ['jizo', 'east', -3], ['lantern', 'well', 4], ['jizo', 'fallen', -4], ['well', 'west', 2], ['fallen', 'east', -2], ['well', 'gate', 4], ['fallen', 'boulder', -4], ['gate', 'kiln', 4], ['boulder', 'kiln', -4], ['north', 'kiln', 2], ['north', 'gate', -3], ['north', 'boulder', 3]];
const paths = E.map(([a, b, k]) => ({ a, b, pts: link(a, b, k) }));
const pathD = (x, z) => Math.min(...paths.map(p => polyDist(p.pts, x, z).d));
// 방울 줄: 길목마다. 양옆은 덤불로 막혀 돌아가려면 멀다.
const ropes = [], thickets = [];
const gate = (pi, t, wide) => { const p = paths[pi], L = polyDist(p.pts, 0, 0).len, [x, z, yaw] = polyAt(p.pts, L * t), nx = Math.cos(yaw), nz = -Math.sin(yaw), w = 2.6;
  ropes.push({ id: ropes.length, a: [r1(x - nx * w), r1(z - nz * w)], b: [r1(x + nx * w), r1(z + nz * w)], h: .55 });
  for (const s of [-1, 1]) for (let k = 0; k < wide; k++) { const d = w + 1.1 + k * 2.3 + R.range(-.2, .3), f = R.range(-.5, .5), tx = x + nx * s * d - nz * f, tz = z + nz * s * d + nx * f; if (pathD(tx, tz) > 1.8 && landmarks.every(l => dist2(l.x, l.z, tx, tz) > l.r + 3) && dist2(tx, tz, ...shrine) > 13 && fenceD(tx, tz) > 2.5) thickets.push({ x: r1(tx), z: r1(tz), r: r1(R.range(1.15, 1.5)) }); } };
gate(1, .52, 4); gate(2, .5, 4); gate(3, .55, 4); gate(4, .5, 4); gate(5, .5, 4); gate(6, .5, 4); gate(7, .5, 3); gate(8, .5, 3); gate(9, .5, 4); gate(10, .55, 4); gate(11, .5, 4); gate(12, .5, 4); gate(13, .55, 4); gate(14, .5, 3); gate(15, .5, 3);
// 막대 자리: 표식마다 둘
const spots = [];
for (const l of landmarks) for (const k of [0, 1]) { let a, x, z, n = 0; do { a = R.range(0, 6.28); x = l.x + Math.cos(a) * (l.r + 1.5 + k * 1.2); z = l.z + Math.sin(a) * (l.r + 1.5 + k * 1.2); } while (++n < 80 && (fenceD(x, z) < 3 || thickets.some(t => dist2(t.x, t.z, x, z) < t.r + 1) || (k && dist2(x, z, spots[spots.length - 1].x, spots[spots.length - 1].z) < 2.2))); spots.push({ id: spots.length, lm: l.id, x: r1(x), z: r1(z) }); }
// 나무
const sacred = [...Array(6)].map((_, i) => { const a = (i + .5) / 6 * Math.PI * 2; return { x: r1(shrine[0] + Math.cos(a) * 8.6), z: r1(shrine[1] + Math.sin(a) * 8.6), r: .55, k: 'sacred', s: r1(1.15 + (i % 3) * .1), a: r1(i * 1.7) }; });
const trees = [...sacred];
const inside = (x, z) => inPoly(fence, x, z);
let tries = 0;
const place = (minD, want, test, kinds) => { let made = 0; for (let i = 0; i < want * 40 && made < want; i++) { tries++; const x = R.range(-105, 105), z = R.range(-140, 185); if (!test(x, z)) continue; if (trees.some(t => dist2(t.x, t.z, x, z) < minD + t.r)) continue; const k = R.pick(kinds); const s = R.range(.72, 1.28); trees.push({ x: r1(x), z: r1(z), r: r1((k === 'snag' ? .22 : .3) * s), k, s: r1(s), a: r1(R.range(0, 6.28)) }); made++; } return made; };
const clearIn = (x, z) => pathD(x, z) > 2.0 && dist2(x, z, ...shrine) > 12.5 && landmarks.every(l => dist2(l.x, l.z, x, z) > l.r + 3.2) && thickets.every(t => dist2(t.x, t.z, x, z) > t.r + .4) && ropes.every(q => polyDist([q.a, q.b], x, z).d > 1.1);
// 안쪽: 굵은 나무와 가는 나무가 섞인 원시림
const n1 = place(3.6, 330, (x, z) => inside(x, z) && fenceD(x, z) > 2.2 && clearIn(x, z) && fbm(x * .05, z * .05) > .36, ['fir', 'fir', 'pine', 'fir2', 'pine2', 'snag']);
// 산길 옆
const td = (x, z) => polyDist(trail, x, z).d;
const n2 = place(3.0, 420, (x, z) => !inside(x, z) && fenceD(x, z) > 2.2 && td(x, z) > 3.2 && td(x, z) < 24 && z > 20 && z < 178, ['fir', 'fir', 'pine', 'fir2', 'pine2']);
// 먼 배경
const n3 = place(4.4, 560, (x, z) => !inside(x, z) && fenceD(x, z) > 2.5 && fenceD(x, z) < 38 && td(x, z) > 6, ['fir', 'fir', 'pine', 'fir2']);
// 땅 높이 격자
const G = { x0: -128, z0: -160, step: 2, nx: 129, nz: 185 }, hs = [];
const height = (x, z) => {
  const s = clamp((150 - z) / 128, -.3, 1.05); let h = 21 * (s > 1 ? 1 : s) + 1.2 * Math.sin(s * 9);
  const t = polyDist(trail, x, z), rel = fbm(x * .035 + 4, z * .035 + 8), sm = fbm(x * .16, z * .16);
  const out = z > 22 ? smooth(2.5, 17, t.d) : 0; h += out * (x < t.x ? 5.5 : 1.5) * (.6 + rel) - out * (x > t.x ? 4 : 0) * smooth(8, 40, t.d);
  h += (rel - .5) * 5 * (z > 22 ? smooth(1.5, 12, t.d) : smooth(0, 14, dist2(x, z, 0, 22))) + (sm - .5) * .7;
  const p = z < 24 ? Math.min(pathD(x, z), t.d) : t.d; h -= .16 * (1 - smooth(.4, 1.9, p));
  if (z < 22) { const f = inside(x, z) ? 0 : fenceD(x, z); h += (h - lerp(h, 21, 1 - smooth(8, 12, dist2(x, z, ...shrine)))) * -1; h -= smooth(3, 40, f) * 14 * (z < -60 ? -.8 : 1); }
  return h; };
for (let j = 0; j < G.nz; j++) for (let i = 0; i < G.nx; i++) hs.push(height(G.x0 + i * G.step, G.z0 + j * G.step));
const mn = Math.min(...hs), mx = Math.max(...hs), u = new Uint16Array(hs.map(h => Math.round((h - mn) / (mx - mn) * 65535)));
const map = { note: '좌표 단위 m. x 동쪽, z 남쪽. heights는 Uint16 little-endian base64 격자.', trail, center, shrine, box: [0, -32.9], shrineRect: [-1.75, -36.3, 1.75, -32.5], fence, climb: { x: 0, z: 22, half: 5 }, landmarks, nodes: node, paths, ropes, thickets, spots, sacred: sacred.length, trees,
  bells: [...landmarks.map(l => [l.x, l.z]), [0, 14], [-16, -8], [17, -10], [-52, 0], [52, -2], [-20, -84], [22, -86], [-52, -50], [52, -52]].map(([x, z], id) => ({ id, x, z })),
  ground: { ...G, min: r1(mn), max: r1(mx), heights: Buffer.from(u.buffer).toString('base64') } };
fs.writeFileSync(new URL('../../data/map.json', import.meta.url), JSON.stringify(map));
console.log({ n1, n2, n3, trees: trees.length, ropes: ropes.length, thickets: thickets.length, spots: spots.length, mn, mx, trail: polyDist(trail, 0, 0).len, kb: fs.statSync(new URL('../../data/map.json', import.meta.url)).size / 1024 | 0 });
