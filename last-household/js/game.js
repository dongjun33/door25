// 마지막 세대 — 진행과 대본
import { T, Engine, G } from './engine.js';
import { World, Loader, Zone, clamp, mix, smooth, hash, mod, box, signGeo, rectGeo } from './world.js';
import { Audio } from './audio.js';
import { $, CANCEL, Clock, Input, Player, Walker, UI, rnd, pick } from './core.js';
const V3 = T.Vector3, PI = Math.PI;
export const CH = ['lobby', 'cor1', 'aca', 'bath', 'cor2', 'home'];
export const CHN = { lobby: '1층 현관', cor1: '12층 복도', aca: '4층', bath: '지하 1층', cor2: '다시, 12층', home: '1204호' };
const RULE = { 2: '복도등이 꺼지면, 다시 켜질 때까지\n그 자리에 서 계십시오.', 3: '이불을 쓴 이웃은 미이주 세대입니다.\n보고 있는 동안에는 오지 않습니다.' };
const LOOK = { lobby: { e: 1.15, d: 2.6, g: [1.0, 1.02, .97], l: [.004, .009, .010], s: .92, fog: [0x0a0c0c, .012], room: 'lobby', surf: 'con' }, cor: { e: 1.1, d: 5.2, g: [.98, 1.03, .97], l: [.003, .008, .011], s: .9, fog: [0x07080a, .022], room: 'cor', surf: 'con' }, aca: { e: 1.0, d: 8, k: .02, g: [1.03, 1.01, .93], l: [.007, .008, .004], s: .9, fog: [0x0c0c0a, .016], room: 'aca', surf: 'con' }, bath: { e: 1.0, d: 9, k: .034, g: [.96, 1.03, 1.0], l: [.003, .010, .011], s: .88, fog: [0x141a19, .034], room: 'bath', surf: 'wet' }, home: { e: 1.1, d: 5, g: [1.07, 1.0, .88], l: [.010, .006, .003], s: .97, fog: [0x0a0806, .006], room: 'home', surf: 'soft' } };

function W_reset(g) { g.eng.mirror = null; g._vs = 0; $('#rule').classList.remove('on'); $('#card').classList.remove('on'); $('#hint').classList.remove('on'); $('#mini').classList.remove('on'); g.closeModal(); }
export class Game {
  constructor(eng, L) {
    this.eng = eng; this.L = L; this.W = new World(eng, L); this.clock = new Clock(); this.snd = new Audio(L.snd); this.items = []; this.walkers = []; this.playing = false; this.paused = false; this.modal = null; this.opt = { bob: !matchMedia('(prefers-reduced-motion: reduce)').matches };
    this.ui = new UI(this); this.in = new Input(this, eng.r.domElement); this.pl = new Player(this); this.torch = 0; this.torchT = 0; this.torchOk = true; this.still = null; this.rules = false; this.stamps = [0, 0, 0]; this.fear = 0; this.hb = 0; this.zoom = 0; this.fov = 70; this.save = { ch: null, best: 0, ends: [] }; try { Object.assign(this.save, JSON.parse(localStorage.getItem('last-household') || '{}')); } catch { }
  }
  get active() { return this.playing && !this.paused; }
  store() { try { localStorage.setItem('last-household', JSON.stringify(this.save)); } catch { } this.onsave?.(); }
  /* ---------- 도구 ---------- */
  after(t, f) { this.clock.wait(t).then(f).catch(e => { if (e !== CANCEL) console.error(e); }); }
  wait(t) { return this.clock.wait(t); } until(f, m) { return this.clock.until(f, m); }
  look(dx, dy) { if (!this.active || this.pl.lookLock || this.modal) return; dx *= 1 - this.zoom * .5; dy *= 1 - this.zoom * .5; this.pl.yaw += dx; this.pl.pitch = clamp(this.pl.pitch + dy, -1.45, 1.45); }
  add(o) { o.off = () => { const i = this.items.indexOf(o); if (i >= 0) this.items.splice(i, 1); }; this.items.push(o); return o; }
  use(o) { return new Promise((res, rej) => { const it = this.add({ ...o, on: () => { it.off(); o.on?.(); res(true); } }); it.rej = rej; }); }
  P(v) { return typeof v === 'function' ? v() : v; }
  sees(p, h = 1.05) { const c = this.eng.cam, e = c.position, dx = p.x - e.x, dy = (p.y || 0) + h - e.y, dz = p.z - e.z, d = Math.hypot(dx, dz) + 1e-4; const f = this.pl.fwd, fl = Math.hypot(f.x, f.z) + 1e-4; const a = Math.acos(clamp((dx * f.x + dz * f.z) / d / fl, -1, 1)), hh = Math.atan(Math.tan(c.fov * PI / 360) * c.aspect); if (a > hh + Math.atan(.32 / d) || Math.abs(this.pl.pitch) > 1.15) return false; return !this.W.blocked(e, p); }
  aim(p) { const e = this.eng.cam.position, dx = p.x - e.x, dy = p.y - e.y, dz = p.z - e.z, d = Math.hypot(dx, dy, dz) + 1e-5, f = this.pl.fwd; return [d, Math.acos(clamp((dx * f.x + dy * f.y + dz * f.z) / d, -1, 1))]; }
  s(n, o) { return this.snd.play(n, o); }
  at(p, y = 1) { return { x: p.x, y: p.y || y, z: p.z }; }
  /** 관리사무소 방송 */
  async pa(n, o = {}) { const [d, t] = this.W.meta.voice[n]; this.duck = 1; if (o.chime !== false) { this.s('chime', { vol: .42, rev: .5 }); await this.wait(o.quick ? 2.6 : 3.6); } this.s(n, { vol: o.vol || .95, rev: .25 }); this.ui.subtitle(t, d - (n === 'pa_check' || /pa_12/.test(n) ? 3 : 2.2), '관리사무소'); await this.wait(o.cut || d - 1.2); this.duck = 0; }
  async voice(n, o = {}) { const [d, t] = this.W.meta.voice[n]; this.s(n, { vol: 1, rev: .3, ...o }); if (o.sub !== 0) this.ui.subtitle(t, d, o.who); await this.wait(d); }
  think(t, d) { this.ui.think(t, d); }
  obj(t) { this.ui.objective(t); }
  zoneOf() { return this.W.cur?.name; }
  key(c) { if (!this.playing) return; if (this.paused) { if (c === 'KeyP') this.resume(); return; } if (this.modal) { if (/Tab|KeyQ|KeyE|Space|Enter|Escape/.test(c)) { this.closeModal(); this.in.use = this.in.useHit = false; } return; } if (c === 'KeyF') this.toggleTorch(); if (c === 'Tab' || c === 'KeyQ') this.phone(); if (c === 'KeyP' || c === 'Escape') this.pause(); }
  toggleTorch() { if (!this.torchOk) { this.s('click', { vol: .3 }); this.think('손전등이 켜지지 않는다.'); return; } this.torchT = this.torchT ? 0 : 1; this.s('click', { vol: .35, rate: 1.4 }); }
  pause() { if (!this.active) return; this.paused = true; this.in.unlock(); this.snd.c?.suspend(); this.onpause?.(true); }
  resume() { if (!this.paused) return; this.paused = false; this.snd.c?.resume(); this.onpause?.(false); this.in.lock(); }
  /* 종이·휴대폰 */
  crop(n) { const r = this.W.meta.signs[n], im = this.eng.tex[r[5]].image, W = im.width, w = (r[2] - r[0]) * W, h = (r[3] - r[1]) * W, c = document.createElement('canvas'), k = Math.max(1, 900 / h); c.width = Math.round(w * k); c.height = Math.round(h * k); const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.translate(0, c.height); x.scale(1, -1); x.drawImage(im, r[0] * W, r[1] * W, w, h, 0, 0, c.width, c.height); c.style.aspectRatio = w / h; return c; }
  paper(n, o = {}) { const el = $('#paper'), b = $('#paper div'); b.innerHTML = ''; if (o.html) { const d = document.createElement('article'); d.className = o.cls || 'hand'; d.innerHTML = o.html; b.append(d); } else { const c = this.crop(n); b.append(c); o.draw?.(c); } this.s('paper', { vol: .6 }); this.modal = 'paper'; el.classList.add('on'); return new Promise(r => { this._mc = r; }); }
  phone() { if (this.modal) return; $('#phrules').replaceChildren(this.rules ? this.crop('notice_rules') : ''); $('#phtime').textContent = this.time || '02:47'; $('#phone').classList.toggle('norule', !this.rules); this.modal = 'phone'; $('#phone').classList.add('on'); this.s('click', { vol: .2, rate: 1.7 }); }
  closeModal() { if (!this.modal) return; $('#paper').classList.remove('on'); $('#phone').classList.remove('on'); this.modal = null; if (this.modalAt === undefined) this.s('paper', { vol: .3, rate: 1.2 }); this.in.useHit = false; const r = this._mc; this._mc = null; r?.(); }
  step(run) { const z = this.zoneOf(), i = Math.random() * 4 | 0, p = this.pl.p; let s = LOOK[z]?.surf || 'con'; if (this.W.car.has(p)) s = 'soft'; else if (z === 'aca' && p.z > .3) s = 'soft'; else if (z === 'bath' && p.x < 8.1) s = 'soft'; if (z === 'home' && p.z > -1.1 && p.x < 1.7) s = 'con'; this.s('st_' + s + i, { vol: (run ? .5 : .3) * (s === 'soft' ? .8 : 1), rev: .3, rate: rnd(.93, 1.07) }); }

