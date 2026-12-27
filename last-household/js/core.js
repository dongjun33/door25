// 플레이 기반: 시계, 입력, 플레이어, 상호작용, 자막, 이불 추적자
import { T, G } from './engine.js';
import { clamp, mix, smooth, hash, mod } from './world.js';
const V3 = T.Vector3; export const $ = s => document.querySelector(s);
export const CANCEL = Symbol('cancel'); export const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[Math.random() * a.length | 0];

export class Clock {
  constructor() { this.t = 0; this.l = []; }
  cancel() { const l = this.l; this.l = []; l.forEach(x => x.rej(CANCEL)); }
  wait(s) { return new Promise((res, rej) => this.l.push({ at: this.t + s, res, rej })); }
  until(f, max = 1e9) { return new Promise((res, rej) => this.l.push({ f, at: this.t + max, res, rej })); }
  tick(dt) { this.t += dt; const l = this.l, k = []; this.l = k; for (const x of l) { let ok = false; if (x.f) { const r = x.f(); if (r) { x.res(r); ok = true; } else if (this.t >= x.at) { x.res(null); ok = true; } } else if (this.t >= x.at) { x.res(); ok = true; } if (!ok) k.push(x); } }
  run(f) { return Promise.resolve().then(f).catch(e => { if (e !== CANCEL) console.error(e); }); }
}

export class Input {
  constructor(g, el) {
    this.g = g; this.el = el; this.k = {}; this.mv = [0, 0]; this.run = false; this.use = false; this.useHit = false; this.sens = 1; this.touch = matchMedia('(pointer: coarse)').matches; this.locked = false; this.noLock = false; this.ptr = {};
    addEventListener('keydown', e => { if (e.repeat) { if (/^(Tab|Space|Arrow)/.test(e.code)) e.preventDefault(); return; } this.k[e.code] = 1; if (/^(Tab|Space|Arrow)/.test(e.code) && g.playing) e.preventDefault(); g.key(e.code, e); if ((e.code === 'KeyE' || e.code === 'Space') && g.active) { this.use = true; this.useHit = true; } });
    addEventListener('keyup', e => { this.k[e.code] = 0; if (e.code === 'KeyE' || e.code === 'Space') this.use = false; }); addEventListener('blur', () => { this.k = {}; this.use = false; });
    document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === el; if (this.locked && !on && g.active) g.pause(); this.locked = on; if (on) this.lf = 0; }); const bad = () => { if (++this.lf > 2) this.noLock = true; }; this.lf = 0; document.addEventListener('pointerlockerror', bad);
    el.addEventListener('pointerdown', e => this.down(e)); addEventListener('pointermove', e => this.move(e)); const up = e => this.up(e); addEventListener('pointerup', up); addEventListener('pointercancel', up); el.addEventListener('contextmenu', e => e.preventDefault());
    this.stick = $('#stick'); this.knob = $('#stick i');
  }
  lock() { if (this.touch || this.noLock || document.pointerLockElement === this.el) return; if (!this.el.requestPointerLock) { this.noLock = true; return; } try { this.el.requestPointerLock()?.catch?.(() => { }); } catch { this.noLock = true; } }
  unlock() { this.locked = false; try { document.exitPointerLock(); } catch { } }
  down(e) {
    const g = this.g; if (e.pointerType === 'mouse') { if (!g.playing) return; if (g.modal) { g.closeModal(); return; } if (this.locked) { if (e.button === 0) { this.use = true; this.useHit = true; } } else { if (!this.noLock) this.lock(); else if (g.cur?.hold) this.use = true; this.ptr[e.pointerId] = { look: 1, x: e.clientX, y: e.clientY, d: 0, m: 1 }; } return; }
    if (!g.playing) return; if (g.modal) { g.closeModal(); return; } if (!this.touch) { this.touch = true; document.body.classList.add('touch'); } const left = e.clientX < innerWidth * .42; if (left && !Object.values(this.ptr).some(p => p.st)) { this.ptr[e.pointerId] = { st: 1, x: e.clientX, y: e.clientY }; const s = this.stick; s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on'); } else this.ptr[e.pointerId] = { look: 1, x: e.clientX, y: e.clientY, d: 0, t: performance.now() };
  }
  move(e) {
    const g = this.g; if (this.locked && e.pointerType === 'mouse') { g.look(-e.movementX * .0021 * this.sens, -e.movementY * .0021 * this.sens); return; } const p = this.ptr[e.pointerId]; if (!p) return;
    if (p.st) { let x = (e.clientX - p.x) / 52, y = (e.clientY - p.y) / 52; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.mv = [x, y]; this.run = l > 1.35; this.knob.style.transform = `translate(${x * 34}px,${y * 34}px)`; } else { const dx = e.clientX - p.x, dy = e.clientY - p.y; p.d += Math.abs(dx) + Math.abs(dy); p.x = e.clientX; p.y = e.clientY; const s = (p.m ? .0036 : .0052) * this.sens; g.look(-dx * s, -dy * s); }
  }
  up(e) { const p = this.ptr[e.pointerId]; if (e.pointerType === 'mouse') { this.use = false; if (p && p.d < 5 && (this.noLock || this.lf)) { this.useHit = true; } } if (!p) return; if (p.st) { this.mv = [0, 0]; this.run = false; this.stick.classList.remove('on'); this.knob.style.transform = ''; } else if (p.t && p.d < 9 && performance.now() - p.t < 260) this.useHit = true; delete this.ptr[e.pointerId]; }
  axes() { const k = this.k; let x = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0), y = (k.KeyS || k.ArrowDown ? 1 : 0) - (k.KeyW || k.ArrowUp ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } return [clamp(x + this.mv[0], -1, 1), clamp(y + this.mv[1], -1, 1), !!(k.ShiftLeft || k.ShiftRight || this.run)]; }
}

