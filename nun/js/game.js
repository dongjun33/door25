// 눈 감으면, 집 — player, input, menus, saving, and the frame loop. The story lives in levels.js.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { View, Q } from './render.js';
import { Audio } from './audio.js';
import { V3, G, Sky, Mirror, glb, tex, prog, bytes, dynMat } from './world.js';
import { Tagger } from './tagger.js';
import { clone } from './skel.js';
import { PAGES, LEVELS } from './levels.js';

export const $ = i => document.getElementById(i), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, ss = x => { x = cl(x); return x * x * (3 - 2 * x); };
const show = (i, v = true) => { (typeof i === 'string' ? $(i) : i).hidden = !v; };
const fail = m => { $('err').textContent = m; show('err'); };
const touch = matchMedia('(pointer:coarse)').matches;

// ---------- settings and progress live in this browser only
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('nun.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('nun.' + k, JSON.stringify(v)); } catch { } } };
export const opt = Object.assign({ q: 'auto', master: .9, music: .8, voice: 1, sens: 1, gamma: 1, toggle: false, calm: matchMedia('(prefers-reduced-motion:reduce)').matches, easy: false }, store.get('opt', {}));
export const save = Object.assign({ at: null, ph: 0, pages: [], ends: [] }, store.get('save', {}));
export const keep = () => store.set('save', save);

export const view = new View($('c')), A = new Audio(), sky = new Sky(), mirror = new Mirror(), scene = view.scene, cam = view.camera;
A.vol = { master: opt.master, music: opt.music, voice: opt.voice };
export const game = { state: 'load', t: 0, dt: 0, speed: 1, lv: null, L: null, hideInMirror: [], ticks: [], acts: [], cover: 0, coverT: 0, fall: 0, menuT: 0 };
export let T = null, kids = {}, LINES = {};

// ---------- scripts that stop cleanly when the player is caught or leaves
export class Cancel extends Error { }
export class Scope {
  constructor() { this.w = []; this.dead = false; this.snd = []; this.off = []; }
  kill() { if (this.dead) return; this.dead = true; for (const w of this.w) w.no(new Cancel()); this.w = []; this.snd.forEach(s => s.stop()); this.off.forEach(f => f()); }
  _p(o) { if (this.dead) return Promise.reject(new Cancel()); return new Promise((ok, no) => this.w.push({ ...o, ok, no })); }
  wait(s) { return this._p({ at: game.t + s }); }
  until(f, max) { return this._p({ f, at: max ? game.t + max : Infinity }); }
  tick() { if (!this.w.length) return; const w = this.w; this.w = []; for (const x of w) { if (game.t >= x.at) x.ok(false); else if (x.f && x.f()) x.ok(true); else this.w.push(x); } }
  every(f) { const h = { f, s: this }; game.ticks.push(h); return () => { h.dead = true; }; }
  act(a) { const o = { r: 1.7, on: () => true, s: this, ...a }; game.acts.push(o); return () => { o.dead = true; }; }
  once(a) { return new Promise((ok, no) => { const off = this.act({ ...a, fn: () => { off(); ok(); } }); this.w.push({ at: Infinity, ok() { }, no }); }); }
  async say(k, who = 'o', o = {}) { const [tx, d] = LINES[k]; const h = A.play('v:' + k, o); this.snd.push(h); sub(tx, who, d + .5); await this.wait(d + (o.gap ?? .45)); }
  run(f) { return f(this).catch(e => { if (!(e instanceof Cancel)) { console.error(e); fail('이야기가 멈췄습니다: ' + e.message); } }); }
}
let S = null; export const scope = () => S;

// ---------- text on screen
let subT = 0; export function sub(t, who = 'n', d = 0) { const s = $('sub'); s.textContent = ''; if (!t) return; const e = document.createElement('span'); e.className = who; e.textContent = t; s.append(e); subT = game.t + (d || 2 + t.length * .085); }
let hintT = 0; export function hint(h, d = 7) { const e = $('hint'); if (!h) { show(e, false); return; } e.replaceChildren(...h.split(/(\[[^\]]+\])/).filter(Boolean).map(p => { if (p[0] === '[') { const k = document.createElement('kbd'); k.textContent = p.slice(1, -1); return k; } return p; })); show(e); hintT = game.t + d; }
export const EYE = touch ? '[눈 감기] 버튼을 누르고 있으면' : '[Space]를 누르고 있으면';
export function card(a, b) { const c = $('card'); show(c, false); c.children[0].textContent = a; c.children[1].textContent = b; void c.offsetWidth; show(c); setTimeout(() => show(c, false), 4700); }
export async function big(s, t, d = 3.4) { const b = $('big'); b.textContent = t; b.className = ''; show(b); void b.offsetWidth; b.className = 'in'; await s.wait(d); b.className = ''; void b.offsetWidth; b.className = 'out'; await s.wait(.85); show(b, false); }