  /* ---------- 존 분위기 ---------- */
  setLook(n) { const L = this.lk = LOOK[n], P = this.eng.post, z = this.W.z[n]; this.moon(z, 0); P.expT = L.e; P.grade.set(...L.g); P.lift.set(...L.l); P.sat = L.s; this.snd.room(L.room); for (const U of [z.U, this.W.car.z.U]) { U.uFogC.value.set(L.fog[0]).convertSRGBToLinear(); U.uFogD.value = L.fog[1]; } this.beds(n); }
  beds(n, k = 1) { const B = { lobby: [['bed_night', .3], ['dr_cor', .22], ['hum', .13]], cor: [['bed_night', .5], ['dr_cor', .34], ['hum', .09]], aca: [['bed_room', .45], ['dr_aca', .36], ['hum', .14]], bath: [['bed_bath', .55], ['dr_bath', .4], ['hum', .06]], home: [['bed_room', .5], ['dr_home', .42], null] }[n]; ['bed', 'dr', 'hum'].forEach((s, i) => this.snd.bed(s, B?.[i]?.[0] || null, (B?.[i]?.[1] || 0) * k, 2.5)); }
  enter(n) {
    const W = this.W, z = W.show(n); this.walkers = []; z.clearFigs(); W.extra = null; this.eng.mirror = null; G.uPt.value[1].w = 0; this.still = null; W.car.root.visible = n !== 'home'; if (n === 'cor') { z.reset(); z.dawn(false); W.out.u.uDawn.value = 0; W.out.u.uOn.value = 1; W.out.u.uOnly.value = 0; z.setGain(1, 1); z.U.uDynI.value = 1; z.U.uDynA.value.set(.02, .025, .035); } else { this.power(1, z); z.setGain(1, 1); }
    this.setLook(n); if (!z.rt) { const E = { cor: [9, 1.4, -.85], lobby: [3.5, 1.3, -2.8, [0, 0, -5.6, 7, 2.65, 0]], aca: [13, 1.4, -1.2], bath: [15.5, 1.6, -5.2, [8.2, 0, -11, 22, 3.5, 1.5]], home: [3.4, 1.3, -3.4, [0, 0, -6.8, 7.2, 2.32, 0]] }[n]; const v = W.car.root.visible; W.car.root.visible = false; z.env(E[0], E[1], E[2], E[3]); W.car.root.visible = v; } if (n !== 'home') W.hall(n); this.prep(n, z); return z;
  }
  power(v, z = this.W.cur, only) { if (z.name === 'cor') { z.lit = () => v; return; } for (const l of z.lamps) if (only === undefined || only === l.g) z.grp[l.g] = v; }
  /** 암전 때 윤곽만 남기는 푸른 잔광 */
  moon(z, k) { if (!z.lm?.amb || (!k && z.ambK !== 'moon')) return; if (k) { z.j.lm.moon = z.j.lm.main * k; z.ambK = 'moon'; z.U.uLmB.value = z.lm.main; z.U.uTB.value.set(.5, .78, 1); z.setGain(z.gA, 1); } else { z.ambK = 'amb'; z.U.uLmB.value = z.lm.amb; z.U.uTB.value.set(1, 1, 1); z.setGain(z.gA, 1); } }
  dark(on) { this.eng.post.expT = on ? this.lk.d : this.lk.e; const z = this.W.cur; this.moon(z, on ? this.lk.k : 0); const a = on ? .05 : .02; if (z.name !== 'home') z.U.uDynA.value.set(a * .9, a, a * 1.2); }
  async flick(f, a = [1, .1, .8, .2, 1]) { for (const v of a) { f(v); if (v < .5) this.s('flick', { vol: .25, rate: rnd(.9, 1.1) }); await this.wait(rnd(.04, .13)); } }