export class Player {
  constructor(g) { this.g = g; this.p = new V3(); this.y = 0; this.yaw = 0; this.pitch = 0; this.v = new V3(); this.ph = 0; this.sd = 0; this.eye = 1.6; this.freeze = 0; this.lookLock = 0; this.moved = 0; this.r = .22; this.surf = 'con'; this.sh = 0; this.roll = 0; this.fwd = new V3(0, 0, -1); this.tilt = 0; this.speedK = 1; this.pace = 0; }
  put(x, z, yaw, pitch = 0) { this.p.set(x, 0, z); this.yaw = yaw; this.pitch = pitch; this.v.set(0, 0, 0); this.y = this.g.W.cur?.ground(x, z) || 0; this.eye = 1.6; this.roll = 0; }
  update(dt) {
    const g = this.g, I = g.in; let [ax, ay, run] = g.active && !this.freeze && !g.modal ? I.axes() : [0, 0, false]; const sp = (run ? 3.35 : 1.95) * this.speedK, c = Math.cos(this.yaw), s = Math.sin(this.yaw); const tx = (ax * c + ay * s) * sp, tz = (-ax * s + ay * c) * sp, a = 1 - Math.exp(-dt * (ax || ay ? 9 : 13)); this.v.x += (tx - this.v.x) * a; this.v.z += (tz - this.v.z) * a;
    const ox = this.p.x, oz = this.p.z, W = g.W; if (!this.ghost) { const n = Math.max(1, Math.ceil(Math.hypot(this.v.x, this.v.z) * dt / .12)); for (let i = 0; i < n; i++) { const px = this.p.x, pz = this.p.z; this.p.x += this.v.x * dt / n; this.p.z += this.v.z * dt / n; W.collide(this.p, this.r); if (W.cur.ground(this.p.x, this.p.z) - W.cur.ground(px, pz) > .5) { this.p.x = px; this.p.z = pz; } } for (const w of g.walkers) if (w.f.o.visible && !w.f.down && w.solid) { const dx = this.p.x - w.f.p.x, dz = this.p.z - w.f.p.z, d = Math.hypot(dx, dz), R = .5; if (d < R && d > 1e-4) { this.p.x += dx / d * (R - d); this.p.z += dz / d * (R - d); W.collide(this.p, this.r); } } }
    const d = Math.hypot(this.p.x - ox, this.p.z - oz); this.moved += d; this.pace += (d / Math.max(dt, 1e-4) - this.pace) * (1 - Math.exp(-dt * 10)); const gy = W.cur?.ground(this.p.x, this.p.z) || 0; this.y += (gy - this.y) * (1 - Math.exp(-dt * 11));
    this.sd += d; const st = run ? 1.12 : .74; this.ph += d / st * Math.PI; if (this.sd > st) { this.sd = 0; g.step(run); } const am = g.opt.bob ? smooth(.1, 1.8, this.pace) : 0;
    const br = g.opt.bob ? Math.sin(g.clock.t * 1.35) * .0045 : 0; const C = g.eng.cam; C.position.set(this.p.x + Math.cos(this.ph) * .012 * am * c, this.y + this.eye + br - Math.abs(Math.sin(this.ph)) * .032 * am, this.p.z - Math.cos(this.ph) * .012 * am * s); this.sh *= Math.exp(-dt * 3); const q = g.opt.bob ? this.sh : this.sh * .2; C.rotation.set(this.pitch + (Math.sin(g.clock.t * 41) * .012) * q, this.yaw + Math.sin(g.clock.t * 37) * .012 * q, this.roll + Math.cos(this.ph) * .0022 * am + Math.sin(g.clock.t * 53) * .009 * q); C.getWorldDirection(this.fwd);
  }
}