// ---------- look of the picture; every value eases toward its target
const LOOK0 = { expo: 1, sat: 1.1, con: 1.08, vig: .4, bloom: .085, soft: .3, grain: .045, ca: .01, vhs: 0, fade: 0, flash: 0, gr: 1, gg: 1, gb: 1, lx: 0, ly: 0, lz: 0, fogD: 0, fr: 0, fg: 0, fb: 0, glow: 0 };
const lk = { ...LOOK0, fade: 1 }, lt = { ...LOOK0 }, lr = {}; export const look = (o, rate = 1.5) => { for (const k in o) { lt[k] = o[k]; lr[k] = rate; if (rate === 0) lk[k] = o[k]; } }; export const lookReset = o => look({ ...LOOK0, fade: lt.fade, ...o }, 0);
export const fade = (v, s = .8, c) => { if (c) view.u.fadeC.value.set(c); const q = view.u.fadeC.value; document.body.classList.toggle('pale', v > .5 && q.r + q.g + q.b > 1.8); look({ fade: v }, s ? 3 / s : 0); };

// ---------- the player
export const P = { pos: V3(), yaw: 0, pitch: 0, vx: 0, vz: 0, h: 1.52, lid: 0, closed: false, hold: false, drow: 0, safe: false, onBottom: false, sunk: false, air: 1, bob: 0, step: 0, move: true, force: null, slowEye: 1.55, tired: 8.6, sway: 0, y: 0, shut: 0 };
const eyeP = V3(); export const headPos = () => eyeP;
const key = {}, mv = { x: 0, y: 0 }; let tEye = false, tgl = false, run = false;
const glowL = new THREE.PointLight(0xb9c6ff, 0, 5.5, 1.5); scene.add(glowL);
export const surf = { f: () => 'tile' };
function player(dt) {
  const L = game.L; let ix = 0, iz = 0; if (P.move && game.state === 'play') { ix = (key.KeyD || key.ArrowRight ? 1 : 0) - (key.KeyA || key.ArrowLeft ? 1 : 0) + mv.x; iz = (key.KeyS || key.ArrowDown ? 1 : 0) - (key.KeyW || key.ArrowUp ? 1 : 0) + mv.y; const l = Math.hypot(ix, iz); if (l > 1) { ix /= l; iz /= l; } }
  // eyelids
  const want = P.force ?? ((game.state === 'play' && P.canClose !== false) && (opt.toggle ? tgl : (key.Space || key.eye || tEye))); const was = P.closed; P.lid = cl(P.lid + (want ? 1 : -1) * dt * (want ? 5.2 : 3.6)); P.closed = P.lid > .9; if (want && !P.w0) { A.play('eyeclose', { v: .55 }); view.pulse(eyeP); } if (!want && P.w0) A.play('eyeopen', { v: .45 }); P.w0 = want; P.shut = P.closed ? P.shut + dt : 0; if (P.closed !== was) { A.muffle(P.closed, P.sunk); if (P.closed) A.loop('inner', 'a_inner', .5, { bus: 'dry', fade: .4 }); else A.stop('inner', .6); }
  if (!P.nodrow && game.state === 'play') { P.drow = cl(P.drow + (P.closed ? dt / P.tired : -dt / (P.sunk ? 2.6 : 4.5))); if (P.drow >= 1) game.die('sleep'); } else if (P.nodrow) P.drow = Math.max(0, P.drow - dt * .3);
  const sp = P.closed ? P.slowEye : (run || key.ShiftLeft || key.ShiftRight) && iz < .3 ? 3.55 : 2.15; const s = Math.sin(P.yaw), c = Math.cos(P.yaw), tx = (ix * c + iz * s) * sp * (P.slow ?? 1), tz = (iz * c - ix * s) * sp * (P.slow ?? 1); const k = 1 - Math.exp(-dt * 9); P.vx += (tx - P.vx) * k; P.vz += (tz - P.vz) * k;
  if (game.hold) { P.vx = P.vz = 0; } else if (game.fall) { P.vy = (P.vy || 0) - 7 * dt; P.pos.y += P.vy * dt; P.pos.x += P.vx * dt; P.pos.z += P.vz * dt; }
  else if (L) {
    const n = Math.max(1, Math.ceil(Math.hypot(P.vx, P.vz) * dt / .12)); for (let i = 0; i < n; i++) { const ox = P.pos.x, oz = P.pos.z; P.pos.x += P.vx * dt / n; P.pos.z += P.vz * dt / n; L.hit(P.pos, .29, P.pos.y); L.o.bound && L.o.bound(P.pos, game); let f = L.floor(P.pos.x, P.pos.z, P.pos.y); if (f < -1e8) { const fx = L.floor(P.pos.x, oz, P.pos.y), fz = L.floor(ox, P.pos.z, P.pos.y); if (fx > -1e8) { P.pos.z = oz; f = fx; } else if (fz > -1e8) { P.pos.x = ox; f = fz; } else { P.pos.x = ox; P.pos.z = oz; f = L.floor(ox, oz, P.pos.y); } } if (f > -1e8) { if (f < P.pos.y - .05) { const wet = G.waterOn.value > .5 && P.pos.y < G.waterY.value + .4; P.vy = Math.max((P.vy || 0) - (wet ? 2.5 : 9) * dt / n, wet ? -1.6 : -9); P.pos.y = Math.max(f, P.pos.y + P.vy * dt / n); } else { P.pos.y = lerp(P.pos.y, f, 1 - Math.exp(-14 * dt / n)); P.vy = 0; } } }
  }
  const v = Math.hypot(P.vx, P.vz); P.bob += v * dt; const st = P.closed ? .62 : v > 2.8 ? 1.05 : .74; if (P.bob - P.step > st && v > .4 && !game.fall) { P.step = P.bob; const f = surf.f(P.pos); A.play(`st_${f}${Math.random() * 4 | 0}`, { v: (P.closed ? .5 : v > 2.8 ? .75 : .5), rate: .92 + Math.random() * .16 }); if (P.lid > .5) view.pulse(P.pos); }
  const b = opt.calm ? .25 : 1, w = P.bob / .74 * Math.PI, amp = cl(v / 2.2); P.sway = lerp(P.sway, opt.calm ? 0 : (P.closed ? .012 : .004), dt * 2); const rx = Math.sin(game.t * .9) * P.sway, ry = Math.sin(game.t * .63 + 1) * P.sway;
  const j = game.shake ? (game.shake = Math.max(0, game.shake - dt * 1.6)) * b * .05 : 0; eyeP.set(P.pos.x, P.pos.y + P.h - Math.abs(Math.sin(w * .5 + .4)) * .032 * amp * b, P.pos.z); cam.position.copy(eyeP); cam.rotation.set(P.pitch + ry + (Math.random() - .5) * j, P.yaw + rx + (Math.random() - .5) * j, Math.sin(w * .5) * .004 * amp * b - ix * .008 * b, 'YXZ'); const fov = lerp(cam.fov, (cam.aspect < 1 ? 84 : 70) + (v > 2.8 ? 4 : 0) - (P.closed ? 5 : 0) + (P.sunk ? 6 : 0), 1 - Math.exp(-dt * 5)); if (Math.abs(fov - cam.fov) > .01) { cam.fov = fov; cam.updateProjectionMatrix(); }
}
const beat = { t: 0 }; let best = null; const tmp = V3();
function hud(dt) {
  const e = $('eye'); e.style.opacity = P.drow > .03 && !P.nodrow ? 1 : 0; e.children[1].style.strokeDasharray = `${P.drow} 1`; e.classList.toggle('hot', P.drow > .66); beat.t -= dt; if ((P.closed || P.drow > .5 || game.danger > .3) && beat.t < 0) { beat.t = lerp(1.05, .52, Math.max(P.drow * .8, game.danger || 0)); A.play('heart', { v: .28 + .5 * Math.max(P.drow, game.danger || 0), bus: 'dry' }); if (P.closed) view.pulse(eyeP, .0); }
  if (subT && game.t > subT) { subT = 0; $('sub').textContent = ''; } if (hintT && game.t > hintT) { hintT = 0; show('hint', false); }
  best = null; if (game.state === 'play' && P.move) { let bd = 9; const fw = V3(0, 0, -1).applyEuler(cam.rotation); for (const a of game.acts) { if (a.dead || !a.on()) continue; if (a.eyes === 'closed' ? !P.closed : (a.eyes !== 'any' && P.lid > .4)) continue; tmp.copy(a.p).sub(eyeP); const d = tmp.length(); if (Math.hypot(tmp.x, tmp.z) > a.r) continue; const al = tmp.normalize().dot(fw); if (al < (a.wide ? .3 : .72)) continue; const s = d - al * 1.5; if (s < bd) { bd = s; best = a; } } }
  $('dot').classList.toggle('on', !!best); $('dot').style.opacity = P.move ? '' : 0; const pr = $('prompt'); if (best) { pr.children[0].textContent = game.pad ? 'A' : 'E'; pr.children[1].textContent = best.label; } show(pr, !!best && !touch); if (touch) { $('tAct').textContent = best ? best.short || best.label : ''; show('tAct', !!best); }
}
export const use = () => { if (best && !best.dead && game.state === 'play') { const b = best; best = null; b.fn(); } };