  /* ---------- 승강기 ---------- */
  car0(hall, o = 0) { const c = this.W.car; if (c.H && c.H !== hall) { c.H.set(0); } c.place(hall); c.o = c.oT = o; hall.set(o); c.root.visible = true; if (!c.z.rt || c._cy !== hall.yaw) { c._cy = hall.yaw; c.update(0, this.eng.cam.position); const v = this.W.cur.root.visible; c.capture(); this.W.cur.root.visible = v; } }
  doors(open) { const c = this.W.car; if (c.oT === +open) return; c.oT = +open; const p = c.root.position; this.s('ev_door', { vol: .7, pos: { x: p.x, y: 1.2, z: p.z }, rev: .3, ref: 2.5 }); }
  btnAim(dest) { const c = this.W.car, e = c.local(this.eng.cam.position), f = this.pl.fwd.clone().transformDirection(c.I), pz = c.z.marks.panel[2], t = (pz - e.z) / (f.z || -1e-4); if (t < 0 || t > 3) return null; const x = e.x + f.x * t, y = e.y + f.y * t; let b = null, bd = .16; for (const k in this.W.meta.buttons) { const q = c.btnPos(k); let d = Math.hypot(q.x - x, q.y - y); if (k === dest) d *= .45; if (d < bd) { bd = d; b = k; } } return b; }
  /** 단추를 누르고 문이 닫힐 때까지 */
  async board(dest, o = {}) {
    const c = this.W.car, nm = b => b === 'B1' ? '지하 1층' : b + '층'; let go = false; const w = new V3(); const it = this.add({ r: 1.5, ang: .6, ok: () => !go && c.has(this.pl.p) && !!(this._b = this.btnAim(dest)), p: () => w.copy(c.btnPos(this._b || dest)).applyMatrix4(c.M), label: () => nm(this._b), on: () => { this.s('click', { vol: .5 }); if (this._b === dest) go = true; else { this.think(o.no || pick(['불이 들어오지 않는다.', '눌리지 않는다.'])); } } });
    for (; ;) { await this.until(() => go); c.light(dest); await this.wait(.7); if (!o.mute) this.voice('ev_close', { sub: 0, vol: .7 }); await this.wait(.5); this.doors(0); const r = await this.until(() => c.o <= .001 || (!c.has(this.pl.p) && 'out')); if (r === 'out') { this.doors(1); go = false; c.light(null); await this.wait(1.2); continue; } if (!c.has(this.pl.p)) { this.doors(1); go = false; continue; } break; } it.off(); this.obj(null);
  }
  async leds(up, seq, per) { for (const f of seq) { this.W.setLed((up ? '^' : 'v') + f); await this.wait(per); } }
  /** 다른 층에 도착 */
  async arrive(zn, hk, o) {
    const W = this.W, c = W.car, pl = this.pl; const swap = () => { const z = this.enter(zn), h = W.hall(zn, hk); let l = new V3(0, 0, .95), dy = 0; if (!this.cold) { l = c.local(pl.p); dy = pl.yaw - c.H.yaw; } this.car0(h); o.setup?.(z, h); const p = new V3(l.x, 0, l.z).applyMatrix4(c.M); if (this.cold) pl.put(p.x, p.z, h.yaw); else { pl.p.set(p.x, 0, p.z); pl.yaw = h.yaw + dy; pl.y = 0; const v = pl.v; v.set(0, 0, 0); } W.update(0, this.eng.cam.position); return z; };
    let z; if (this.cold) { z = swap(); this.cold = false; W.setLed(o.floor); this.eng.post.exp = this.lk.e; this.fadeTo(0, 1.4); await this.wait(1.2); } else { const up = o.up; if (!o.mute) this.voice(up ? 'ev_up' : 'ev_down', { sub: 0, vol: .7 }); await this.wait(1); const m = this.s('ev_motor', { loop: 1, vol: .0, fade: .1 }); m.vol(.5, 1.5); pl.sh = .25; const load = W.preload(zn); if (o.mid) { await this.leds(up, o.seq.slice(0, o.seq.length >> 1), .55); await o.mid(m, async () => { await load; z = swap(); }); await this.leds(up, o.seq.slice(o.seq.length >> 1), .5); } else { await this.leds(up, o.seq, o.per || .62); await load; z = swap(); } W.setLed(o.floor); m.stop(.8); this.s('ev_stop', { vol: .55 }); pl.sh = .35; await this.wait(1.1); }
    c.light(null); this.s('ev_ding', { vol: .5, rev: .3 }); await this.wait(.6); if (o.voice) this.voice(o.voice, { sub: 1, who: '승강기', vol: .75 }); await this.wait(.9); this.doors(1); return z;
  }
  fadeTo(v, t = 1, col) { const P = this.eng.post; if (col !== undefined) P.fadeC.set(col); this._f = { a: P.fade, b: v, t: 0, d: t }; return this.wait(t); }

