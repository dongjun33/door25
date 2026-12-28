// 손님: 앞을 보지 못하고 소리를 듣는 존재. 길찾기, 청각 AI, 절차적 동작
import { THREE, W, clamp, lerp } from './engine.js';
const P = { // 관절 각도 (x: 앞으로 숙임)
  stand: { hips: [.10, 0, 0], spine: [.20, 0, .03], chest: [.34, 0, -.04], neck: [.42, 0, .10], head: [-.50, .0, .28], uaL: [-.62, 0, .10], uaR: [-.55, 0, -.08], faL: [-.30, 0, 0], faR: [-.42, 0, 0], haL: [.10, 0, .1], haR: [.15, 0, -.1], f1L: [.25, 0, 0], f1R: [.2, 0, 0], f2L: [.3, 0, 0], f2R: [.35, 0, 0], thL: [-.62, 0, .05], thR: [-.54, 0, -.05], shL: [.95, 0, 0], shR: [.88, 0, 0], ftL: [-.44, 0, 0], ftR: [-.45, 0, 0] },
  listen: { hips: [.16, 0, 0], spine: [.30, .12, .10], chest: [.42, .15, .12], neck: [.35, .25, .30], head: [-.35, .45, .55], uaL: [-.95, 0, .35], uaR: [-.60, 0, -.22], faL: [-1.25, 0, 0], faR: [-.5, 0, 0], haL: [-.4, 0, 0], f1L: [-.1, 0, 0], f2L: [.1, 0, 0], thL: [-.80, 0, .08], thR: [-.60, 0, -.08], shL: [1.2, 0, 0], shR: [.98, 0, 0], ftL: [-.5, 0, 0], ftR: [-.48, 0, 0] },
  reach: { hips: [.18, 0, 0], spine: [.30, 0, 0], chest: [.40, 0, 0], neck: [.30, 0, -.05], head: [-.95, 0, -.22], uaL: [-1.45, 0, .12], uaR: [-1.55, 0, -.10], faL: [-.75, 0, -.30], faR: [-.70, 0, .30], haL: [-.25, 0, 0], haR: [-.25, 0, 0], f1L: [.45, 0, 0], f1R: [.45, 0, 0], f2L: [.7, 0, 0], f2R: [.7, 0, 0], thL: [-.62, 0, .05], thR: [-.54, 0, -.05], shL: [.95, 0, 0], shR: [.88, 0, 0], ftL: [-.40, 0, 0], ftR: [-.40, 0, 0] },
  attack: { hips: [.10, 0, 0], spine: [.15, 0, 0], chest: [.25, 0, 0], neck: [.30, 0, 0], head: [-.86, 0, .22], uaL: [-1.55, 0, .30], uaR: [-1.6, 0, -.28], faL: [-.85, 0, -.55], faR: [-.8, 0, .55], haL: [-.5, 0, 0], haR: [-.5, 0, 0], f1L: [.35, 0, 0], f1R: [.35, 0, 0], f2L: [.6, 0, 0], f2R: [.6, 0, 0] },
  peer: { hips: [0, 0, 0], spine: [.02, 0, 0], chest: [.06, 0, 0], neck: [.62, 0, .10], head: [.10, 0, .40], uaL: [-.1, 0, .1], uaR: [-.1, 0, -.1], faL: [-.1, 0, 0], faR: [-.1, 0, 0] },
  kneel: { hips: [.10, 0, 0], spine: [.22, 0, 0], chest: [.26, 0, 0], neck: [.42, 0, 0], head: [.22, 0, .05], uaL: [-.62, 0, .05], uaR: [-.62, 0, -.05], faL: [-.75, 0, -.35], faR: [-.75, 0, .35], haL: [.3, 0, 0], haR: [.3, 0, 0], f1L: [.3, 0, 0], f1R: [.3, 0, 0], thL: [-1.62, 0, .10], thR: [-1.62, 0, -.10], shL: [2.62, 0, 0], shR: [2.62, 0, 0], ftL: [.9, 0, 0], ftR: [.9, 0, 0] } };
