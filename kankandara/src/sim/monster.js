// 칸칸다라의 머리. 첫째 밤은 나무와 줄을 타고(N1), 둘째 밤은 미끄러져 다닌다(N2).
import { clamp, dist2, turnTo, yawTo, wrapPi, fwd, lerp, polyDist } from '../core/math.js';
export class Monster {
  constructor(sim) { this.sim = sim; this.w = sim.w; this.on = false; this.mode = 0; this.x = 0; this.y = 0; this.z = -60; this.yaw = 0; this.v = 0; this.st = 'hide'; this.tg = -1; this.t = 0; this.a0 = [0, 0, -60]; this.a1 = [0, 0, -60]; this.k = 1; this.path = []; this.holdT = 0; this.memo = null; }
  set(st, extra) { if (this.st !== st) { this.st = st; this.t = 0; } Object.assign(this, extra); }
  // ── 첫째 밤 ──
  peek(tree) { this.on = true; this.mode = 1; const w = this.w; this.x = tree.x; this.z = tree.z; this.y = w.ground(tree.x, tree.z) + 1.5; this.tree = tree; this.a0 = this.a1 = [this.x, this.y, this.z, tree.r]; this.k = 1; this.set('peek'); }
  startChase(route) { this.route = route; this.rLen = polyDist(route, 0, 0).len; this.s = Math.max(0, polyDist(route, this.x, this.z).s); this.set('chase1'); this.side = 1; this.leap(); }
  leap() {
    const c = this.sim.D.monster.n1, w = this.w, S = this.sim, fz = w.map.climb.z, hold = S.snagHold(); this.a0 = [this.x, this.y, this.z, this.a1[3] || 0]; this.toF = false; let best = null, bs = -1e9;
    const tg = S.lastRunner(); const ts = tg ? polyDist(this.route, tg.x, tg.z).s : this.s + 9, near = tg && ts - this.s < 6;
    if (!near) w.map.trees.forEach(t => { const d = dist2(t.x, t.z, this.x, this.z); if (d < c.leapMin || d > c.leapMax || t.z > fz - 2) return; const q = polyDist(this.route, t.x, t.z); if (q.d > 7 || q.s < this.s + 1.4 || q.s > ts - 1) return; const sd = Math.sign(t.x - q.x) || 1, sc = q.s - this.s - q.d * .35 + (sd === this.side ? -1.5 : 1); if (sc > bs) { bs = sc; best = t; } });
    // 모두 넘어갔으면 울타리로 뛰어들어 매달린다. 울타리는 넘지 못한다
    if (!tg && this.z > fz - 6.5) { const x = this.clingX(); this.a1 = [x, w.ground(x, fz - .47) + 1.5, fz - .47, 0]; this.toF = true; }
    else if (best) { this.side = -this.side; const h = lerp(c.height[0], c.height[1], S.R()); this.a1 = [best.x, w.ground(best.x, best.z) + h, best.z, best.r]; }
    else { const step = near && !hold ? 1.6 : 2.6, q = this.rAt(this.s + step), px = near && tg ? tg.x : q[0], pz = near && tg ? tg.z : q[1], d = dist2(px, pz, this.x, this.z) || 1, m = Math.min(1, step / d); const x = this.x + (px - this.x) * m, z = Math.min(fz - 1.2, this.z + (pz - this.z) * m); this.a1 = [x, w.ground(x, z) + .85, z, 0]; }
    // 친구가 걸려 있는 동안은 멈칫멈칫 다가온다: 시간이 다 될 때 닿는다
    if (hold && tg) { const n = Math.ceil(Math.max(0, dist2(this.x, this.z, tg.x, fz - 1.2)) / 2.6); this.wait = n < 1 ? .4 : clamp((S.snagEnd - .4 - S.T) / n - .64, 0, 2.6); }
    this.k = 0; this.kd = Math.max(.3, Math.hypot(this.a1[0] - this.a0[0], this.a1[1] - this.a0[1], this.a1[2] - this.a0[2]));
  }
  clingX() { const fz = this.w.map.climb.z; let b = 0, d = 1e9; for (const p of this.sim.P) { if (!p.human || p.taken || p.side !== 'out') continue; const e = dist2(p.x, p.z, 0, fz); if (e < d) { d = e; b = p.x; } } return (b < 0 ? -1 : 1) * clamp(Math.abs(b), 1.15, 2.7); } // 기둥을 피해 줄 사이에 매달린다
  // 울타리 안쪽에 매달려 흔든다
  cling() { this.set('cling', { path: [], v: 0, holdT: 0 }); this.z = this.w.map.climb.z - .47; this.y = this.w.ground(this.x, this.z) + (this.mode === 1 ? 1 : 0); this.a0 = this.a1 = [this.x, this.y, this.z, 0]; this.sim.ev({ t: 'slam', x: this.x }); }
  clingStep(dt) { this.v = 0; this.yaw = turnTo(this.yaw, Math.PI, 8 * dt); const x = this.clingX(); this.x += clamp(x - this.x, -.35 * dt, .35 * dt); }
  rAt(s) { let p = this.route; for (let i = 0; i + 1 < p.length; i++) { const L = dist2(p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]); if (s <= L || i + 2 === p.length) { const t = clamp(s / L); return [lerp(p[i][0], p[i + 1][0], t), lerp(p[i][1], p[i + 1][1], t)]; } s -= L; } return p[0]; }
  step1(dt) {
    const c = this.sim.D.monster.n1, S = this.sim; this.t += dt; if (this.st === 'cling') return this.clingStep(dt); if (this.st !== 'chase1') return; if (S.redo) { this.v = 0; return; }
    const tg = S.lastRunner(); let sp = c.speed;
    this.s = Math.max(this.s, polyDist(this.route, this.x, this.z).s - .5); const gap = tg ? polyDist(this.route, tg.x, tg.z).s - this.s : 0; if (!tg) sp = 7;
    else if (gap > c.rubberFar) sp *= 1.45; else if (S.snagHold()) sp *= 1; else if (gap < c.rubberNear) sp *= tg.human ? .9 : .6;
    if (this.wait > 0) { this.wait -= dt; this.v = 0; if (tg || this.wait > 90) return; this.wait = 0; }
    this.k = Math.min(1, this.k + sp * dt / this.kd); const k = this.k, e = k * k * (3 - 2 * k), arc = Math.sin(Math.PI * k) * Math.min(.7, this.kd * .12);
    const ox = this.x, oz = this.z; this.x = lerp(this.a0[0], this.a1[0], e); this.z = lerp(this.a0[2], this.a1[2], e); this.y = lerp(this.a0[1], this.a1[1], e) + arc;
    const dx = this.a1[0] - this.a0[0], dz = this.a1[2] - this.a0[2]; if (Math.hypot(dx, dz) > .1) this.yaw = turnTo(this.yaw, yawTo(dx, dz), 5 * dt); this.v = Math.hypot(this.x - ox, this.z - oz) / dt;
    if (k >= 1) { if (this.toF) return this.cling(); this.leap(); }
    if (tg && tg.human && tg.side === 'in' && !tg.climb && tg.state === 'free' && !S.snagHold() && dist2(this.x, this.z, tg.x, tg.z) < c.grab) S.softCatch(tg);
  }
  // ── 둘째 밤 ──
  start2(x, z) { this.on = true; this.mode = 2; this.x = x; this.z = z; this.y = this.w.ground(x, z); this.path = []; this.set('patrol'); this.goal = null; }
  go(x, z, raw) { this.path = this.w.path('m', this.x, this.z, x, z, raw).slice(raw ? 0 : 1); this.goal = [x, z]; this.repath = .6; }
  // 소리를 듣는다. 그 자리로 바로 달려온다.
  hear(x, z, range, why) { if (!this.on || this.mode !== 2 || this.busy() || this.sim.chase2) return false; const d = dist2(x, z, this.x, this.z); if (d > range) return false; if (this.st === 'chase' && why !== 'bell') return false; if (this.st === 'chase' && d > 9 && this.tg >= 0 && dist2(this.sim.P[this.tg].x, this.sim.P[this.tg].z, this.x, this.z) < 8) return false; this.set('rush', { why }); this.go(x, z); this.sim.ev({ t: 'm', a: 'hear', d }); return true; }
  busy() { return ['grab', 'drag', 'retreat', 'held', 'scream', 'call', 'lunge', 'cling'].includes(this.st) || this.holdT > 0; }
  prey() { return this.sim.P.filter(p => p.human && p.role !== 'B' && !p.taken && p.state === 'free' && p.side === 'in'); }
  see(p) { // 0 못 봄, 1 어렴풋이(불빛), 2 또렷이
    const c = this.sim.D.monster.n2, d = dist2(p.x, p.z, this.x, this.z); const bl = this.w.block(this.x, this.z, p.x, p.z), a = Math.abs(wrapPi(yawTo(p.x - this.x, p.z - this.z) - this.yaw));
    if (p.light) { if (d < c.lightClose && bl < .9) return 2; if (d < c.lightRange && bl < .99) return 1; if (d < c.lightRange * .45) return 1; }
    if (d < c.seeDark && a < c.seeCone && bl < .9) return 2; if (d < 1.9) return 2; return 0; }
  hold(t) { if (this.st === 'lunge' || this.st === 'cling') return; this.holdT = Math.max(this.holdT, t); this.v = 0; this.sim.ev({ t: 'm', a: 'held', d: t }); }
  step2(dt) {
    const c = this.sim.D.monster.n2, S = this.sim; if (this.holdT > 0) { this.holdT -= dt; this.v = 0; return; } this.t += dt;
    const boost = 1 + Math.min(4, S.box.wrong) * c.wrongBoost, found = S.total ? S.loose.filter(s => s.got).length / S.total : 0, walk = lerp(c.patrol, c.patrolMax, found); let sp = 0;
    if (S.night2T < S.D.rules.night2.peacefulStart && this.st === 'patrol') { sp = walk; }
    const prey = this.prey(); let bestP = null, bestV = 0, bd = 1e9;
    if (!this.busy() && S.night2T > 6) for (const p of prey) { const v = this.see(p), d = dist2(p.x, p.z, this.x, this.z); if (v > bestV || (v === bestV && d < bd)) { bestP = p; bestV = v; bd = d; } }
    switch (this.st) {
      case 'patrol': sp = walk * boost; if (!this.path.length) this.go(...this.patrolGoal()); break;
      case 'suspicious': sp = Math.max(c.suspicious, walk) * boost; if (!this.path.length) this.set('search'); break;
      case 'rush': sp = c.rush * Math.min(1.12, boost); if (!this.path.length) this.set('search'); break;
      case 'search': sp = 0; this.yaw = wrapPi(this.yaw + Math.sin(this.t * 1.3) * 1.1 * dt); if (this.t > c.search) { this.set('patrol'); this.go(...this.patrolGoal(true)); } break;
      case 'chase': { const p = S.P[this.tg]; sp = c.chase * boost; if (!p || p.taken || p.state !== 'free' || p.side !== 'in') { this.set('search'); break; } if (this.see(p) === 2) { this.lost = 0; this.memo = [p.x, p.z]; } else { this.lost = (this.lost || 0) + dt; if (p.light || p.spd > 3) this.memo = [p.x, p.z]; } this.repath -= dt; if (this.repath <= 0 && this.memo) { this.go(...this.memo); this.repath = .4; } if (this.lost > c.lose) this.set('search'); break; }
      case 'grab': { const p = S.P[this.tg]; this.v = 0; if (p) this.yaw = turnTo(this.yaw, yawTo(p.x - this.x, p.z - this.z), 6 * dt); return; }
      case 'drag': sp = 2.6; if (!this.path.length || this.t > 5) { this.set('retreat'); } break;
      case 'retreat': sp = 2.6; if (!this.path.length) this.go(...this.patrolGoal(true)); if (this.t > (S.chase2 ? 3.5 : c.retreat)) { this.set(S.chase2 ? 'final' : 'patrol'); } break;
      case 'scream': this.v = 0; if (this.t > 3.2) this.set('final'); return;
      case 'call': sp = 6; break;
      case 'lunge': { this.v = 0; const k = clamp(this.t / .5), fz = this.w.map.climb.z; this.x = lerp(this.fx0, this.fx1, k); this.z = lerp(this.fz0, fz - .47, k * k); this.y = this.w.ground(this.x, this.z); this.yaw = turnTo(this.yaw, Math.PI, 9 * dt); if (k >= 1) this.cling(); return; }
      case 'cling': return this.clingStep(dt);
      case 'final': { const p = this.finalTarget(), fz = this.w.map.climb.z; this.repath = (this.repath || 0) - dt; if (!p) { // 모두 넘어갔다: 울타리까지만 쫓아온다
          if (this.z > fz - 4.4 && Math.abs(this.x) < 5) { this.set('lunge', { fx0: this.x, fz0: this.z, fx1: this.clingX(), path: [] }); return; } sp = 9.3; if (this.repath <= 0) { this.go(0, fz - 2); this.repath = 1; } break; }
        const d = dist2(p.x, p.z, this.x, this.z); sp = c.final * (d > 24 ? 1.35 : d > 14 ? 1.12 : d < 5 ? .93 : 1); if (p.climb && d > 6) sp = 7; if (this.repath <= 0) { this.go(p.x, p.z); this.repath = .35; }
        if (d < c.grab && p.state === 'free' && !p.climb) { S.grab(p); return; } break; }
    }
    // 새로 알아챈 것
    if (['patrol', 'suspicious', 'search', 'rush'].includes(this.st) && bestP) {
      if (bestV === 2) { this.notice = (this.notice || 0) + dt * (bd < 3 ? 3 : 1); if (this.notice > c.minNotice) { this.notice = 0; this.set('chase', { tg: bestP.i, lost: 0, memo: [bestP.x, bestP.z], repath: 0 }); S.ev({ t: 'm', a: 'chase', p: bestP.i }); } }
      else if (bestV === 1 && this.st !== 'rush') { this.notice = Math.max(0, (this.notice || 0) - dt); this.lit = (this.lit || 0) + dt; if (this.lit > 1.6 && (this.st !== 'suspicious' || (this.repath -= dt) <= 0)) { this.set('suspicious'); this.go(bestP.x, bestP.z); this.repath = 1.4; } }
    } else { this.lit = Math.max(0, (this.lit || 0) - dt); this.notice = Math.max(0, (this.notice || 0) - dt * .5); }
    if ((this.st === 'chase' || this.st === 'rush') && !S.chase2) for (const p of prey) if (dist2(p.x, p.z, this.x, this.z) < c.grab && !p.climb && p.safe <= 0) { S.grab(p); return; }
    this.advance(sp, dt);
  }
  // 시간이 다 됐을 때: 달아날 길을 막지 않는 자리로 물러났다가 거기서 비명을 지른다
  call() { if (!this.on || ['grab', 'drag'].includes(this.st)) return; const S = this.sim, P = this.prey(), fz = this.w.map.climb.z; let b = null, bs = -1e9; for (const n of Object.values(this.w.map.nodes)) { let sc = -dist2(n[0], n[1], this.x, this.z) * .3; for (const p of P) { const d = dist2(n[0], n[1], p.x, p.z), q = polyDist([[p.x, p.z], [0, -12], [0, fz]], n[0], n[1]).d; sc -= Math.max(0, 20 - d) * 1.6 + Math.max(0, d - 34) * .6 + Math.max(0, 15 - q) * 1.4; } if (sc > bs) { bs = sc; b = n; } } this.set('call', { tg: -1, holdT: 0 }); if (b) this.go(b[0], b[1]); }
  finalTarget() { let b = null, d = 1e9; for (const p of this.sim.P) { if (!p.human || p.role === 'B' || p.taken || p.side !== 'in') continue; const e = dist2(p.x, p.z, this.x, this.z); if (e < d) { d = e; b = p; } } return b; }
  advance(sp, dt) {
    const c = this.sim.D.monster.n2; while (this.path.length && dist2(this.path[0][0], this.path[0][1], this.x, this.z) < .55) this.path.shift();
    if (!this.path.length) { this.v = Math.max(0, this.v - 6 * dt); return; }
    const [tx, tz] = this.path[0], want = yawTo(tx - this.x, tz - this.z), off = Math.abs(wrapPi(want - this.yaw)); this.yaw = turnTo(this.yaw, want, c.turn * (1 + sp * .35) * dt);
    const tv = sp * clamp(1.25 - off * .8, .12, 1); this.v += clamp(tv - this.v, -8 * dt, 3.4 * dt);
    const f = fwd(this.yaw); let nx = this.x + f[0] * this.v * dt, nz = this.z + f[1] * this.v * dt;
    { const a = this.w.navs.m; if (a[this.w.cellOf(nx, nz)]) { const d = dist2(tx, tz, this.x, this.z) || 1; nx = this.x + (tx - this.x) / d * this.v * dt; nz = this.z + (tz - this.z) / d * this.v * dt; this.yaw = turnTo(this.yaw, want, 5 * dt); if (a[this.w.cellOf(nx, nz)]) { const q = this.w.cellPos(this.w.freeCell('m', nx, nz)); const e = dist2(q[0], q[1], this.x, this.z) || 1, m = Math.min(1, Math.max(.6, this.v) * dt / e); nx = this.x + (q[0] - this.x) * m; nz = this.z + (q[1] - this.z) * m; } } }
    // 제자리걸음이면 칸 하나하나를 따라가는 길로 바꾼다
    this.stT = (this.stT || 0) + dt; if (!this.stP) this.stP = [this.x, this.z]; if (this.stT > .8) { if (sp > .5 && dist2(nx, nz, ...this.stP) < .25 && this.path.length) { const e = this.goal || this.path[this.path.length - 1]; this.go(e[0], e[1], true); if (this.path.length) { const q = this.path[0]; nx += (q[0] - nx) * .25; nz += (q[1] - nz) * .25; } } this.stT = 0; this.stP = [nx, nz]; }
    this.x = nx; this.z = nz; this.y = this.w.ground(nx, nz);
    // 방울 줄을 지나면 괴물도 방울을 울린다(위치를 짐작할 단서)
    this.sim.crossRope(this, 'm');
  }
  // 어슬렁거릴 곳. 사람과 너무 멀지도, 바로 앞도 아니게 고른다.
  patrolGoal(away) { const S = this.sim, P = this.prey(), nodes = Object.values(this.w.map.nodes); let best = nodes[0], bs = -1e9; for (const n of nodes) { const d = dist2(n[0], n[1], this.x, this.z); if (d < 9) continue; let near = 60; for (const p of P) near = Math.min(near, dist2(n[0], n[1], p.x, p.z)); const calm = S.night2T < S.D.rules.night2.peacefulStart || away; const want = calm ? 48 : 21; const sc = -Math.abs(near - want) - d * .08 + S.R() * 14; if (sc > bs) { bs = sc; best = n; } } return best; }
  snap() { const r = v => Math.round(v * 100) / 100; return this.on ? { m: this.mode, x: r(this.x), y: r(this.y), z: r(this.z), w: r(this.yaw), v: r(this.v), st: this.st, tg: this.tg, h: this.holdT > 0 ? 1 : 0, ...(this.mode === 1 ? { a0: this.a0.map(r), a1: this.a1.map(r), k: r(this.k) } : {}) } : null; }
}