  /* ---------- 소등: 움직이면 안 된다 ---------- */
  watch(on, o = {}) { if (!on) { this.still = null; return; } this.still = { x: this.pl.p.x, z: this.pl.p.z, n: o.n || 0, tol: .33, t: this.clock.t + (o.grace ?? 1), cd: 0 }; }
  checkStill() { const s = this.still, t = this.clock.t; if (!s) return; if (t < s.t) { s.x = this.pl.p.x; s.z = this.pl.p.z; return; } if (Math.hypot(this.pl.p.x - s.x, this.pl.p.z - s.z) > s.tol) { s.n++; if (s.n > 1) { this.fail(2); return; } s.t = t + 2.2; this.pl.freeze++; this.after(1.7, () => this.pl.freeze--); this.s('hit', { vol: .4 }); this.pl.sh = .6; this.s('pa_moved', { vol: .9, rev: .4 }); this.ui.subtitle('움직이신 분이, 계십니다.', 3.2, '관리사무소'); } }
  torchOff() { this._tw = this.torchT; this.torchT = 0; this.torchOk = false; } torchBack() { this.torchOk = true; this.torchT = this._tw || 0; }
  /** 복도 등 파도 */
  wave(on, c, sp = .2) { const z = this.W.z.cor, t0 = this.clock.t; z.lit = k => { const d = Math.abs(k - c), t = this.clock.t - t0 - (on ? d : Math.max(0, 7 - d)) * sp; if (t < 0) return on ? 0 : 1; if (t < .3) return Math.sin(t * 90 + k * 5) > 0 ? 1 : .1; return on ? 1 : 0; }; for (let i = 0; i <= 7; i++) for (const s of i ? [-1, 1] : [1]) this.after((on ? i : 7 - i) * sp, () => this.s(on ? 'flick' : 'pw_off', { vol: on ? .35 : .5, pos: { x: (c + i * s) * 6 + 3, y: 2.3, z: -.8 }, rev: .4, rate: rnd(.94, 1.06), ref: 3 })); }
  passer(z, a, b, dur, o = {}) { const f = z.figure('stand', o.mink || 2); f.set(a.x, 0, a.z, Math.atan2(-(b.x - a.x), -(b.z - a.z))); f.u.uDim.value = .8; let t = 0, st = 0; const w = new Walker(this, f, { solid: false, path: dt => { t += dt; const k = clamp(t / dur); f.p.x = mix(a.x, b.x, k); f.p.z = mix(a.z, b.z, k); f.o.rotation.z = Math.sin(t * 3.4) * .035; f.p.y = 0; st -= dt; if (st < 0 && k < 1) { st = o.iv || 1.0; this.s((o.snd || 'drag') + (Math.random() * 4 | 0), { vol: o.vol || 1.1, pos: { x: f.p.x, y: .3, z: f.p.z }, rev: .4, ref: 2.4, rate: rnd(.86, .98) }); } if (k >= 1) { f.show(false); this.walkers.splice(this.walkers.indexOf(w), 1); } } }); return w; }

  /* ---------- 매 프레임 ---------- */
  update(dt) {
    this.dt = dt; const P = this.eng.post, C = this.eng.cam, pl = this.pl; if (this.paused) { this.eng.render(0); return; } this.clock.tick(dt); this.checkStill(); if (this.playing) pl.update(dt); for (const w of [...this.walkers]) w.update(dt); this.interact(dt); this.fx?.();
    this.torch += ((this.torchOk ? this.torchT : 0) - this.torch) * (1 - Math.exp(-dt * 22)); G.uFOn.value = this.torch < .01 ? 0 : this.torch * (this.lk?.t || 1); const f = pl.fwd, D = this._td ||= new V3(0, 0, -1); D.lerp(f, 1 - Math.exp(-dt * 13)).normalize(); const r = this._r ||= new V3(); r.set(-f.z, 0, f.x).normalize(); G.uFPos.value.copy(C.position).addScaledVector(r, .13); G.uFPos.value.y -= .16 - Math.sin(pl.ph) * .008; G.uFDir.value.copy(D);
    if (this._f) { const q = this._f; q.t += dt; const k = clamp(q.t / q.d); P.fade = mix(q.a, q.b, k); if (k >= 1) this._f = null; } if (this._bk) { this._bk.t += dt; P.blanket = this._bk.slow ? smooth(0, 3.6, this._bk.t) : smooth(0, 1.15, this._bk.t); }
    this.zoom += ((this.zoomT || 0) - this.zoom) * (1 - Math.exp(-dt * 1.3)); if (this.zoom > .002 || this._zf) { this._zf = this.zoom > .002; C.fov = this.fov * (1 - .64 * this.zoom); C.updateProjectionMatrix(); }
    // 심장
    let near = this.still ? .55 : 0; for (const w of this.walkers) if (w.on && w.d < 7 && !w.f.down) near = Math.max(near, 1 - w.d / 7); this.fear += (near - this.fear) * (1 - Math.exp(-dt * 1.5)); if (this.playing && this.fear > .12) { this.hb -= dt; if (this.hb <= 0) { this.hb = mix(1.15, .62, this.fear); this.s('heart', { vol: this.fear * .55 }); } } P.vig = 1 + this.fear * .5; P.ca = 1 + this.fear * 1.6;
    this.W.update(dt, C.position); this.snd.listener(C.position, f); this.eng.render(dt);
  }
  interact(dt) {
    const I = this.in; let best = null, bs = 9; if (this.active && !this.modal && !this.dead) for (const it of this.items) { if (it.ok && !it.ok()) continue; const p = this.P(it.p); if (!p) continue; const [d, a] = this.aim(p); if (d > (it.r || 1.6) + .35) continue; const lim = (it.ang || .26) + .1 / Math.max(d, .4); if (a > lim) continue; const s = a / lim + d * .08; if (s < bs) { bs = s; best = it; } }
    for (const it of this.items) if (it.hold) { if (it === best && I.use) { it._h = (it._h || 0) + dt / it.hold; it.tick?.(Math.min(1, it._h)); if (it._h >= 1) { it._h = 0; I.use = false; it.on(); this.ui.prompt(null); I.useHit = false; return; } } else if (!it.keep) it._h = Math.max(0, (it._h || 0) - dt * 1.4); }
    this.cur = best; this.ui.prompt(best, best?._h); $('#cross').classList.toggle('hot', !!best); if (I.useHit) { I.useHit = false; if (best && !best.hold) { I.use = false; best.on(); } }
  }

