// AI 친구. 잡히지 않고 괴물을 부르지도 않는다. 길을 막지 않고, 멀어지면 화면 밖에서 따라붙는다.
import { clamp, dist2, turnTo, yawTo, wrapPi, fwd, polyDist } from '../core/math.js';
export class Friend {
  constructor(sim, p) { this.sim = sim; this.p = p; this.w = sim.w; this.path = []; this.re = 0; this.stuck = 0; this.goal = null; this.mode = 'follow'; this.off = sim.R.range(-1, 1); this.wob = sim.R() * 9; this.talkT = 5; }
  go(x, z, run) { this.mode = 'goto'; this.goal = [x, z]; this.run = !!run; this.re = 0; }
  follow() { this.mode = 'follow'; this.goal = null; }
  leader() { const p = this.p; let b = null, d = 1e9; for (const q of this.sim.P) { if (!q.human || q.taken || q.role === 'B' && this.sim.ph === 'night2' || q.zone !== p.zone && false) continue; const e = dist2(p.x, p.z, q.x, q.z); if (e < d) { d = e; b = q; } } return b; }
  seenBy(x, z) { // 사람 시야 안인가
    return this.sim.P.some(q => q.human && !q.taken && dist2(q.x, q.z, x, z) < 45 && Math.abs(wrapPi(yawTo(x - q.x, z - q.z) - q.yaw)) < 1.05 && this.w.block(q.x, q.z, x, z) < .95); }
  step(dt) {
    const p = this.p, S = this.sim; if (p.state !== 'free' || p.climb || p.hidden) { p.spd = 0; return; }
    if (p.side === 'house') return this.houseStep(dt);
    const L = this.leader(); let tx, tz, stop = .5, run = this.run;
    if (this.mode === 'goto') { [tx, tz] = this.goal; }
    else { if (!L) { p.spd = 0; return; }
      const d = dist2(p.x, p.z, L.x, L.z);
      if (L.side !== p.side) { // 따라 넘는다
        const c = this.w.map.climb, sx = clamp(L.x + 1.3 * Math.sign(this.off), -4.2, 4.2); tx = sx; tz = p.side === 'out' ? c.z + .9 : c.z - .9; run = true; if (dist2(p.x, p.z, tx, tz) < 1.1) { S.climb(p); return; } }
      else { const f = fwd(L.yaw), side = this.off > 0 ? 1.25 : -1.25; tx = L.x - f[0] * 1.5 + f[1] * -side; tz = L.z - f[1] * 1.5 + f[0] * side; stop = .7; run = d > 5.5 || (L.spd > 3 && d > 2.2); if (d < 2.7 && L.spd < .3) { stop = 3.1; } } }
    let gx = tx, gz = tz; const D = dist2(p.x, p.z, tx, tz);
    if (this.mode === 'goto' && D < .6) { p.spd = 0; this.idle(dt, L); return; }
    // 길 고르기: 안쪽은 격자 길, 산길은 선을 따라
    if (p.side === 'in' && D > 3) { this.re -= dt; if (this.re <= 0 || !this.path.length) { this.path = this.w.path('p', p.x, p.z, tx, tz).slice(1); this.re = .8; } while (this.path.length > 1 && dist2(this.path[0][0], this.path[0][1], p.x, p.z) < .8) this.path.shift(); if (this.path.length) [gx, gz] = this.path[0]; }
    else if (p.side === 'out' && D > 4) { const a = this.w.onTrail(p.x, p.z), b = this.w.onTrail(tx, tz); if (Math.abs(a.s - b.s) > 3) { const q = this.w.trailAt(a.s + Math.sign(b.s - a.s) * 3); gx = q[0] + this.off * .9; gz = q[1]; } }
    const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz); const far = this.mode === 'goto' ? D : (L ? dist2(p.x, p.z, L.x, L.z) : 0);
    let sp = 0; if (D > stop) sp = run ? (far > 9 ? 5.0 : 4.4) : clamp(D * 1.1, .8, 2.3);
    p.spd += (sp - p.spd) * Math.min(1, dt * 6);
    let vx = d > .01 ? dx / d * p.spd : 0, vz = d > .01 ? dz / d * p.spd : 0;
    // 사람에게 길을 비켜 준다
    for (const q of S.P) if (q !== p && !q.taken && !q.hidden) { const e = dist2(p.x, p.z, q.x, q.z); if (e < 1.05 && e > .001) { const m = (1.05 - e) * (q.human ? 4.5 : 2.5); vx += (p.x - q.x) / e * m; vz += (p.z - q.z) / e * m; } }
    const ox = p.x, oz = p.z;[p.x, p.z] = this.w.move(p.side, p.x, p.z, vx * dt, vz * dt); const mv = dist2(ox, oz, p.x, p.z) / dt; p.spd = Math.min(p.spd, mv + .3);
    if (sp > .8 && mv < sp * .25) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * 2);
    if (this.stuck > 1.2) { this.off = -this.off; this.path = []; this.re = 0; }
    if (mv > .25) p.yaw = turnTo(p.yaw, yawTo(p.x - ox, p.z - oz), 7 * dt); else this.idle(dt, L);
    // 뒤처지면 화면 밖에서 따라붙기
    if (L && this.mode === 'follow' && (far > 17 || this.stuck > 2.5) && !this.seenBy(p.x, p.z)) this.catchUp(L);
    else if (L && far > 40) this.catchUp(L, true);
  }
  catchUp(L, force) { const p = this.p; for (let i = 0; i < 10; i++) { const a = L.yaw + Math.PI + this.sim.R.range(-.9, .9), r = 7 + i * .4; let x = L.x - Math.sin(a) * r, z = L.z - Math.cos(a) * r;[x, z] = this.w.move(L.side, x, z, 0, 0); if (L.side === 'in' && this.w.navs.p[this.w.cellOf(x, z)]) continue; if (!force && this.seenBy(x, z)) continue; if (dist2(x, z, L.x, L.z) < 4) continue; p.x = x; p.z = z; p.side = L.side; p.yaw = L.yaw; p.tele++; this.stuck = 0; this.path = []; return true; } return false; }
  idle(dt, L) { const p = this.p, M = this.sim.M; this.wob += dt; p.spd *= .8; let y = L ? yawTo(L.x - p.x, L.z - p.z) : p.yaw; if (this.face) y = yawTo(this.face[0] - p.x, this.face[1] - p.z); else if (M.on && dist2(M.x, M.z, p.x, p.z) < 25) y = yawTo(M.x - p.x, M.z - p.z); else y += Math.sin(this.wob * .5) * .9; p.yaw = turnTo(p.yaw, y, 2.6 * dt); }
  houseStep(dt) { const p = this.p; if (this.mode !== 'goto') { p.spd = 0; const L = this.leader(); if (L && dist2(L.x, L.z, p.x, p.z) < 1) { [p.x, p.z] = this.w.move('house', p.x, p.z, (p.x - L.x) * dt * 3, (p.z - L.z) * dt * 3); } this.idle(dt, L); return; } if (this.hg !== this.goal) { this.hg = this.goal; this.path = this.w.housePath(p.x, p.z, ...this.goal); } while (this.path.length > 1 && dist2(p.x, p.z, ...this.path[0]) < .3) this.path.shift(); const G = this.path[0] || this.goal, dx = G[0] - p.x, dz = G[1] - p.z, d = Math.hypot(dx, dz); if (dist2(p.x, p.z, ...this.goal) < .35 || d < .1) { p.spd = 0; this.idle(dt, null); return; } const s = Math.min(1.5, d * 3); const ox = p.x, oz = p.z;[p.x, p.z] = this.w.move('house', p.x, p.z, dx / d * s * dt, dz / d * s * dt); p.spd = dist2(ox, oz, p.x, p.z) / dt; if (p.spd > .2) p.yaw = turnTo(p.yaw, yawTo(p.x - ox, p.z - oz), 7 * dt); if (p.spd < .2) { this.stuck += dt; if (this.stuck > 2) { this.mode = 'follow'; this.stuck = 0; } } }
}