// ---------- being caught, falling asleep, drowning
game.die = async why => {
  if (game.state !== 'play' || game.dying || game.hold || game.rolling) return; game.dying = true; const s = S, lv = game.lv, d = new Scope(); game.sys = d; s.kill(); P.move = false; P.nodrow = true; game.danger = 0; A.stop('chase', .4); A.stop('inner', .3); hint(''); sub('');
  if (why === 'touch') { P.force = false; A.play('cloth', { v: .9 }); T.visible = false; game.coverT = 1; game.shake = .5; await d.wait(.35); A.play('v:t_guess', { v: 1.1 }); sub(LINES.t_guess[0], 't', 1.7); await d.wait(1.15); fade(1, .35, '#050308'); await d.wait(1.1); A.play('v:t_again', { v: .9 }); sub(LINES.t_again[0], 't', 1.6); await d.wait(1.9); }
  else if (why === 'sleep') { P.force = true; A.play('breath', { v: .8 }); fade(1, 2.2, '#050308'); await d.wait(1.3); sub('너무 오래 감고 있었다. 진짜로 잠들어 버렸다.', 'n', 3); await d.wait(3); }
  else if (why === 'drown') { A.play('splash', { v: .5, rate: .7 }); fade(1, 1.4, '#04161a'); await d.wait(.9); sub('물은, 눈을 뜨고 있을 때만 있다.', 'n', 3); await d.wait(2.7); }
  else if (why === 'fall') { fade(1, 1.5, '#ffffff'); await d.wait(1.6); sub('떨어지는 꿈은 원래 깨는 꿈인데.', 'n', 2.6); await d.wait(2.4); }
  game.coverT = 0; game.cover = 0; game.fall = 0; P.vy = 0; game.sys = null; game.dying = false; save.deaths = (save.deaths || 0) + 1; await enter(lv, save.ph, true);
};