  /* ---------- 잡혔을 때 ---------- */
  fail(rule) {
    if (this.dead) return; this.dead = true; this.clock.cancel(); this.items.length = 0; this.still = null; this.walkers = []; this.pl.freeze = 1; this.pl.lookLock = 1; this.pl.sh = 1; this.snd.stopBeds(.6); this.snd.muffle(true, .15); this.s('hit', { vol: .8 }); this.s('swallow', { vol: 1 }); this.s('cloth_fall', { vol: .9 }); this.ui.clear(); this.closeModal(); this._bk = { t: 0 };
    this.clock.run(async () => { await this.wait(1.8); this.s('breath', { vol: .5 }); await this.wait(1.2); this.snd.muffle(false, .4); this.s('pa_fail', { vol: .8, rev: .2 }); this.ui.subtitle(this.W.meta.voice.pa_fail[1], 4.5, '관리사무소'); await this.wait(3.2); $('#rule').textContent = RULE[rule] || ''; $('#rule').classList.add('on'); await this.wait(4.4); $('#rule').classList.remove('on'); await this.fadeTo(1, .9, 0); this._bk = null; this.eng.post.blanket = 0; await this.wait(.5); this.go(this.ch, true, true); });
  }

  /* ---------- 진행 ---------- */
  go(ch, cold = true, again = false) {
    if (!again || this.prog?.ch !== ch) this.prog = { ch, n: 0 };
    this.clock.cancel(); this.items.length = 0; this.walkers = []; this.dead = false; this.still = null; this.pl.freeze = this.pl.lookLock = 0; this.pl.ghost = false; this.pl.speedK = 1; this.torchOk = true; this.torch = this.torchT = 0; this.cold = cold; this.eng.post.fadeC.set(0); if (cold) { this.eng.post.fade = 1; this._f = null; } this.eng.post.blanket = 0; this._bk = null; this.duck = 0; this.fear = 0; this.zoomT = 0; this.snd.muffle(false); this.playing = true; this.time = '02:47'; this.fx = null; if (cold) this.snd.killAll(.25); W_reset(this); this.ui.clear(); const c = this.W.car; c.cover.visible = true; c.cover.position.y = 0; c.cover.scale.y = 1; c.cover.rotation.x = 0; c.fall = -1; c.lampT = c.lampW = 1; c.light(null); if (c.b4) c.b4.visible = false;
    if (ch !== 'lobby') this.rules = true; c.setMat({ lobby: 'mat_fri', cor1: 'mat_fri', aca: 'mat_thu', bath: 'mat_wed', cor2: 'mat_wed', home: 'mat_wed' }[ch]);
    this.clock.run(async () => { for (let i = CH.indexOf(ch); i < CH.length; i++) { this.ch = CH[i]; this.save.ch = CH[i]; this.save.best = Math.max(this.save.best || 0, i); this.store(); const nx = { lobby: 'cor', cor1: 'aca', aca: 'bath', bath: 'cor', cor2: 'home' }[CH[i]]; const cur = { cor1: 'cor', cor2: 'cor' }[CH[i]] || CH[i]; if (!this.W.z[cur]) this.onload?.(true); await this.W.preload(cur); this.onload?.(false); if (nx) this.W.preload(nx); await this[this.ch](); this.prog = { ch: CH[i + 1], n: 0 }; } });
  }