export class Guest {
  constructor(g) { this.g = g; this.e = g.e; this.o = g.e.ghost; this.B = g.e.bones; this.x = 2.6; this.y = 12; this.h = 0; this.state = 'off'; this.pose = 'stand'; this.cur = {}; for (const n in this.B) this.cur[n] = [0, 0, 0]; this.ph = 0; this.tick = 0; this.speed = 0; this.path = []; this.wait = 0; this.sus = 0; this.inh = 0; this.assist = 0; this.scale = 1; }
  show(x, y, h, pose = 'stand', snap = true) { this.x = x; this.y = y; this.h = h; this.pose = pose; this.o.visible = true; if (snap) this.animate(0, true); this.sync(); }
  hide() { this.o.visible = false; this.state = 'off'; this.g.s.end('breath', .5); this.g.s.end('chase', .8); }
  sync() { const w = W(this.x, this.y, this.floor ?? 0); this.o.position.copy(w); this.o.rotation.y = this.h; this.o.scale.setScalar(this.scale); }
  face(x, y, k = 1) { const a = Math.atan2(x - this.x, -(y - this.y)); let d = ((a - this.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI; this.h += d * k; }
  // ---- 동작: 초당 12번만 끊어서 갱신해 스톱모션처럼 움직인다
  animate(dt, snap = false) {
    this.tick -= dt; const T = this.g.time; this.inh = lerp(this.inh, .5 + .5 * Math.sin(T * 1.55) + (this.pose === 'reach' ? .6 : 0), .2); for (const m of this.e.ghostMats) m.userData.own.uInh.value = clamp(this.inh, 0, 1.25);
    if (this.tick > 0 && !snap) return; this.tick = this.state === 'chase' ? .045 : .078; const p = P[this.pose], mv = this.speed > .05 ? Math.min(1, .35 + this.speed * .4) : 0, s = Math.sin(this.ph), c = Math.cos(this.ph), tw = Math.random() < .035 ? (Math.random() - .5) * 1.1 : 0, k = snap ? 1 : this.state === 'chase' ? .7 : .42;
    for (const n in this.B) {
      const t = [...(p[n] || [0, 0, 0])]; if (mv && this.pose !== 'kneel') { if (n === 'thL') t[0] += -s * .48 * mv; if (n === 'thR') t[0] += s * .48 * mv; if (n === 'shL') t[0] += Math.max(0, c) * .55 * mv; if (n === 'shR') t[0] += Math.max(0, -c) * .55 * mv; if (n === 'uaL') t[0] += s * .22 * mv; if (n === 'uaR') t[0] -= s * .22 * mv; if (n === 'spine') { t[1] += s * .10; t[2] += c * .07; } if (n === 'hips') t[2] += c * .05; }
      if (n === 'head') { t[2] += tw + Math.sin(T * .7) * .05; t[1] += tw * .6 + Math.sin(T * .43) * .10; } if (n === 'chest') t[0] += Math.sin(T * 1.55) * .025; if (n[0] === 'f' && (n[1] === '1' || n[1] === '2')) t[0] += Math.sin(T * 1.3 + n.charCodeAt(2) + n.charCodeAt(1) * 2) * .14;
      const q = this.cur[n]; for (let i = 0; i < 3; i++) q[i] = lerp(q[i], t[i], k); this.B[n].rotation.set(q[0], q[1], q[2]);
    }
    const H = this.B.hips; H.position.copy(H.userData.rest); this.o.updateMatrixWorld(true); const v = this._v ||= new THREE.Vector3(), low = n => (this.B[n].getWorldPosition(v).y - this.o.position.y) / this.scale; H.position.y += (this.pose === 'kneel' ? .075 - Math.min(low('ftL'), low('ftR'), low('shL') - .02) : .085 - Math.min(low('ftL'), low('ftR')));
  }
  headPos(v = new THREE.Vector3()) { this.o.updateMatrixWorld(true); return v.set(0, .14, .02).applyMatrix4(this.B.head.matrixWorld); }
  // ---- 청각
  hear(x, y, level) {
    if (this.state === 'off' || this.state === 'script') return; const d = Math.hypot(x - this.x, y - this.y), same = this.g.roomAt(x, y) === this.g.roomAt(this.x, this.y); if (d > level * (same ? .82 : .62) * (this.calm > 0 && this.state !== 'chase' ? .55 : 1) * (1 - this.assist * .12)) return; // 막 놓친 뒤에는 한동안 귀가 어둡다
    if (d < 1.5 && level > 2.2 && !(this.calm > 0) || this.state === 'chase') { if (this.state !== 'chase') this.startChase(); this.lost = 0; this.goto(x, y); return; }
    this.state = 'investigate'; this.pose = 'stand'; this.goto(x, y); this.wait = 0; if (Math.random() < .4) this.g.s.play('moan1', { pos: this.o.position, vol: .55 });
  }
  startChase() { this.stall = 1.6 + this.assist * .2; this.state = 'chase'; this.pose = 'reach'; this.lost = 0; this.g.s.play('sting2', { vol: .8 }); this.g.s.play('scream', { pos: this.o.position, vol: .8, rate: .8 }); this.g.s.loop('chase', 'chase', { vol: .62 }); this.g.hint('숨지 말고 멀어져라. 방문을 지나 조용한 곳에 멈춰 숨을 참는다.', 5); }
  goto(x, y) { this.path = this.g.findPath(this.x, this.y, x, y); this.tx = x; this.ty = y; }
  // 놓치고 돌아선다: 플레이어를 스치지 않는 길 가운데 먼 곳을 고른다
  leave() {
    const g = this.g, p = g.p, near = P => { let m = 9, a = [this.x, this.y]; for (const b of P) { for (let k = 1; k <= 8; k++) m = Math.min(m, Math.hypot(lerp(a[0], b[0], k / 8) - p.x, lerp(a[1], b[1], k / 8) - p.y)); a = b; } return m; }, d0 = Math.min(.8, Math.hypot(p.x - this.x, p.y - this.y) - .12);
    const C = g.waypoints.map(q => ({ q, P: g.findPath(this.x, this.y, q[0], q[1]), d: Math.hypot(q[0] - p.x, q[1] - p.y) })).filter(c => c.P.length && c.d > 2).sort((a, b) => b.d - a.d), ok = C.filter(c => near(c.P) > d0), c = (ok.length ? ok : C)[Math.random() * Math.min(2, (ok.length ? ok : C).length) | 0];
    this.state = 'patrol'; this.rest = 22; this.wait = 0; this.sus = this.grab = this.block = 0; this.pass = 6; this.calm = 16; this.g.s.end('chase', 2); if (c) this.goto(c.q[0], c.q[1]);
  }
  start(x, y) { if (x === undefined) { const g = this.g, q = [...g.waypoints].sort((a, b) => Math.hypot(b[0] - g.p.x, b[1] - g.p.y) - Math.hypot(a[0] - g.p.x, a[1] - g.p.y))[Math.random() * 3 | 0]; [x, y] = q; } this.rest = 6; this.grab = this.calm = this.pass = this.block = 0; this.show(x, y, 0); this.state = 'patrol'; this.path = []; this.wait = 1; this.g.s.loop('breath', 'breath', { pos: this.o.position, vol: 1.0, ref: 1.1, roll: 1.9 }); }
  update(dt) {
    if (!this.o.visible) return; const g = this.g, pl = g.p; const d = Math.hypot(pl.x - this.x, pl.y - this.y); this.dist = d;
    if (this.state !== 'script' && this.state !== 'off') {
      let sp = 0; const quiet = pl.hold && !pl.moving; this.q = quiet ? (this.q || 0) + dt : 0; this.pass = Math.max(0, (this.pass || 0) - dt); this.calm = Math.max(0, (this.calm || 0) - dt);
      if (quiet && this.state !== 'chase' && d < 1.05 && !this.pass) { this.block = (this.block || 0) + dt; if (this.block > 1.3) this.leave(); } else this.block = 0; // 코앞에서 못 찾으면 돌아간다
      if (this.state === 'patrol') { this.rest = Math.max(0, (this.rest || 0) - dt); if (this.wait > 0) { this.wait -= dt * (d < 2.4 ? 2 : 1); if (d < 2.4) this.rest = 22; this.pose = 'listen'; } else if (!this.path.length) { const R = g.waypoints.filter(q => Math.hypot(q[0] - this.x, q[1] - this.y) > 1.5); const near = R.map(q => [q, Math.hypot(q[0] - pl.x, q[1] - pl.y) + Math.random() * 9]).sort((a, b) => a[1] - b[1]); const q = near[Math.min(near.length - 1, this.rest > 0 ? near.length - 1 - (Math.random() * 3 | 0) : this.assist > 1 ? 5 : 2 + (Math.random() * 4 | 0))][0]; this.goto(q[0], q[1]); if (!this.path.length) this.wait = 1; else this.arr = 1; } else { this.pose = 'stand'; sp = .5; } }
      if (this.state === 'investigate') { if (this.path.length) { sp = .75; this.pose = 'stand'; } else { this.pose = 'listen'; this.wait += dt; if (this.wait > 2.4) this.leave(); } }
      if (this.state === 'chase') { sp = 1.72 - this.assist * .13; this.lost += dt; if (this.q > .5 && d > .6) { this.path = []; this.lost += dt * 1.2; } // 멈춰서 숨을 참으면 방향을 잃는다
        if (d < 1.9 && !quiet && this.lost > .25) { this.goto(pl.x, pl.y); this.lost = Math.min(this.lost, .3); } if (!this.path.length && this.lost > 1.2) this.pose = 'listen'; else this.pose = 'reach'; if (this.lost > 3.6) { this.calm = 10; this.state = 'investigate'; this.wait = 0; this.pose = 'listen'; g.s.end('chase', 2.5); } }
      // 가까이에서는 숨소리를 듣는다
      if (d < 1.9 && !quiet && this.state !== 'chase' && g.roomAt(pl.x, pl.y) && g.los(this.x, this.y, pl.x, pl.y)) { this.sus += dt * (pl.moving ? (pl.v > 1.2 ? 1.4 : .5) : .25) * (this.calm > 0 ? .4 : 1) * (1 - this.assist * .15); if (this.sus > 2.4) { this.sus = 0; this.startChase(); this.goto(pl.x, pl.y); } } else this.sus = Math.max(0, this.sus - dt * .6);
      // 붙잡기 직전, 코앞에서 귀를 기울인다. 이때 멈춰 숨을 참으면 살고, 옆으로 빠져나가도 된다
      if (this.state === 'chase' && !(this.stall > 0) && d < .95) { sp = 0; this.face(pl.x, pl.y, clamp(dt * 6)); if (!this.grab) { g.s.play('moan1', { pos: this.o.position, vol: .9 }); g.hint('지금 멈춰서 숨을 참아라.', 3); } this.grab = (this.grab || 0) + dt; if (this.q > .35) this.leave(); } else this.grab = Math.max(0, (this.grab || 0) - dt * .4);
      this.move(sp, dt); if (this.state === 'chase' ? this.grab > 1.9 + this.assist * .2 && this.q <= 0 : d < .5 && !quiet && this.sus > 1.2) return g.caught(); if (d < .62 && d > .01 && !(this.pass > 0 && quiet)) { const k = (.62 - d) / d * .5, nx = this.x + (this.x - pl.x) * k, ny = this.y + (this.y - pl.y) * k; if (g.free(nx, ny, .12, true)) { this.x = nx; this.y = ny; } }
    }
    this.sync(); this.animate(dt); const b = g.s.live.breath; if (b) b.move(this.o.position);
  }
  move(sp, dt) {
    this.speed = lerp(this.speed, this.path.length ? sp : 0, clamp(dt * 5)); if (!this.path.length || this.speed < .02) return; const [tx, ty] = this.path[0], dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy);
    if (d < .14) { this.path.shift(); if (!this.path.length && this.state === 'patrol') this.wait = 1.5 + Math.random() * 2.5; return; } for (const n of ['door_hal', 'door_bath', 'door_sto', 'slides']) { const D = this.g.doors[n]; if (!D.open && Math.hypot(D.c[0] - this.x, D.c[1] - this.y) < .95) { this.g.setDoor(n, true, .9); this.stall = .7; } } if (this.stall > 0) { this.stall -= dt; this.speed = 0; return; }
    const v = Math.min(this.speed * dt, d); this.x += dx / d * v; this.y += dy / d * v; this.face(tx, ty, clamp(dt * 5)); const ph = this.ph; this.ph += v * 3.7; if (Math.floor(ph / Math.PI) !== Math.floor(this.ph / Math.PI)) { this.g.s.play('bare' + (Math.random() * 3 | 0), { pos: this.o.position, vol: this.state === 'chase' ? 1 : .75, rate: .8 + Math.random() * .15, ref: 1.5 }); if (Math.random() < .13) this.g.s.play('creak' + (Math.random() * 4 | 0), { pos: this.o.position, vol: .6, rate: .7 }); }
  }
}
