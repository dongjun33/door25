// 칸칸다라의 머리. 첫째 밤은 나무와 줄을 타고(N1), 둘째 밤은 미끄러져 다닌다(N2).
import { clamp, dist2, turnTo, yawTo, wrapPi, fwd, lerp, polyDist } from '../core/math.js';
export class Monster {
  constructor(sim) { this.sim = sim; this.w = sim.w; this.on = false; this.mode = 0; this.x = 0; this.y = 0; this.z = -60; this.yaw = 0; this.v = 0; this.st = 'hide'; this.tg = -1; this.t = 0; this.a0 = [0, 0, -60]; this.a1 = [0, 0, -60]; this.k = 1; this.path = []; this.holdT = 0; this.memo = null; this.out = false; }
  set(st, extra) { if (this.st !== st) { this.st = st; this.t = 0; } Object.assign(this, extra); }
  // ── 첫째 밤 ──
  peek(tree) { this.on = true; this.mode = 1; const w = this.w; this.x = tree.x; this.z = tree.z; this.y = w.ground(tree.x, tree.z) + 1.5; this.tree = tree; this.a0 = this.a1 = [this.x, this.y, this.z, tree.r]; this.k = 1; this.set('peek'); }
  startChase(route) { this.route = route; this.rLen = polyDist(route, 0, 0).len; this.s = Math.max(0, polyDist(route, this.x, this.z).s); this.set('chase1'); this.side = 1; this.leap(); }
  leap() {
    const c = this.sim.D.monster.n1, w = this.w; this.a0 = [this.x, this.y, this.z, this.a1[3] || 0]; let best = null, bs = -1e9;
    const tg = this.sim.lastRunner(); const ts = tg ? polyDist(this.route, tg.x, tg.z).s : this.s + 5, near = ts - this.s < 6;
    if (!near) w.map.trees.forEach(t => { const d = dist2(t.x, t.z, this.x, this.z); if (d < c.leapMin || d > c.leapMax) return; const q = polyDist(this.route, t.x, t.z); if (q.d > 7 || q.s < this.s + 1.4 || q.s > ts - 1) return; const sd = Math.sign(t.x - q.x) || 1, sc = q.s - this.s - q.d * .35 + (sd === this.side ? -1.5 : 1); if (sc > bs) { bs = sc; best = t; } });
    // 울타리 앞: 줄 위로 올라탄다
    const fz = w.map.climb.z; if (this.z < fz - .5 && this.z > fz - 6.5 && this.s < ts) { this.a1 = [clamp(this.x, -4, 4), w.ground(this.x, fz) + 2.0, fz, 0]; this.fenceHop = true; }
    else if (best) { this.side = -this.side; const h = lerp(c.height[0], c.height[1], this.sim.R()); this.a1 = [best.x, w.ground(best.x, best.z) + h, best.z, best.r]; }
    else { const step = near ? 1.6 : 2.6, q = this.rAt(this.s + step), px = near && tg ? tg.x : q[0], pz = near && tg ? tg.z : q[1], d = dist2(px, pz, this.x, this.z) || 1, m = Math.min(1, step / d); const x = this.x + (px - this.x) * m, z = this.z + (pz - this.z) * m; this.a1 = [x, w.ground(x, z) + .85, z, 0]; }
    this.k = 0; this.kd = Math.max(.3, Math.hypot(this.a1[0] - this.a0[0], this.a1[1] - this.a0[1], this.a1[2] - this.a0[2]));
  }
  rAt(s) { let p = this.route; for (let i = 0; i + 1 < p.length; i++) { const L = dist2(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]); if (s <= L || i + 2 === p.length) { const t = clamp(s / L); return [lerp(p[i][0], p[i + 1][0], t), lerp(p[i][1], p[i + 1][1], t)]; } s -= L; } return p[0]; }
  step1(dt) {
    const c = this.sim.D.monster.n1, S = this.sim; this.t += dt; if (this.st !== 'chase1') return;
    const tg = S.lastRunner(); let sp = c.speed; if (!tg) return;
    this.s = Math.max(this.s, polyDist(this.route, this.x, this.z).s - .5); const ts = polyDist(this.route, tg.x, tg.z).s, gap = ts - this.s;
    if (gap > c.rubberFar) sp *= 1.45; else if (gap < c.rubberNear) sp *= tg.human ? .9 : .6;
    if (S.snagHold()) { const d = dist2(this.x, this.z, tg.x, tg.z); if (d < 4.2) sp *= .12; else sp *= .55; }
    if (this.wait > 0) { this.wait -= dt; return; }
    this.k = Math.min(1, this.k + sp * dt / this.kd); const k = this.k, e = k * k * (3 - 2 * k), arc = Math.sin(Math.PI * k) * Math.min(.7, this.kd * .12);
    const ox = this.x, oz = this.z; this.x = lerp(this.a0[0], this.a1[0], e); this.z = lerp(this.a0[2], this.a1[2], e); this.y = lerp(this.a0[1], this.a1[1], e) + arc;
    const dx = this.a1[0] - this.a0[0], dz = this.a1[2] - this.a0[2]; if (Math.hypot(dx, dz) > .1) this.yaw = turnTo(this.yaw, yawTo(dx, dz), 5 * dt); this.v = Math.hypot(this.x - ox, this.z - oz) / dt;
    if (k >= 1) this.leap();
    if (tg.human && !tg.climb && tg.state === 'free' && !S.snagHold() && dist2(this.x, this.z, tg.x, tg.z) < c.grab) S.softCatch(tg);
  }
  // ── 둘째 밤 ──
  start2(x, z) { this.on = true; this.mode = 2; this.x = x; this.z = z; this.y = this.w.ground(x, z); this.out = false; this.path = []; this.set('patrol'); this.goal = null; }
  go(x, z, raw) { this.path = this.w.path('m', this.x, this.z, x, z, raw).slice(raw ? 0 : 1); this.goal = [x, z]; this.repath = .6; }
  // 소리를 듣는다. 그 자리로 바로 달려온다.
  hear(x, z, range, why) { if (!this.on || this.mode !== 2 || this.busy()) return false; const d = dist2(x, z, this.x, this.z); if (d > range) return false; if (this.st === 'chase' && why !== 'bell') return false; if (this.st === 'chase' && d > 9 && this.tg >= 0 && dist2(this.sim.P[this.tg].x, this.sim.P[this.tg].z, this.x, this.z) < 8) return false; this.set('rush', { why }); this.go(x, z); this.sim.ev({ t: 'm', a: 'hear', d }); return true; }
  busy() { return ['grab', 'drag', 'retreat', 'held', 'scream', 'overfence'].includes(this.st) || this.holdT > 0; }
  prey() { return this.sim.P.filter(p => p.human && p.role !== 'B' && !p.taken && p.state === 'free' && (p.side === 'in' || this.out)); }
  see(p) { // 0 못 봄, 1 어렴풋이(불빛), 2 또렷이
    const c = this.sim.D.monster.n2, d = dist2(p.x, p.z, this.x, this.z); const bl = this.w.block(this.x, this.z, p.x, p.z), a = Math.abs(wrapPi(yawTo(p.x - this.x, p.z - this.z) - this.yaw));
    if (p.light) { if (d < c.lightClose && bl < .9) return 2; if (d < c.lightRange && bl < .99) return 1; if (d < c.lightRange * .45) return 1; }
    if (d < c.seeDark && a < c.seeCone && bl < .9) return 2; if (d < 1.9) return 2; return 0; }
  hold(t) { this.holdT = Math.max(this.holdT, t); this.v = 0; this.sim.ev({ t: 'm', a: 'held', d: t }); }
  step2(dt) {
    const c = this.sim.D.monster.n2, S = this.sim; if (this.holdT > 0) { this.holdT -= dt; this.v = 0; return; } this.t += dt;
    const boost = 1 + Math.min(4, S.box.wrong) * c.wrongBoost; let sp = 0;
    if (S.night2T < S.D.rules.night2.peacefulStart && this.st === 'patrol') { sp = c.patrol; }
    const prey = this.prey(); let bestP = null, bestV = 0, bd = 1e9;
    if (!this.busy() && S.night2T > 6) for (const p of prey) { const v = this.see(p), d = dist2(p.x, p.z, this.x, this.z); if (v > bestV || (v === bestV && d < bd)) { bestP = p; bestV = v; bd = d; } }
    switch (this.st) {
      case 'patrol': sp = c.patrol * boost; if (!this.path.length) this.go(...this.patrolGoal()); break;
      case 'suspicious': sp = c.suspicious * boost; if (!this.path.length) this.set('search'); break;
      case 'rush': sp = c.rush * Math.min(1.12, boost); if (!this.path.length) this.set('search'); break;
      case 'search': sp = 0; this.yaw = wrapPi(this.yaw + Math.sin(this.t * 1.3) * 1.1 * dt); if (this.t > c.search) { this.set('patrol'); this.go(...this.patrolGoal(true)); } break;
      case 'chase': { const p = S.P[this.tg]; sp = c.chase * boost; if (!p || p.taken || p.state !== 'free' || (p.side !== 'in' && !this.out)) { this.set('search'); break; } if (this.see(p) === 2) { this.lost = 0; this.memo = [p.x, p.z]; } else { this.lost = (this.lost || 0) + dt; if (p.light || p.spd > 3) this.memo = [p.x, p.z]; } this.repath -= dt; if (this.repath <= 0 && this.memo) { this.go(...this.memo); this.repath = .4; } if (this.lost > c.lose) this.set('search'); break; }
      case 'grab': { const p = S.P[this.tg]; this.v = 0; if (p) this.yaw = turnTo(this.yaw, yawTo(p.x - this.x, p.z - this.z), 6 * dt); return; }
      case 'drag': sp = 2.6; if (!this.path.length || this.t > 5) { this.set('retreat'); } break;
      case 'retreat': sp = this.out ? 0 : c.patrol * 1.9; if (this.out) this.path = []; else if (!this.path.length) this.go(...this.patrolGoal(true)); if (this.t > (S.chase2 ? 3.5 : c.retreat)) { this.set(S.chase2 ? 'final' : 'patrol'); } break;
      case 'scream': this.v = 0; if (this.t > 3.2) this.set('final'); return;
      case 'overfence': { this.v = 0; const k = clamp(this.t / 2.6); this.z = lerp(this.fz0, this.w.map.climb.z + 2.2, k); this.x = lerp(this.fx0, 0, k); this.y = this.w.ground(this.x, this.z); this.yaw = turnTo(this.yaw, Math.PI, 3 * dt); if (k >= 1) { this.out = true; this.set('final'); this.path = []; } return; }
      case 'final': { const p = this.finalTarget(); if (!p) { this.v = 0; return; } const d = dist2(p.x, p.z, this.x, this.z); sp = c.final * (d > 24 ? 1.35 : d > 14 ? 1.12 : d < 5 ? .93 : 1); this.repath = (this.repath || 0) - dt;
        if (!this.out) { if (p.side === 'out') { if (this.z > this.w.map.climb.z - 4.2 && Math.abs(this.x) < 5) { this.fz0 = this.z; this.fx0 = this.x; this.set('overfence'); this.sim.ev({ t: 'm', a: 'fence' }); return; } if (this.repath <= 0) { this.go(0, this.w.map.climb.z - 2); this.repath = 1; } } else if (this.repath <= 0) { this.go(p.x, p.z); this.repath = .35; } }
        else { const q = this.w.onTrail(this.x, this.z), tq = this.w.onTrail(p.x, p.z); const nx = q.s - Math.min(3.5, Math.max(0, q.s - tq.s)), a = this.w.trailAt(nx); this.path = Math.abs(q.s - tq.s) < 3 ? [[p.x, p.z]] : [[a[0], a[1]]]; }
        if (d < c.grab && p.human && p.state === 'free' && !p.climb) { S.grab(p); return; } break; }
    }
    // 새로 알아챈 것
    if (['patrol', 'suspicious', 'search', 'rush'].includes(this.st) && bestP) {
      if (bestV === 2) { this.notice = (this.notice || 0) + dt * (bd < 3 ? 3 : 1); if (this.notice > c.minNotice) { this.notice = 0; this.set('chase', { tg: bestP.i, lost: 0, memo: [bestP.x, bestP.z], repath: 0 }); S.ev({ t: 'm', a: 'chase', p: bestP.i }); } }
      else if (bestV === 1 && this.st !== 'rush') { this.notice = Math.max(0, (this.notice || 0) - dt); this.lit = (this.lit || 0) + dt; if (this.lit > 1.6 && (this.st !== 'suspicious' || (this.repath -= dt) <= 0)) { this.set('suspicious'); this.go(bestP.x, bestP.z); this.repath = 1.4; } }
    } else { this.lit = Math.max(0, (this.lit || 0) - dt); this.notice = Math.max(0, (this.notice || 0) - dt * .5); }
    if ((this.st === 'chase' || this.st === 'rush') && !S.chase2) for (const p of prey) if (dist2(p.x, p.z, this.x, this.z) < c.grab && !p.climb && p.safe <= 0) { S.grab(p); return; }
    this.advance(sp, dt);
  }
  finalTarget() { let b = null, d = 1e9; for (const p of this.sim.P) { if (!p.human || p.role === 'B' || p.taken || p.escaped) continue; const e = dist2(p.x, p.z, this.x, this.z); if (e < d) { d = e; b = p; } } return b; }
  advance(sp, dt) {
    const c = this.sim.D.monster.n2; while (this.path.length && dist2(this.path[0][0], this.path[0][1], this.x, this.z) < .55) this.path.shift();
    if (!this.path.length) { this.v = Math.max(0, this.v - 6 * dt); return; }
    const [tx, tz] = this.path[0], want = yawTo(tx - this.x, tz - this.z), off = Math.abs(wrapPi(want - this.yaw)); this.yaw = turnTo(this.yaw, want, c.turn * (1 + sp * .35) * dt);
    const tv = sp * clamp(1.25 - off * .8, .12, 1); this.v += clamp(tv - this.v, -8 * dt, 3.4 * dt);
    const f = fwd(this.yaw); let nx = this.x + f[0] * this.v * dt, nz = this.z + f[1] * this.v * dt;
    if (!this.out) { const a = this.w.navs.m; if (a[this.w.cellOf(nx, nz)]) { const d = dist2(tx, tz, this.x, this.z) || 1; nx = this.x + (tx - this.x) / d * this.v * dt; nz = this.z + (tz - this.z) / d * this.v * dt; this.yaw = turnTo(this.yaw, want, 5 * dt); if (a[this.w.cellOf(nx, nz)]) { const q = this.w.cellPos(this.w.freeCell('m', nx, nz)); const e = dist2(q[0], q[1], this.x, this.z) || 1, m = Math.min(1, Math.max(.6, this.v) * dt / e); nx = this.x + (q[0] - this.x) * m; nz = this.z + (q[1] - this.z) * m; } } }
    // 제자리걸음이면 칸 하나하나를 따라가는 길로 바꾼다
    this.stT = (this.stT || 0) + dt; if (!this.stP) this.stP = [this.x, this.z]; if (this.stT > .8) { if (sp > .5 && !this.out && dist2(nx, nz, ...this.stP) < .25 && this.path.length) { const e = this.goal || this.path[this.path.length - 1]; this.go(e[0], e[1], true); if (this.path.length) { const q = this.path[0]; nx += (q[0] - nx) * .25; nz += (q[1] - nz) * .25; } } this.stT = 0; this.stP = [nx, nz]; }
    this.x = nx; this.z = nz; this.y = this.w.ground(nx, nz);
    // 방울 줄을 지나면 괴물도 방울을 울린다(위치를 짐작할 단서)
    this.sim.crossRope(this, 'm');
  }
  // 어슬렁거릴 곳. 사람과 너무 멀지도, 바로 앞도 아니게 고른다.
  patrolGoal(away) { const S = this.sim, P = this.prey(), nodes = Object.values(this.w.map.nodes); let best = nodes[0], bs = -1e9; for (const n of nodes) { const d = dist2(n[0], n[1], this.x, this.z); if (d < 9) continue; let near = 60; for (const p of P) near = Math.min(near, dist2(n[0], n[1], p.x, p.z)); const calm = S.night2T < S.D.rules.night2.peacefulStart || away; const want = calm ? 48 : 21; const sc = -Math.abs(near - want) - d * .08 + S.R() * 14; if (sc > bs) { bs = sc; best = n; } } return best; }
  snap() { const r = v => Math.round(v * 100) / 100; return this.on ? { m: this.mode, x: r(this.x), y: r(this.y), z: r(this.z), w: r(this.yaw), v: r(this.v), st: this.st, tg: this.tg, h: this.holdT > 0 ? 1 : 0, ...(this.mode === 1 ? { a0: this.a0.map(r), a1: this.a1.map(r), k: r(this.k) } : {}) } : null; }
}