// ---------- moving between levels
const cache = {}; export async function level(n) { const k = LEVELS[n].glb; return cache[k] ||= LEVELS[n].load().catch(e => { delete cache[k]; throw e; }); }
function drop(except) { for (const k in cache) if (k !== 'hub' && k !== except) { cache[k].then(L => { L.root.traverse(o => { if (o.isMesh) { o.geometry.dispose(); const m = o.material; for (const q of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap']) m[q] && m[q].dispose(); m.dispose(); } }); L.lms && Object.values(L.lms).forEach(t => t.dispose()); L.extra && L.extra.forEach(x => x.dispose && x.dispose()); }); delete cache[k]; } }
export async function enter(n, ph = 0, again = false) {
  const old = S; old && old.kill(); S = new Scope(); game.S = S; game.ticks = []; game.acts = []; const D = LEVELS[n]; const slow = !cache[D.glb]; game.state = 'load'; if (slow || !again) { fade(1, .5); await sleep(game.auto ? 60 : 520); } game.busy = true; if (slow) { $('load').classList.remove('off'); $('load').querySelector('p').textContent = D.wait || '꿈을 갈아입는 중'; }
  A.stopAll(.8, ['music']); game.hold = true; game.fall = 0; game.rolling = false; const L = await level(n); if (game.L && game.L !== L) { scene.remove(game.L.root); } drop(D.glb);
  if (game.L !== L) scene.add(L.root); game.L = L; game.lv = n; save.at = n; save.ph = ph; keep(); view.inner.length = 0; T.visible = false; T.size = 1; T.sad = 0; T.lean = 0; T.lightK = 1; for (const k in kids) { kids[k].visible = false; if (kids[k].parent !== scene) scene.add(kids[k]); kids[k].scale.setScalar(1); kids[k].rotation.set(0, 0, 0); } Object.assign(P, { move: true, nodrow: false, force: null, drow: 0, lid: 0, closed: false, w0: false, safe: false, sunk: false, onBottom: false, air: 1, canClose: true, still: false, slowEye: 1.55, tired: 8.6, slow: 1, vx: 0, vz: 0, vy: 0, h: 1.52 }); A.muffle(false, false); game.danger = 0; G.waterOn.value = 0; G.waterY.value = -99; mirror.on = false; G.reflOn.value = 0; game.hideInMirror = [T.sh];
  lookReset({ expo: 1 }); show('big', false); hint(''); if (!again) sub(''); await D.setup(L, ph); cam.position.copy(P.pos).y += P.h; player(0); await view.r.compileAsync(scene, cam).catch(() => { }); frame(1 / 60, true); game.busy = false; $('load').classList.add('off'); show('hud'); show('touch', touch); game.state = 'play'; S.run(s => D.run(s, L, ph, again)); if (D.next) setTimeout(() => game.lv === n && level(D.next).catch(() => { }), 9000);
}
export const go = (n, ph = 0) => { const s = S; setTimeout(() => { if (S === s) enter(n, ph); }, 0); return new Promise(() => { }); };
export const phase = p => { save.ph = p; keep(); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- a page of the picture diary
export function read(i, fresh) { return new Promise(ok => { game.state = 'read'; unlock(); if (fresh && !save.pages.includes(i)) { save.pages.push(i); save.pages.sort((a, b) => a - b); keep(); } let k = save.pages.indexOf(i); const draw = () => { const g = PAGES[save.pages[k]]; $('page').querySelector('.pic').style.backgroundPosition = `${(g.d % 4) * 33.333}% ${(g.d / 4 | 0) * 50}%`; $('page').querySelector('.lines').textContent = g.t; $('pNo').textContent = `${save.pages[k] + 1} / ${PAGES.length}`; $('pPrev').disabled = k <= 0; $('pNext').disabled = k >= save.pages.length - 1; }; draw(); show('page'); A.play('paper', { v: .7 }); $('pClose').focus({ preventScroll: true }); $('pPrev').onclick = () => { k--; draw(); A.play('paper', { v: .5 }); }; $('pNext').onclick = () => { k++; draw(); A.play('paper', { v: .5 }); }; $('pClose').onclick = () => { show('page', false); game.readDone = null; if (game.menu) { game.state = 'menu'; } else { game.state = 'play'; lock(); } ok(); }; game.readDone = $('pClose').onclick; }); }

// ---------- input
let locked = false, noLock = false, everLocked = false, drag = null; const c = $('c');
// right after Esc a browser refuses to take the mouse back for a moment: once it has worked, a refusal is only "not yet"
let relock = 0; function refused() { if (!everLocked) { noLock = true; return; } clearTimeout(relock); relock = setTimeout(() => { if (!locked && (game.state === 'play' || game.state === 'load')) lock(); }, 1400); }
function lock() { if (touch || noLock || game.menu) return; try { const p = c.requestPointerLock(); p && p.catch && p.catch(refused); } catch { refused(); } }
function unlock() { game.quiet = true; if (document.pointerLockElement) document.exitPointerLock(); else game.quiet = false; }
addEventListener('pointerdown', () => { if (game.rolling && game.skipRoll) game.skipRoll(); }); document.addEventListener('pointerlockchange', () => { const l = document.pointerLockElement === c; if (locked && !l && game.state === 'play' && !game.quiet) pause(); game.quiet = false; locked = l; if (l) { everLocked = true; clearTimeout(relock); } }); document.addEventListener('pointerlockerror', refused);
const turn = (dx, dy, k) => { if (game.state !== 'play' || P.still) return; P.yaw -= dx * k * opt.sens; P.pitch = cl(P.pitch - dy * k * opt.sens, -1.45, 1.45); };
c.addEventListener('mousedown', e => { if (game.state !== 'play') return; if (!locked && !noLock) lock(); if (e.button === 2) { if (opt.toggle) tgl = !tgl; else key.eye = true; } if (e.button === 0) { if (locked) use(); else drag = { x: e.clientX, y: e.clientY, m: 0 }; } }); addEventListener('mouseup', e => { if (e.button === 2) key.eye = false; if (e.button === 0 && drag) { if (drag.m < 6 && noLock) use(); drag = null; } }); addEventListener('mousemove', e => { if (locked) turn(e.movementX, e.movementY, .0021); else if (drag) { turn(e.clientX - drag.x, e.clientY - drag.y, .0042); drag.m += Math.abs(e.clientX - drag.x) + Math.abs(e.clientY - drag.y); drag.x = e.clientX; drag.y = e.clientY; } }); addEventListener('contextmenu', e => e.preventDefault());
addEventListener('keydown', e => { if (/INPUT|SELECT/.test(e.target.tagName) && e.code !== 'Escape') return; if (game.rolling) { if (['Escape', 'KeyE', 'Enter', 'Space'].includes(e.code) && !e.repeat && game.skipRoll) game.skipRoll(); return; } if (e.code === 'Escape') { if (!$('set').hidden) return $('sOk').click(); if (game.state === 'play') pause(); else if (game.state === 'pause') resume(); else if (game.state === 'read') game.readDone(); return; } if (game.state === 'read' && (e.code === 'KeyE' || e.code === 'Space')) { if (!e.repeat) { e.preventDefault(); game.readDone(); } return; } if (game.state !== 'play') return; if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code)) e.preventDefault(); if (!e.repeat) { if (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'Enter') use(); if (e.code === 'Space' && opt.toggle) tgl = !tgl; } key[e.code] = true; }); addEventListener('keyup', e => { key[e.code] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; if (game.state === 'play' && !game.auto) pause(); }); document.addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'play' && !game.auto) pause(); });
{ // touch: left half walks, right half looks
  const tl = new Map(), st = $('stick'); c.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' || game.state !== 'play') return; const l = e.clientX < innerWidth * .42; tl.set(e.pointerId, { l, x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY }); c.setPointerCapture(e.pointerId); });
  c.addEventListener('pointermove', e => { const p = tl.get(e.pointerId); if (!p) return; if (p.l) { const dx = (e.clientX - p.ox) / 52, dy = (e.clientY - p.oy) / 52, l = Math.max(1, Math.hypot(dx, dy)); mv.x = dx / l; mv.y = dy / l; run = Math.hypot(dx, dy) > 1.5; st.firstElementChild.style.transform = `translate(${mv.x * 38}px,${mv.y * 38}px)`; } else { turn(e.clientX - p.x, e.clientY - p.y, .0052); p.x = e.clientX; p.y = e.clientY; } }); const up = e => { const p = tl.get(e.pointerId); if (!p) return; tl.delete(e.pointerId); if (p.l) { mv.x = mv.y = 0; run = false; st.firstElementChild.style.transform = ''; } }; c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
  const b = $('tEye'); b.addEventListener('pointerdown', e => { e.preventDefault(); if (opt.toggle) { tgl = !tgl; b.classList.toggle('on', tgl); } else { tEye = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch { } } }); const o = () => { if (!opt.toggle) { tEye = false; b.classList.remove('on'); } }; b.addEventListener('pointerup', o); b.addEventListener('pointercancel', o); $('tAct').addEventListener('pointerdown', e => { e.preventDefault(); use(); }); $('tPause').onclick = () => pause();
}
const padB = {}; function pad(dt) { const g = navigator.getGamepads && [...navigator.getGamepads()].find(p => p && p.connected); if (!g) return; const d = v => Math.abs(v) < .16 ? 0 : v, on = g.axes.some(a => Math.abs(a) > .3) || g.buttons.some(b => b.pressed); if (on) game.pad = true; if (!game.pad) return; mv.x = d(g.axes[0] || 0); mv.y = d(g.axes[1] || 0); turn(d(g.axes[2] || 0), d(g.axes[3] || 0), dt * 2.6); run = !!(g.buttons[10]?.pressed || g.buttons[4]?.pressed); key.eye = !!(g.buttons[7]?.pressed || g.buttons[6]?.pressed); const e = (i, f) => { const p = !!g.buttons[i]?.pressed; if (p && !padB[i]) f(); padB[i] = p; }; e(0, () => game.state === 'read' ? game.readDone() : use()); e(9, () => game.state === 'play' ? pause() : game.state === 'pause' && resume()); }

// ---------- menus
export function pause() { if (game.state !== 'play' || game.rolling) return; game.state = 'pause'; show('pause'); unlock(); A.c && A.c.suspend(); $('bRes').focus({ preventScroll: true }); }
function resume() { if (game.state !== 'pause') return; show('pause', false); show('set', false); A.c && A.c.resume(); game.state = 'play'; last = performance.now(); lock(); }
const ui = () => A.c && A.play('ui', { v: .4 }); $('bRes').onclick = resume; $('bBack').onclick = () => { show('pause', false); A.c && A.c.resume(); menu(); }; const openSet = () => { ui(); show('set'); $('sQ').focus(); }; $('bSet').onclick = $('bSet2').onclick = openSet; $('sOk').onclick = () => { show('set', false); };
$('set').querySelector('form').addEventListener('submit', e => e.preventDefault());
for (const [i, k, f] of [['sQ', 'q', quality], ['sM', 'master', v => A.setVol('master', v)], ['sB', 'music', v => A.setVol('music', v)], ['sV', 'voice', v => A.setVol('voice', v)], ['sL', 'sens'], ['sG', 'gamma'], ['sT', 'toggle', () => { tgl = false; $('tEye').classList.remove('on'); }], ['sF', 'calm'], ['sE', 'easy']]) { const e = $(i), b = e.type === 'checkbox'; if (b) e.checked = opt[k]; else e.value = opt[k]; e.addEventListener('input', () => { opt[k] = b ? e.checked : e.type === 'range' ? +e.value : e.value; store.set('opt', opt); f && f(opt[k]); }); }
const auto = { s: touch ? .8 : 1, a: 0, n: 0, lv: 0 }; function quality() { const q = opt.q; const p = { high: [1, 4, 1, .6], mid: [.8, 4, .6, .4], low: [.58, 0, .28, 0], auto: [auto.s, auto.s < .7 ? 0 : 4, auto.s < .8 ? .5 : 1, auto.s < .65 ? 0 : .5] }[q] || [1, 4, 1, .5]; Q.scale = p[0]; Q.msaa = p[1]; Q.grass = p[2]; Q.refl = p[3]; resize(); if (game.L && game.L.quality) game.L.quality(); }
function resize() { view.size(innerWidth, innerHeight); cam.fov = cam.aspect < 1 ? 84 : 70; cam.updateProjectionMatrix(); } addEventListener('resize', resize);
export async function menu() {
  S && S.kill(); S = null; game.dying = false; game.rolling = false; game.menu = true; P.still = false; unlock(); show('hud', false); show('touch', false); show('page', false); hint(''); sub(''); show('big', false); show('card', false); $('end').hidden = true; A.stopAll(1.2); fade(1, .6); await sleep(650); const L = await level('hub'); if (game.L && game.L !== L) scene.remove(game.L.root); drop('hub'); if (game.L !== L) scene.add(L.root); game.L = L; view.inner.length = 0; T.visible = false; for (const k in kids) kids[k].visible = false; mirror.on = false; G.reflOn.value = 0; G.waterOn.value = 0; G.waterY.value = -99; game.acts = []; game.ticks = []; Object.assign(P, { lid: 0, closed: false, drow: 0, sunk: false }); A.muffle(false, false); game.danger = 0; lookReset({}); LEVELS.hub.menu(L); game.state = 'menu'; game.menuT = 0; game.blink = { t: 9, n: 0, k: 0 }; $('load').classList.add('off'); show('title'); show('bCont', !!save.at); show('bBook', save.pages.length > 0); $('bNew').textContent = save.at ? '처음부터 자기' : '잠들기'; fade(0, 2.4); if (A.c) { A.loop('music', 'm_menu', .75, { bus: 'music' }); A.loop('wind', 'a_wind', .35); } }
const wake = () => A.start();
$('bNew').onclick = async () => { wake(); ui(); show('title', false); save.at = null; save.ph = 0; save.pages = []; keep(); A.loop('music', 'm_menu', .3, { bus: 'music' }); game.state = 'doc'; show('doc'); $('bDoc').focus({ preventScroll: true }); A.play('paper', { v: .7 }); };
$('bDoc').onclick = async () => { show('doc', false); game.menu = false; lock(); A.play('eyeclose', { v: .7 }); await intro(); }; $('bCont').onclick = () => { wake(); ui(); show('title', false); game.menu = false; lock(); A.stop('music'); enter(save.at, save.ph); };
$('bBook').onclick = () => { wake(); show('title', false); read(save.pages[0]).then(() => show('title')); };
async function intro() { game.state = 'load'; fade(1, .7, '#0a0608'); await sleep(900); await enter('hub1', 0); }
export function endRoll(html, secs) { return new Promise(ok => { const e = $('end'), d = e.firstElementChild; d.replaceChildren(...html); show(e); const h = d.offsetHeight + innerHeight; const an = d.animate([{ transform: 'translateY(0)' }, { transform: `translateY(-${h}px)` }], { duration: secs * 1000 / (game.speed || 1), easing: 'linear', fill: 'forwards' }); an.onfinish = () => { show(e, false); an.cancel(); game.skipRoll = null; ok(); }; const t0 = performance.now(); game.skipRoll = () => { if (performance.now() - t0 > 1500) an.finish(); }; }); }

// ---------- frame
let last = performance.now(); export const covers = [];
function frame(dt, force) {
  G.time.value = (game.vt = (game.vt || 0) + dt) % 3600; const st = game.state; game.dt = dt; if (st === 'play') { game.t += dt; S && S.tick(); game.sys && game.sys.tick(); } if (st === 'play' && !force || force) player(dt); if (st === 'play') { for (const h of game.ticks) if (!h.dead && !(h.s && h.s.dead)) h.f(dt); game.ticks = game.ticks.filter(h => !h.dead && !(h.s && h.s.dead)); game.acts = game.acts.filter(a => !a.dead && !a.s.dead); hud(dt); }
  if (st === 'menu' || st === 'doc' || (game.menu && st !== 'play')) LEVELS.hub.menuTick(game.L, dt, game);
  game.L && game.L.tick && game.L.tick(dt); for (const k in lt) lk[k] = lr[k] === 0 ? lt[k] : lerp(lk[k], lt[k], 1 - Math.exp(-dt * (lr[k] || 1.5)));
  // hands over the eyes
  game.cover = lerp(game.cover, game.coverT, 1 - Math.exp(-dt * 13)); covers.forEach((m, i) => { m.visible = game.cover > .02; const g = i ? 1 : -1, k = game.cover; m.position.set(g * lerp(.42, .030, k), lerp(-.12, .008, k) + Math.sin(game.t * 9 + i) * .0012, -.17); });
  const u = view.u; const lid = game.menu ? (game.lidM || 0) : P.lid; u.lid.value = ss(lid); u.close_.value = ss((lid - .72) / .28); u.sleepy.value = P.drow * P.drow; u.expo.value = lk.expo * opt.gamma * (P.sunk ? .8 : 1); u.sat.value = lk.sat; u.con.value = lk.con; u.vig.value = lk.vig + (game.danger || 0) * .25; u.bloom.value = lk.bloom; u.soft.value = lk.soft; u.grain.value = lk.grain; u.ca.value = lk.ca * (1 + (game.danger || 0) * 2.5); u.vhs.value = opt.calm ? 0 : lk.vhs; u.fade.value = cl(lk.fade * 1.02 - .01); u.flash.value = lk.flash; u.gain.value.set(lk.gr, lk.gg, lk.gb); u.lift.value.set(lk.lx, lk.ly, lk.lz); u.under.value = lerp(u.under.value, P.sunk ? 1 : 0, 1 - Math.exp(-dt * 12)); G.fogD.value = lk.fogD; G.fogC.value.setRGB(lk.fr, lk.fg, lk.fb); glowL.intensity = lk.glow; glowL.position.copy(cam.position).y -= .25;
  cam.updateMatrixWorld(); if (A.c && A.c.state === 'running') A.listener(cam.position, V3(0, 0, -1).applyQuaternion(cam.quaternion)); if (game.noRender) return; mirror.render(view, [...game.hideInMirror, ...covers]); view.render(game.vt, dt);
}
export const stats = { ms: 16, n: 0 }; function loop(now) {
  requestAnimationFrame(loop); if (game.manual) return; let dt = Math.min(.05, (now - last) / 1000); const raw = now - last; last = now; if (dt <= 0) return; pad(dt); if (game.state === 'pause') return; if (game.busy) return; if (game.L) { try { for (let i = 1; i < game.speed; i++) sim(dt); frame(dt); } catch (e) { console.error(e); fail(e.message); game.manual = true; } }
  if (raw < 200) { stats.ms = lerp(stats.ms, raw, .05); if (opt.q === 'auto' && (game.state === 'play' || game.state === 'menu') && !game.auto) { auto.n++; auto.a += raw; if (auto.n >= 90) { const m = auto.a / auto.n; auto.n = auto.a = 0; if (m > 24 && auto.s > .5) { auto.s = Math.max(.5, auto.s * (m > 40 ? .72 : .86)); quality(); auto.lv = 0; } } } }
}
function sim(dt) { game.t += dt; if (game.state !== 'play') return; S && S.tick(); game.sys && game.sys.tick(); player(dt); for (const h of game.ticks) if (!h.dead && !(h.s && h.s.dead)) h.f(dt); hud(dt); }
// ---------- boot
(async () => {
  try {
    prog.cb = f => { $('load').querySelector('b').style.width = f * 100 + '%'; }; quality();
    const [ln, , tg, kd] = await Promise.all([bytes('a/lines.json').then(b => JSON.parse(new TextDecoder().decode(b))), sky.load(), glb('tagger.glb'), glb('kids.glb'), document.fonts ? Promise.all(['40px Myung', '18px Batang', '18px Gaegu'].map(f => document.fonts.load(f, '눈').catch(() => { }))) : 0, self.__dev ? 0 : level('hub')]);
    LINES = ln; T = new Tagger(clone(tg), sky.t.day); T.visible = false; scene.add(T.root); scene.add(sky.dome); scene.add(cam);
    for (const o of [...kd.children]) { o.traverse(m => { if (m.isMesh) m.material = dynMat(m.material, { p: { side: THREE.DoubleSide } }); }); kids[o.name] = o; if (o.name !== 'cover') { scene.add(o); o.visible = false; } }
    for (const g of [-1, 1]) { const m = new THREE.Group(), h = kids.cover.clone(); h.scale.set(g < 0 ? .82 : -.82, .82, .82); if (g < 0) { h.position.set(.012, .002, 0); h.rotation.z = .13; } else { h.position.set(-.011, -.0125, .017); h.rotation.z = -.035; } m.add(h); // fingers interlace instead of meeting on a seam
      cam.add(m); covers.push(m); m.visible = false; } delete kids.cover;
    const hot = self.claude?.hot; hot?.snapshot?.(() => ({ at: save.at })); if (!self.__dev) await menu(); requestAnimationFrame(loop); window.dream = { game, P, T, save, enter, go, menu, frame, use, view, key, opt, LEVELS, G, sky, A, S: () => S, stats, sim, Q, quality, mirror, look, kids };
  } catch (e) { console.error(e); fail('불러오지 못했습니다: ' + e.message); }
})();