  /** 존마다 한 번 만드는 소품 */
  prep(n, z) {
    if (z.ready) return; z.ready = 1; const E = this.eng, U = z.U, meta = this.W.meta;
    if (n === 'bath') { z.water = {}; for (const [k, y, c] of [['hot', .36, [.10, .30, .26]], ['vh', .44, [.16, .30, .24]], ['cold', .18, [.06, .26, .34]]]) { const r = z.meta[k], g = new T.PlaneGeometry(r[2] - r[0], r[3] - r[1], 1, 1); g.rotateX(-PI / 2); Engine.plainAttr(g); const m = new T.Mesh(g, E.water(U, c)); m.position.set((r[0] + r[2]) / 2, y, (r[1] + r[3]) / 2); m.renderOrder = 4; z.root.add(m); E.noRefl.push(m); E.noShadow.push(m); z.water[k] = m; } z.pool = (k, i, y) => { const r = z.meta[k]; U.uPool.value[i].set(r[0], r[1], r[2], r[3]); U.uPoolY.value.setComponent(i, y); z.water[k].position.y = y; }; U.uWet.value = .85; z.key = this.keyMesh(U); z.root.add(z.key); z.prints = []; }
    if (n === 'home') { z.obj.khwin.traverse(q => { if (q.material?.uniforms.uWinO) q.material.uniforms.uWinO.value = -3.75; }); const f = z.fold = new T.Group(); for (let i = 0; i < 3; i++) { const m = new T.Mesh(box(.86 - i * .03, .09, .62 - i * .02, .7), E.mat('mink1', U, { dyn: 1, f0: .03, g: .1 })); m.position.y = .05 + i * .088; m.rotation.y = (i - 1) * .03; f.add(m); } f.visible = false; z.root.add(f); }
    if (n === 'cor') { z.folds = []; }
  }
  keyMesh(U) { const g = new T.Group(), s = this.eng.mat('steel', U, { dyn: 1, tint: [1.7, 1.4, .8] }), p = this.eng.mat('plain', U, { dyn: 1, tint: [.8, .1, .08] }); const A = (geo, m, x, y, z, rx = 0) => { const q = new T.Mesh(Engine.plainAttr(geo), m); q.position.set(x, y, z); q.rotation.x = rx; g.add(q); }; A(new T.TorusGeometry(.05, .005, 8, 24), p, 0, .006, 0, PI / 2); A(new T.TorusGeometry(.014, .004, 8, 16), s, .07, .006, 0, PI / 2); A(new T.BoxGeometry(.05, .004, .007), s, .108, .006, 0); A(new T.BoxGeometry(.006, .004, .014), s, .126, .006, .006); A(new T.BoxGeometry(.045, .008, .03), p, -.075, .006, 0); return g; }

  /* ================= 1. 1층 현관 ================= */
  async lobby() {
    const z = this.enter('lobby'), W = this.W, c = W.car, pl = this.pl, h = W.hall('lobby'); this.car0(h); W.setLed('1'); pl.put(3.5, -.95, 0); this.rules = false; z.obj.rules.visible = true; this.eng.post.fade = 1; this.eng.post.exp = LOOK.lobby.e; pl.freeze = 1; await this.wait(.8); await this.card(['엄마 이름으로 고지서가 왔다.', '이십육 년 전에 나온 집 앞으로.']); this.fadeTo(0, 3); this.s('door_shut', { vol: .5, rev: .6 }); await this.wait(1.6); pl.freeze = 0; this.hint(this.in.touch ? '왼쪽을 밀어 걷고, 오른쪽을 밀어 둘러봅니다' : 'WASD 걷기   ·   마우스 둘러보기   ·   E 살펴보기');
    await this.wait(3.2); this.pa('pa_lobby').catch(() => { }); this.after(9, () => this.obj('1204호 우편함을 확인한다')); const mk = z.mark('mail1204'), rk = z.mark('rules');
    this.add({ p: rk, r: 2.1, label: '게시판을 읽는다', ok: () => !!this._bill && !this.rules, on: () => { } }).off();
    await this.use({ p: mk, r: 1.7, label: '1204호 우편함' }); this.s('locker', { vol: .5, rate: 1.5, pos: mk }); await this.wait(.7); await this.paper('bill'); await this.wait(.4); this.think('삼백열일곱 달 치.'); await this.wait(1.6); W.setLed('^ '); this.pa('pa_remain').catch(() => { }); await this.wait(15); this.obj('게시판에 새로 붙은 종이를 떼어 간다');
    await this.use({ p: rk, r: 2.1, label: '「야간 입주민 수칙」을 뗀다' }); z.obj.rules.visible = false; this.rules = true; await this.paper('notice_rules'); this.hint(this.in.touch ? '휴대폰 단추로 수칙을 다시 볼 수 있습니다' : 'Tab  휴대폰 · 수칙 다시 보기      F  손전등'); await this.wait(.6); this.obj('승강기를 부른다');
    W.setLed('12'); const cp = z.mark('call'); await this.use({ p: cp, r: 1.7, label: '승강기를 부른다' }); this.s('click', { vol: .5 }); await this.leds(false, ['12', '11', '10', '9', '8', '7', '6', '5', '3', '2'], .42); W.setLed('1'); this.s('ev_ding', { vol: .5, pos: cp, rev: .4 }); await this.wait(.7); this.voice('ev_open', { sub: 0, vol: .7, pos: cp }); this.doors(1); this.obj('12층으로 올라간다'); await this.board('12', { no: '12층으로 가야 한다.' });
  }
  /** 검은 화면 글 */
  async card(lines, d = 2.6) { const e = $('#card'); for (const l of lines) { e.textContent = l; e.classList.add('on'); await this.wait(d); e.classList.remove('on'); await this.wait(.7); } }
  hint(t) { const e = $('#hint'); e.textContent = t; e.classList.add('on'); this.after(6.5, () => e.classList.remove('on')); }

