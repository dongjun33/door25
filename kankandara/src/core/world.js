// 맵 규칙: 땅 높이, 충돌, 길찾기, 가림. 방장(sim)과 화면(client)이 같은 것을 쓴다.
import { clamp, lerp, polyDist, polyAt, dist2 } from './math.js';
const unb64 = s => { const b = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary'); const u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return new Uint16Array(u.buffer); };
export class World {
  constructor(map, house, rules) {
    this.map = map; this.house = house; this.rules = rules;
    const g = map.ground; this.g = g; this.hs = unb64(g.heights);
    this.fenceLoop = [...map.fence, map.fence[0]];
    this.trailLen = polyDist(map.trail, 0, 0).len;
    // 충돌 원: 나무, 덤불, 표식
    this.solid = [...map.trees.map(t => ({ x: t.x, z: t.z, r: t.r, tree: 1 })), ...map.thickets.map(t => ({ x: t.x, z: t.z, r: t.r * .92 })), ...map.landmarks.map(l => ({ x: l.x, z: l.z, r: l.id === 'gate' ? .01 : l.r }))];
    this.cell = 6; this.hash = new Map();
    this.solid.forEach(s => { const k = this.key(s.x, s.z); if (!this.hash.has(k)) this.hash.set(k, []); this.hash.get(k).push(s); });
    this.buildNav();
  }
  key(x, z) { return Math.floor(x / this.cell) * 4096 + Math.floor(z / this.cell); }
  near(x, z, rad, f) { const c = this.cell, n = Math.ceil(rad / c), cx = Math.floor(x / c), cz = Math.floor(z / c); for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const a = this.hash.get((cx + i) * 4096 + cz + j); if (a) for (const s of a) f(s); } }
  ground(x, z) { const g = this.g, fx = clamp((x - g.x0) / g.step, 0, g.nx - 1.001), fz = clamp((z - g.z0) / g.step, 0, g.nz - 1.001), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, h = this.hs, n = g.nx; const a = lerp(h[j * n + i], h[j * n + i + 1], u), b = lerp(h[(j + 1) * n + i], h[(j + 1) * n + i + 1], u); return g.min + lerp(a, b, v) / 65535 * (g.max - g.min); }
  inside(x, z) { const p = this.map.fence; let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; }
  fenceDist(x, z) { return polyDist(this.fenceLoop, x, z); }
  // 몸을 옮긴다. side: 'out' 산길, 'in' 울타리 안, 'house' 집
  move(side, x, z, dx, dz, r = .32) {
    let nx = x + dx, nz = z + dz;
    if (side === 'house') return this.houseMove(x, z, nx, nz, r);
    for (let k = 0; k < 3; k++) {
      this.near(nx, nz, 3, s => { const ex = nx - s.x, ez = nz - s.z, d = Math.hypot(ex, ez), m = s.r + r; if (d < m) { if (d < 1e-4) { nx += m; return; } nx = s.x + ex / d * m; nz = s.z + ez / d * m; } });
      const q = this.map.shrineRect; if (nx > q[0] - r && nx < q[2] + r && nz > q[1] - r && nz < q[3] + r) { const o = [nx - (q[0] - r), (q[2] + r) - nx, nz - (q[1] - r), (q[3] + r) - nz], m = Math.min(...o); if (m === o[0]) nx = q[0] - r; else if (m === o[1]) nx = q[2] + r; else if (m === o[2]) nz = q[1] - r; else nz = q[3] + r; }
      if (side === 'out') {
        const t = polyDist(this.map.trail, nx, nz), half = nz < 30 ? lerp(5.4, 4.4, clamp((nz - 22) / 8)) : 4.4;
        if (t.d > half) { nx = t.x + (nx - t.x) / t.d * half; nz = t.z + (nz - t.z) / t.d * half; }
        nz = clamp(nz, 22.75, 157);
      } else {
        const f = this.fenceDist(nx, nz), inn = this.inside(nx, nz);
        if (!inn || f.d < .75) { let ux = nx - f.x, uz = nz - f.z, d = Math.hypot(ux, uz) || 1; if (!inn) { ux = -ux; uz = -uz; } if (d < .02) { ux = this.map.center[0] - f.x; uz = this.map.center[1] - f.z; d = Math.hypot(ux, uz); } nx = f.x + ux / d * .76; nz = f.z + uz / d * .76; }
      }
    }
    return [nx, nz];
  }
  houseMove(x, z, nx, nz, r) {
    const H = this.house; if (!H) return [nx, nz];
    const n = Math.max(1, Math.ceil(Math.hypot(nx - x, nz - z) / .15)); let cx = x, cz = z; const sx = (nx - x) / n, sz = (nz - z) / n;
    for (let i = 0; i < n; i++) { cx += sx; cz += sz; for (let k = 0; k < 2; k++) for (const b of H.solid) { const px = clamp(cx, b[0], b[2]), pz = clamp(cz, b[1], b[3]), ex = cx - px, ez = cz - pz, d = Math.hypot(ex, ez); if (d < r) { if (d > 1e-5) { cx = px + ex / d * r; cz = pz + ez / d * r; } else { const o = [cx - b[0], b[2] - cx, cz - b[1], b[3] - cz], m = Math.min(...o); if (m === o[0]) cx = b[0] - r; else if (m === o[1]) cx = b[2] + r; else if (m === o[2]) cz = b[1] - r; else cz = b[3] + r; } } } }
    return [cx, cz];
  }
  // 집 안 길찾기(20cm 격자, 너비 우선)
  housePath(ax, az, bx, bz) {
    const x0 = -6.6, z0 = -6.6, st = .2, nx = 55, nz = 62; if (!this.hn) { this.hn = new Uint8Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + .5) * st, z = z0 + (j + .5) * st; for (const b of this.house.solid) { const ex = x - clamp(x, b[0], b[2]), ez = z - clamp(z, b[1], b[3]); if (ex * ex + ez * ez < .3 * .3) { this.hn[j * nx + i] = 1; break; } } } }
    const cl = (x, z) => clamp(Math.floor((z - z0) / st), 0, nz - 1) * nx + clamp(Math.floor((x - x0) / st), 0, nx - 1), ps = c => [x0 + (c % nx + .5) * st, z0 + (((c / nx) | 0) + .5) * st];
    const free = (x, z) => { const c = cl(x, z); if (!this.hn[c]) return c; let b = c, d = 1e9; for (let i = 0; i < nx * nz; i++) if (!this.hn[i]) { const q = ps(i), e = dist2(q[0], q[1], x, z); if (e < d) { d = e; b = i; } } return b; };
    const s = free(ax, az), e = free(bx, bz), from = new Int32Array(nx * nz).fill(-2), q = [s]; from[s] = -1; for (let h = 0; h < q.length; h++) { const c = q[h]; if (c === e) break; for (const d of [1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1]) { const n = c + d; if (n < 0 || n >= nx * nz || from[n] !== -2 || this.hn[n]) continue; if (Math.abs(d) !== 1 && Math.abs(d) !== nx && (this.hn[c + Math.sign(d) * nx] || this.hn[n - Math.sign(d) * nx])) continue; from[n] = c; q.push(n); } }
    if (from[e] === -2) return [[bx, bz]]; const o = []; for (let c = e; c >= 0; c = from[c]) o.push(ps(c)); o.reverse(); return o.filter((v, i) => i && (i % 3 === 0 || i === o.length - 1)); }
  // 시야가 나무에 얼마나 가리는지 (0 트임 ~ 1 막힘)
  block(ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz); if (L < .5) return 0; const ux = dx / L, uz = dz / L; let o = 0; const steps = Math.ceil(L / this.cell), seen = new Set(); for (let i = 0; i <= steps; i++) { const t = i / steps * L; this.near(ax + ux * t, az + uz * t, 1, s => { if (seen.has(s)) return; seen.add(s); const px = s.x - ax, pz = s.z - az, a = px * ux + pz * uz; if (a < .6 || a > L - .4) return; if (Math.abs(px * uz - pz * ux) < s.r * .8) o += s.tree ? .7 : 1; }); } return Math.min(1, o); }
  // 울타리 안 길찾기 격자. clear: 괴물이 끼지 않을 여유 폭
  buildNav() { const x0 = -66, z0 = -102, n = 132; this.nav = { x0, z0, n }; this.navs = {}; for (const [k, c] of [['m', .95], ['p', .42]]) { const a = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = x0 + i + .5, z = z0 + j + .5; let b = !this.inside(x, z) || this.fenceDist(x, z).d < (k === 'm' ? 1.5 : .9); if (!b) this.near(x, z, 3, s => { if (dist2(s.x, s.z, x, z) < s.r + c) b = true; }); const q = this.map.shrineRect; if (x > q[0] - c && x < q[2] + c && z > q[1] - c && z < q[3] + c) b = true; a[j * n + i] = b ? 1 : 0; } this.navs[k] = a; } this.flood(); }
  // 본체가 갈 수 있는 칸만 남긴다(고립된 칸으로 들어가 끼는 일을 막는다)
  flood() { const { n } = this.nav; for (const k of ['m', 'p']) { const a = this.navs[k], s = this.cellOf(0, -20), seen = new Uint8Array(n * n), q = [s]; seen[s] = 1; while (q.length) { const c = q.pop(); for (const d of [1, -1, n, -n]) { const e = c + d; if (e >= 0 && e < n * n && !a[e] && !seen[e]) { seen[e] = 1; q.push(e); } } } for (let i = 0; i < n * n; i++) if (!seen[i]) a[i] = 1; } }
  cellOf(x, z) { const { x0, z0, n } = this.nav; return clamp(Math.floor(z - z0), 0, n - 1) * n + clamp(Math.floor(x - x0), 0, n - 1); }
  cellPos(c) { const { x0, z0, n } = this.nav; return [x0 + (c % n) + .5, z0 + ((c / n) | 0) + .5]; }
  freeCell(k, x, z, max = 14) { const a = this.navs[k], { n } = this.nav, c = this.cellOf(x, z); if (!a[c]) return c; const ci = c % n, cj = (c / n) | 0; let best = -1, bd = 1e9; for (let r = 1; r <= max && best < 0; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const x2 = ci + i, z2 = cj + j; if (x2 < 0 || z2 < 0 || x2 >= n || z2 >= n) continue; const e = z2 * n + x2; if (!a[e]) { const [px, pz] = this.cellPos(e), d = dist2(px, pz, x, z); if (d < bd) { bd = d; best = e; } } } return best < 0 ? this.cellOf(0, -20) : best; }
  path(k, ax, az, bx, bz, raw) {
    const a = this.navs[k], { n } = this.nav, s = this.freeCell(k, ax, az), e = this.freeCell(k, bx, bz), N = n * n;
    if (!this.gs) { this.gs = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Uint32Array(N); this.stamp = 0; }
    const g = this.gs, from = this.from, mark = this.mark, st = ++this.stamp, ex = e % n, ez = (e / n) | 0, hp = [], hf = [];
    const push = (c, f) => { let i = hp.length; hp.push(c); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hp[i] = hp[p]; hf[i] = hf[p]; i = p; } hp[i] = c; hf[i] = f; };
    const pop = () => { const r = hp[0], c = hp.pop(), f = hf.pop(), L = hp.length; if (L) { let i = 0; for (; ;) { let q = 2 * i + 1; if (q >= L) break; if (q + 1 < L && hf[q + 1] < hf[q]) q++; if (hf[q] >= f) break; hp[i] = hp[q]; hf[i] = hf[q]; i = q; } hp[i] = c; hf[i] = f; } return r; };
    const H = c => { const dx = Math.abs(c % n - ex), dz = Math.abs(((c / n) | 0) - ez); return Math.max(dx, dz) + .414 * Math.min(dx, dz); };
    g[s] = 0; mark[s] = st; from[s] = -1; push(s, H(s)); let ok = false;
    while (hp.length) { const c = pop(); if (c === e) { ok = true; break; } const ci = c % n, cj = (c / n) | 0; for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; const x = ci + i, z = cj + j; if (x < 0 || z < 0 || x >= n || z >= n) continue; const d = z * n + x; if (a[d]) continue; if (i && j && (a[cj * n + x] || a[z * n + ci])) continue; const w = g[c] + (i && j ? 1.414 : 1); if (mark[d] !== st || w < g[d] - 1e-4) { mark[d] = st; g[d] = w; from[d] = c; push(d, w + H(d)); } } }
    if (!ok) return [this.cellPos(s)];
    const cells = []; for (let c = e; c !== -1; c = from[c]) cells.push(c); cells.reverse();
    // 줄 당기기: 곧게 갈 수 있으면 중간 점을 버린다
    const pts = cells.map(c => this.cellPos(c)); if (raw) return pts; const out = [pts[0]]; let i = 0; while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 14); while (j > i + 1 && !this.clearLine(k, pts[i], pts[j])) j--; out.push(pts[j]); i = j; } return out;
  }
  clearLine(k, p, q) { const a = this.navs[k], L = dist2(p[0], p[1], q[0], q[1]), n = Math.ceil(L / .35); for (let i = 0; i <= n; i++) if (a[this.cellOf(lerp(p[0], q[0], i / n), lerp(p[1], q[1], i / n))]) return false; return true; }
  onTrail(x, z) { return polyDist(this.map.trail, x, z); }
  trailAt(s) { return polyAt(this.map.trail, s); }
  landmarkNear(x, z) { let b = null, d = 1e9; for (const l of this.map.landmarks) { const e = dist2(l.x, l.z, x, z); if (e < d) { d = e; b = l; } } return b; }
}