/** 이불 쓴 이웃: 보지 않을 때만 다가온다 */
export class Walker {
  constructor(g, f, o = {}) { Object.assign(this, { g, f, sp: 1.4, catchR: .95, on: false, solid: true, stop: 0, vol: .9, snd: 'drag', face: true }, o); this.t = 0; this.was = true; this.gain = 0; this.cd = 0; g.walkers.push(this); }
  seen() { return this.g.sees(this.f.p); }
  update(dt) {
    const g = this.g, f = this.f, P = g.pl.p; if (!f.o.visible || f.down) return; this.cd -= dt; const dx = P.x - f.p.x, dz = P.z - f.p.z, d = Math.hypot(dx, dz), sn = this.seen(); this.d = d; if (this.path) { this.path(dt, this); return; } if (!this.on) return;
    if (sn) { if (!this.was && this.gain > .7 && d < 6 && this.cd <= 0) { g.snd.play('hit', { vol: clamp((6.5 - d) / 6, .15, .8) }); g.pl.sh = clamp((6 - d) / 5, .1, .8); this.cd = 7; } this.was = true; this.gain = 0; f.u.uSway.value = .35; return; }
    this.was = false; f.u.uSway.value = 1; if (d < this.catchR) { g.fail(3); return; } if (d < this.stop) return; const s = Math.min(this.sp * dt * (d > 9 ? 1.35 : 1), d - this.catchR * .8); const px = f.p.x, pz = f.p.z; f.p.x += dx / d * s; f.p.z += dz / d * s; g.W.collide(f.p, .27); const m = Math.hypot(f.p.x - px, f.p.z - pz); this.gain += m; if (this.face) f.face(P, 1 - Math.exp(-dt * 8)); f.o.rotation.z = Math.sin(g.clock.t * 4.2 + this.f.u.uSeed.value) * .03; f.p.y = g.W.cur.ground(f.p.x, f.p.z);
    this.t -= dt; if (this.t <= 0 && m > .001) { this.t = rnd(.8, 1.05); g.snd.play(this.snd + (Math.random() * 4 | 0), { vol: this.vol, pos: { x: f.p.x, y: .3, z: f.p.z }, rev: .35, ref: 2.2, rate: rnd(.92, 1.06) }); }
  }
}

/* ---- 자막/독백/프롬프트 ---- */
export class UI {
  constructor(g) { this.g = g; this.sub = $('#sub'); this.th = $('#think'); this.pr = $('#prompt'); this.ob = $('#obj'); this.capt = true; this._s = 0; this._t = 0; }
  show(el, on) { el.classList.toggle('on', !!on); }
  /** 자막: 문장 길이에 맞춰 나눠 띄운다 */
  subtitle(txt, dur, who) { const id = ++this._s; if (!this.capt) return; const ps = txt.match(/[^.?!]+[.?!]+/g)?.map(s => s.trim()) || [txt]; const seg = []; for (const p of ps) { const l = seg[seg.length - 1]; if (l && (l + p).length < 30) seg[seg.length - 1] = l + ' ' + p; else seg.push(p); } const L = seg.reduce((a, s) => a + s.length + 3, 0), D = Math.max(1.6, dur); let t = 0; seg.forEach((s, i) => { const at = t; t += (s.length + 3) / L * D; this.g.after(at, () => { if (id !== this._s) return; this.sub.innerHTML = (who ? `<b>${who}</b>` : '') + `<span>${s}</span>`; this.show(this.sub, 1); }); }); this.g.after(t + .9, () => { if (id === this._s) this.show(this.sub, 0); }); }
  think(txt, dur) { const id = ++this._t; this.th.textContent = txt; this.show(this.th, 1); this.g.after(dur || Math.max(2.6, txt.length * .13 + 1.2), () => { if (id === this._t) this.show(this.th, 0); }); }
  objective(t) { this.obt = t; $('#phobj').textContent = t || ''; if (!t) { this.show(this.ob, 0); return; } this.ob.textContent = t; this.show(this.ob, 1); const id = this._o = (this._o || 0) + 1; this.g.after(7, () => { if (id === this._o) this.show(this.ob, 0); }); }
  prompt(it, hold) { if (!it) { this.show(this.pr, 0); this._l = null; return; } const l = typeof it.label === 'function' ? it.label() : it.label; if (l !== this._l) { this._l = l; $('#prompt span').textContent = l; } this.pr.classList.toggle('hold', !!it.hold); this.pr.style.setProperty('--h', hold || 0); this.show(this.pr, 1); }
  clear() { this._s++; this._t++; [this.sub, this.th, this.pr].forEach(e => this.show(e, 0)); }
}