  /* ================= 2. 12층 복도 ================= */
  bells(z) {
    const bay = () => Math.floor(this.pl.p.x / 6), cd = {}; const V = { 1201: 'door_no', 1203: 'door_1204', 1205: 'door_who', 1207: 'door_shh' }; const p = new V3();
    return this.add({ r: 1.35, ang: .3, ok: () => !this.still && z.typeOf(bay()) !== 'E' && !this.quiet, p: () => p.set(bay() * 6 + 1.74, 1.33, -.02), label: '초인종을 누른다', on: () => { const k = bay(), n = z.numOf(k), q = { x: k * 6 + 1.2, y: 1.4, z: .4 }; this.s('bell', { vol: .55, pos: q, lp: 1600, rev: .3 }); if (cd[k]) return; cd[k] = 1; this.after(2.7, () => { if (V[n] && !this.still) this.voice(V[n], { pos: q, lp: 1500, vol: 1.3, who: n + '호' }).catch(() => { }); else if (Math.random() < .5) this.think('아무 소리도 나지 않는다.'); }); } });
  }
  async ambience(l, a = 14, b = 34) { for (; ;) { await this.wait(rnd(a, b)); if (this.still || this.quiet) continue; const n = pick(l), an = rnd(0, 6.28); this.s(n, { vol: n === 'tofu' ? .22 : .16, pos: { x: this.pl.p.x + Math.cos(an) * 14, y: -10, z: -20 }, ref: 12, rev: .7, lp: 2400 }); } }
  /** 목표를 잊었을 때를 위해 같은 목표가 이어지는 동안 가끔 다시 띄운다 */
  remind() { const t = this.ui.obt; this.clock.run(async () => { for (; ;) { await this.wait(24); if (this.ui.obt !== t) return; this.obj(t); } }); }
  async cor1() {
    const W = this.W, pl = this.pl, c = W.car, O = W.out.u; let z; this.quiet = false; z = await this.arrive('cor', 0, { floor: '12', up: true, seq: ['2', '3', '5', '6', '7', '8', '9', '10', '11'], voice: 'ev_f12', setup: () => c.setMat('mat_fri') }); this.bells(z); this.clock.run(() => this.ambience(['tofu', 'dog', 'dog']));
    await this.until(() => pl.p.z < -.35); this.obj(this.prog.n ? '복도를 걷는다' : '1204호를 찾는다'); this.clock.run(async () => { await this.until(() => Math.abs(pl.p.x - 3) > 2.4 && !c.has(pl.p)); this.doors(0); await this.until(() => c.o <= 0); await this.wait(1.5); await this.leds(false, ['11', '10', '9', '8', '7', '6', '5'], 1.1); W.setLed('- '); });
    this.clock.run(async () => { await this.until(() => pl.p.x < -6); this.think('이쪽은 끝번호부터 거꾸로다.'); });
    const Q = this.prog; let e; if (!Q.n) {
    const at4 = () => mod(pl.p.x, 48) > 25 && mod(pl.p.x, 48) < 31; await this.until(at4); this.think('1203호. 1205호.'); await this.wait(3); this.think('1204호가 없다.'); await this.wait(2.2); await this.pa('pa_missing'); this.obj('복도 끝까지 가 본다'); this.remind();
    // 한 바퀴
    const k0 = Math.floor(pl.p.x / 48), x0 = pl.p.x; await this.until(() => mod(pl.p.x, 48) < 5.8 && Math.abs(pl.p.x - x0) > 8); this.obj(null); this.think('…또 승강기다.'); await this.wait(2.4); e = this.add({ p: () => new V3(Math.floor(pl.p.x / 48) * 48 + 3.73, 1.12, -.02), r: 1.5, label: '승강기를 부른다', on: () => { this.s('click', { vol: .5 }); this.think('불이 들어오지 않는다.'); } });
    // 맞은편 복도
    await this.wait(3); const fg = z.figure('stand', 1); fg.keep = true; fg.set(pl.p.x, 0, -35.25, PI); fg.u.uL = { value: Array.from({ length: 14 }, () => new T.Vector4()) }; fg.u.uLN = { value: 1 }; this.s('pw_off', { vol: .7, rev: .8, pos: { x: pl.p.x, y: 0, z: -34 }, ref: 10 }); O.uOnly.value = 1; O.uOn.value = 0; const mir = new Walker(this, fg, { solid: false, path: () => { fg.set(pl.p.x, .28, -35.6, PI + (-pl.yaw)); fg.u.uClipY.value = 1.22; fg.u.uL.value[0].set(pl.p.x + .5, 2.3, -34.6, 1); fg.u.uDim.value = 2.6; this.zoomT = this.aim({ x: fg.p.x, y: 1, z: fg.p.z })[1] < .22 ? 1 : 0; } }); await this.wait(1.2); this.think('맞은편 12층에, 누가 서 있다.'); let look = 0; await this.until(() => { const d = this.eng.cam.position, a = this.aim({ x: fg.p.x, y: 1, z: fg.p.z })[1]; if (a < .5) look += this.dt; return look > 4.5; }, 24); if (look > 1.5) { this.think('내가 움직이는 대로, 움직인다.'); await this.wait(3.4); }
    O.uOnly.value = 0; this.s('pw_off', { vol: .8, rev: .8, pos: { x: pl.p.x, y: 0, z: -34 }, ref: 10 }); mir.path = null; this.zoomT = 0; fg.show(false); fg.u.uL = z.U.uL; fg.u.uLN = z.U.uLN; fg.u.uClipY.value = -99; fg.keep = false; this.walkers = []; await this.wait(2.5); Q.n = 1; } else { await this.until(() => Math.abs(pl.p.x - 3) > 5); }
    // 소등 1
    if (Q.n < 2) { await this.pa('pa_lightsout', { quick: 1 }); await this.black1(z); Q.n = 2; } e?.off();
    // 벽
    const wx = () => { const b = Math.floor((pl.p.x - 24) / 48 + .5) * 48 + 24; return b; }; let X = wx(); if (Math.abs(X - pl.p.x) < 9) X += 48 * (pl.p.x > X ? 1 : -1) * (Math.abs(X - pl.p.x) < 4 ? 1 : 0); const f = z.figure('stand', 3).set(X, 0, -.42, PI); const fw = new Walker(this, f, { solid: true }); this.obj('1203호와 1205호 사이'); this.remind(); await this.wait(1); this.think('복도 저쪽에, 뭔가 서 있다.');
    // 복도는 끝없이 되풀이된다: 다른 쪽 '1203호와 1205호 사이'로 가면 이불도 그쪽에 서 있는다
    await this.until(() => { const N = wx(), d = Math.abs(pl.p.x - N); if (N !== X && Math.abs(pl.p.x - X) > 24 && (d > 9 || (d > 1.6 && !this.sees({ x: N, y: 0, z: -.42 })))) { X = N; f.set(X, 0, -.42, PI); } return Math.abs(pl.p.x - X) < 3.4 && this.sees(f.p); }); await this.wait(.9); this.quiet = true; const sc = z.lit; z.lit = () => 0; this.s('pw_off', { vol: .7, rev: .5 }); await this.wait(.55); f.collapse(1.6); this.s('cloth_fall', { vol: .9, pos: this.at(f.p, .5), rev: .3 }); await this.wait(.75); z.lit = sc; this.s('flick', { vol: .5 }); f.end(); this.walkers = []; await this.wait(1.5); this.think('이불뿐이다.');
    const wp = new V3(X, 1.35, -.02); this.obj('벽을 두드려 본다'); this.remind(); await this.use({ p: () => { wp.x = wx(); return wp; }, r: 1.6, ang: .5, label: '벽을 두드린다' }); X = wx(); wp.x = X; this.s('knock', { vol: .7, pos: wp, rev: .3 }); await this.wait(4.2); this.s('knock', { vol: 1.0, pos: { x: X, y: 1.2, z: .5 }, lp: 900, rev: .2 }); pl.sh = .15; await this.wait(2.4); this.think('안에서, 대답했다.'); await this.wait(2.2);
    // 소등 2
    await this.black2(z);
    // 모두 1204
    const c0 = Math.floor(pl.p.x / 6); const dark = {}; z.numOf = k => mod(k, 8) ? 1204 : 0; z.winF = (k, s) => { if (z.typeOf(k) === 'E') return; if (Math.abs(pl.p.x - (k * 6 + 3.6)) < 1.6 && !dark[k]) { dark[k] = 1; this.s('flick', { vol: .4, pos: { x: k * 6 + 3.6, y: 1.5, z: .2 } }); } const on = dark[k] ? 0 : 1; s._w = (s._w ?? 0) + (on - (s._w ?? 0)) * .2; const h = hash(k * 7.7); s.win = [1.5 * s._w, .86 * s._w, .34 * s._w, k * 0 + (h - .5) * .5]; s.sil = s._w; s.w = .22; }; this.wave(true, c0, .1); f.show(false); this.dark(false); this.eng.post.expT = 1.7; this.torchBack(); this.snd.bed('fear', 'dr_fear', .35, 3); this.snd.bed('hum', null); await this.wait(2.4); this.think('전부, 1204호다.'); this.obj('승강기로 돌아간다');
    // 어느 쪽이든 다음 E 칸
    let ek; await this.until(() => { const k = Math.floor(pl.p.x / 6), n = pl.v.x >= 0 ? Math.ceil((pl.p.x - 3) / 48) * 8 : Math.floor((pl.p.x - 3) / 48) * 8; if (Math.abs(n * 6 + 3 - pl.p.x) < 13 && Math.abs(pl.p.x - c0 * 6) > 5) { ek = n; return true; } }); this.car0(W.hall('cor', ek)); c.setMat('mat_thu'); W.setLed('12'); this.need4(); this.s('ev_ding', { vol: .7, pos: { x: ek * 6 + 3, y: 2, z: 0 }, rev: .5, ref: 4 }); c.spill = 1.6; await this.wait(.7); this.doors(1); await this.until(() => c.has(pl.p)); this.think('단추가 하나뿐이다.'); this.obj(null); await this.board('4', { mute: 1, no: '들어가지 않는다.' }); c.spill = .5; this.snd.bed('fear', null);
  }
  need4() { const c = this.W.car; if (!c.b4) { c.b4 = new T.Mesh(signGeo(this.W.meta, 'ev_btn4', .088), this.eng.mat('signA', c.z.U, { dyn: 1, blend: 1, tint: [2.1, 2.1, 2] })); c.b4.rotation.y = PI; c.b4.position.copy(c.btnPos('4')); c.b4.position.z += .001; c.root.add(c.b4); } c.b4.visible = true; }
  async black1(z) {
    const pl = this.pl, k = Math.floor(pl.p.x / 6); this.wave(false, k, .22); await this.wait(7 * .22 + .1); this.torchOff(); this.dark(true); this.snd.bed('hum', null, 0, .3); this.snd.bed('fear', 'dr_fear', .5, 4); this.watch(true, { grace: 1.2 }); await this.wait(2.6); const s = pl.p.x, lane = pl.p.z < -.82 ? -.34 : -1.28; this.passer(z, { x: s - 9, z: lane }, { x: s + 9.5, z: lane }, 11, { mink: 2 }); await this.wait(5.2); this.s('breath', { vol: .55, pos: { x: s, y: 1.6, z: lane }, ref: 1 }); await this.wait(5.4); this.still = null; this.wave(true, k, .12); this.dark(false); this.torchBack(); this.snd.bed('fear', null); this.beds('cor'); await this.wait(1.6);
  }
  async black2(z) { const pl = this.pl; z.lit = () => 0; this.s('pw_off', { vol: 1, rev: .6 }); this.torchOff(); this.dark(true); this.snd.bed('hum', null, 0, .2); this.snd.bed('fear', 'dr_fear', .6, 3); this.watch(true, { grace: 1.1 }); await this.wait(2.4); const x = pl.p.x, s = pl.fwd.x > 0 ? -1 : 1; for (let i = 0; i < 4; i++) { this.s('drag' + i, { vol: .9, pos: { x: x + s * (6 - i * 1.6), y: .3, z: -.8 }, rev: .4, ref: 2 }); await this.wait(1.15); } this.s('breath', { vol: .9, pos: { x: x + s * .5, y: 1.55, z: pl.p.z }, ref: 1 }); await this.wait(2.6); this.s('knock', { vol: .9, pos: { x: x - 9, y: 1.2, z: .4 }, lp: 1300, rev: .5, ref: 3 }); await this.wait(.8); this.s('knock', { vol: .9, pos: { x: x + 9, y: 1.2, z: .4 }, lp: 1300, rev: .5, ref: 3, rate: .9 }); await this.wait(.6); this.s('knock', { vol: 1.1, pos: { x: x + 2, y: 1.2, z: .4 }, lp: 1300, rev: .5, ref: 3 }); await this.wait(2.2); this.still = null; }
}
