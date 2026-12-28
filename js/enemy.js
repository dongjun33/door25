// The Guest: senses, path following, animation layering, jumpscare
import {THREE, E, v3, loadChar} from './engine.js';
import {pl, dist, floorZ, los, findPath, doors, door, setDoor, slide, roomOf} from './world.js';
import {sfx, sfx3, loop, A} from './audio.js';
export const en = {x: 0, y: 0, z: 0, l: 0, yaw: 0, st: 'off', v: 0, path: null, pi: 0, see: 0, last: null, t: 0, clip: '', bones: {}, jaw: 0, look: 1, tw: 0, grow: 0};
let mix, acts = {}, root; const HP = new THREE.Vector3(), Q = new THREE.Quaternion(), EU = new THREE.Euler();
export async function initEnemy() {
  const g = await loadChar('santa'); root = en.root = g.scene; root.scale.setScalar(1.13); mix = new THREE.AnimationMixer(root);
  for (const a of g.animations) { acts[a.name] = mix.clipAction(a); }
  root.traverse(o => { if (o.isBone || /^Bip01/.test(o.name)) en.bones[o.name] = o; if (o.name === 'antlers') { en.ant = o; o.visible = false; } if (o.isMesh && o.material.name === 's_head') en.face = o.material; });
}
export const show = v => { root.visible = v; };
export function play(n, ts = 1, f = .28) { const a = acts[n]; if (!a) return; a.timeScale = ts; if (en.clip === n) return; const o = acts[en.clip]; a.reset().setEffectiveWeight(1).play(); if (o) o.crossFadeTo(a, f, false); en.clip = n; }
export function put(x, y, l, yaw) { en.x = x; en.y = y; en.l = l; en.z = floorZ(l, x, y); if (yaw !== undefined) en.yaw = yaw; en.path = null; show(true); }
export const off = () => { en.st = 'off'; en.path = null; en.see = 0; E.chase = false; show(false); };
export const face = (x, y) => Math.atan2(x - en.x, -(y - en.y));
export function go(x, y, l, v, clip) { en.goal = {x, y, l}; en.path = findPath(en, en.goal, en.avoid); en.pi = 1; en.v = v; en.wclip = clip; return en.path; }
const PAT = [[-7, 1.9, 0], [-5.6, 3.2, 0], [-2.6, 2.2, 0], [-.6, -2.8, 0], [6.6, -2.6, 0], [7.6, 1.6, 0], [-.8, 1.6, 0], [-3.0, 3.9, 0]], PATU = [[-2.9, 2.6, 1], [-6.6, 2.0, 1], [-9.2, 2.6, 1]];
export function patrol(up) { en.st = 'patrol'; en.pat = up ? PAT.concat(PATU) : PAT; next(); }
function next() { let b = null; for (let i = 0; i < 6; i++) { const p = en.pat[Math.random() * en.pat.length | 0]; if (Math.hypot(p[0] - en.x, p[1] - en.y) > 2.2) { b = p; break; } } b ||= en.pat[0]; go(b[0], b[1], b[2], .90, 'limp'); }
// With `follow` it runs along the player's own trail, so it never cuts them off by taking the short way round.
function trail() { const T = en.trail; for (let i = T.length - 1; i >= 0; i--) { const c = T[i]; if (c.l === en.l && Math.hypot(c.x - en.x, c.y - en.y) < 1.1 && los(en.l, en.x, en.y, c.l, c.x, c.y)) { en.path = [{l: en.l, x: en.x, y: en.y}, ...T.slice(i), {l: pl.l, x: pl.x, y: pl.y}]; en.pi = 1; return; } } if (T[0]) { const e = {x: T[0].x, y: T[0].y, l: T[0].l}; go(e.x, e.y, e.l, en.v, 'run'); } }
export function chase(v = 3.2, follow = false) { if (en.st === 'chase') return; en.st = 'chase'; en.follow = follow; if (!follow) en.trail = []; en.cv = v; en.rep = 0; en.lost = 0; E.chase = true; sfx3('growl', v3(en.x, en.y, en.z + 1.6), 1); }
function step(dt) { // follow path
  if (!en.path || en.pi >= en.path.length) return true; const p = en.path[en.pi], dx = p.x - en.x, dy = p.y - en.y, d = Math.hypot(dx, dy);
  if (p.l !== en.l && d < .5) en.l = p.l; if (d < .16) { en.pi++; return en.pi >= en.path.length; }
  for (const D of doors) if (D.l === en.l && !D.open && Math.hypot(D.x - en.x, D.y - en.y) < .85) { const a = D.ax === 'y' ? (p.x - D.x) * (en.x - D.x) : (p.y - D.y) * (en.y - D.y); if (a < .02 || Math.hypot(D.x - p.x, D.y - p.y) < .5) { // closed door on the way
      if (D.locked && !en.breaker) { en.path = null; return true; } en.dt = (en.dt || 0) + dt; en.v0 = 0; play('knock', en.st === 'chase' ? 2.2 : .8); en.yaw += ang(face(D.x, D.y), en.yaw) * Math.min(1, dt * 8); if (en.dt > (en.nb || .25)) { en.nb = en.dt + .42; if (en.st === 'chase') { sfx3('bang' + (Math.random() * 3 | 0), v3(D.x, D.y, D.z + 1.1), 1); D.rattle = .3; } } if (en.dt > (en.st === 'chase' ? 1.55 : .9)) { en.dt = 0; en.nb = 0; D.locked = false; setDoor(D, true, en.st === 'chase'); } return false; } }
  en.dt = 0; en.nb = 0; const v = en.v; en.v0 = (en.v0 || 0) + (v - (en.v0 || 0)) * Math.min(1, dt * 5); const s = Math.min(d, en.v0 * dt); en.x += dx / d * s; en.y += dy / d * s; en.yaw += ang(Math.atan2(dx, -dy), en.yaw) * Math.min(1, dt * (en.st === 'chase' ? 9 : 5));
  play(en.wclip, en.wclip === 'run' ? en.v0 / 5.0 : en.wclip === 'limp' ? en.v0 / .80 : en.v0 / .92); return false;
}
export function crumb() { const T = en.trail ||= [], c = T[T.length - 1]; if (!c || c.l !== pl.l || Math.hypot(c.x - pl.x, c.y - pl.y) > .55) T.push({l: pl.l, x: pl.x, y: pl.y}); }
const ang = (a, b) => { const d = a - b; return Math.atan2(Math.sin(d), Math.cos(d)); };
export const dp = () => en.l === pl.l ? Math.hypot(en.x - pl.x, en.y - pl.y) : Math.hypot(en.x - pl.x, en.y - pl.y, 3.2);
export function canSee() {
  if (pl.hide) return 0; const d = dp(), R = pl.crouch ? 5.2 : pl.flash ? 10.5 : 7.8; if (d > R) return 0; const a = Math.abs(ang(face(pl.x, pl.y), en.yaw)); if (a > (d < 1.6 ? 2.4 : 1.05)) return 0; if (!los(en.l, en.x, en.y, pl.l, pl.x, pl.y)) return 0; return (1.25 - d / R) * (pl.crouch ? .55 : 1);
}
export function updateEnemy(dt, t, H) {
  if (en.st === 'off') return; const d = dp(); let arrived = false; const P = v3(en.x, en.y, en.z + 1);
  if (en.st === 'patrol' || en.st === 'investigate' || en.st === 'search') {
    if (!en.wait) { arrived = step(dt); if (arrived) { en.wait = en.st === 'patrol' ? 1.8 + Math.random() * 2.6 : 2.6; play(Math.random() < .5 ? 'look' : 'sway'); } } else { en.wait -= dt; if (en.wait <= 0) { en.wait = 0; if (en.st === 'search' && en.sn-- > 0) { const a = Math.random() * 6.28, r = 1.2 + Math.random() * 2.2; go(en.last.x + Math.cos(a) * r, en.last.y + Math.sin(a) * r, en.last.l, 1.27, 'walk') || (en.wait = .6); } else { if (en.st !== 'patrol') H.lost?.(); en.st = 'patrol'; next(); } } }
    const s = E.grace > 0 ? 0 : canSee(); en.see = Math.max(0, Math.min(1, en.see + (s > 0 ? dt * (.45 + s * 1.7) : -dt * .35))); if (en.see > .35 && s > 0) { en.last = {x: pl.x, y: pl.y, l: pl.l}; en.yaw += ang(face(pl.x, pl.y), en.yaw) * dt * 2; } if (en.see >= 1) { chase(2.8); H.spotted?.(); }
    if (!pl.hide && !(E.grace > 0) && pl.noise > 0 && d < pl.noise && en.st !== 'investigate') { en.st = 'investigate'; en.last = {x: pl.x, y: pl.y, l: pl.l}; en.wait = 0; go(pl.x, pl.y, pl.l, 1.27, 'walk'); H.heard?.(); }
    if (pl.hide && d < 2.6 && !(E.grace > 0)) H.nearHide?.(dt, d);
  } else if (en.st === 'chase') {
    en.rep -= dt; if (en.follow) crumb(); const vis = !pl.hide && los(en.l, en.x, en.y, pl.l, pl.x, pl.y); if (vis) { en.lost = 0; } else en.lost += dt;
    if (pl.hide) { if (en.hs === undefined) en.hs = en.lost < 1.1 && d < 6 ? 1 : 0; if (en.hs) { if (en.rep <= 0) { go(pl.hide.ax, pl.hide.ay, pl.hide.l, en.cv, 'run'); en.rep = .5; } if (Math.hypot(en.x - pl.hide.ax, en.y - pl.hide.ay) < 1.0) return H.caught(); } else { E.chase = false; en.hs = undefined; en.st = 'search'; en.sn = 3; en.last = {x: pl.hide.ax, y: pl.hide.ay, l: pl.hide.l}; en.wait = 0; go(pl.hide.ax, pl.hide.ay, pl.hide.l, 1.5, 'walk'); H.lostSight?.(); return; } }
    else { en.hs = undefined; if (en.rep <= 0) { en.rep = .35; en.last = {x: pl.x, y: pl.y, l: pl.l}; const near = vis && en.l === pl.l && d < 2.2; en.v = en.cv * (d > 14 ? 1.12 : 1); en.wclip = 'run'; if (en.follow && !vis && !en.dt) trail(); else if (!(en.follow && en.dt)) go(pl.x, pl.y, pl.l, en.cv * (d > 14 ? 1.12 : 1), 'run'); if (near && !en.path) en.path = [{l: en.l, x: en.x, y: en.y}, {l: pl.l, x: pl.x, y: pl.y}]; } if (en.lost > (en.relent ? 1e9 : 9) && d > 8) { E.chase = false; en.st = 'search'; en.sn = 3; en.wait = 0; go(en.last.x, en.last.y, en.last.l, 1.4, 'walk'); H.lostSight?.(); } }
    step(dt); if (!pl.hide && en.l === pl.l && d < .92 && vis) return H.caught();
  } else if (en.st === 'script') { if (step(dt) && en.done) { const f = en.done; en.done = null; f(); } }
  if (en.v0 > .1 && en.path) { en.ph = (en.ph || 0) + dt * (en.wclip === 'run' ? 3.5 : en.v0 * 1.35); if (en.ph > 1) { en.ph = 0; const occ = roomOf(en.l, en.x, en.y) !== E.room; sfx3('boot' + (Math.random() * 4 | 0), P, en.st === 'chase' ? 1.1 : .85, .92 + Math.random() * .12, 3.4, occ); if (d < 4 && !pl.hide) E.shake = Math.max(E.shake || 0, .10 * (1 - d / 5)); } }
  en.bt = (en.bt || 3) - dt; if (en.bt < 0) { en.bt = 7 + Math.random() * 9; if (en.st !== 'chase') sfx3(Math.random() < .4 ? 'hoho_far' : 'whisper', P, .7); }
}
export function animEnemy(dt, t) {
  if (!root.visible) return; const z = floorZ(en.l, en.x, en.y); en.z += (z - en.z) * Math.min(1, dt * 9); root.position.copy(v3(en.x, en.y, en.z)); root.rotation.y = en.yaw; mix.update(dt); const B = en.bones, e = E.cam.position;
  // head tracks the player, with occasional broken twitches
  HP.setFromMatrixPosition(root.matrixWorld); let y = ang(Math.atan2(e.x - root.position.x, e.z - root.position.z), en.yaw), d = Math.hypot(e.x - root.position.x, e.z - root.position.z), p = Math.atan2((en.z + 1.88) - e.y, d); const on = en.look && Math.abs(y) < 1.9 && d < 9 ? 1 : 0; en.lw = (en.lw || 0) + (on - (en.lw || 0)) * Math.min(1, dt * 3);
  en.tw -= dt; if (en.tw < 0) { en.tw = 2 + Math.random() * 5; en.tk = .35; en.ta = (Math.random() - .5) * 1.3; } en.tk = Math.max(0, (en.tk || 0) - dt); const k = en.tk > 0 ? Math.sin(t * 60) * .10 + en.ta * Math.min(1, en.tk * 5) : 0;
  const hd = B.Bip01_Head, nk = B.Bip01_Neck; if (hd) { hd.quaternion.multiply(Q.setFromEuler(EU.set(-Math.max(-1.25, Math.min(1.25, y)) * en.lw * .62, (en.tilt || .16) + k, Math.max(-.5, Math.min(.8, p)) * en.lw * .7))); nk.quaternion.multiply(Q.setFromEuler(EU.set(-Math.max(-1.1, Math.min(1.1, y)) * en.lw * .34, 0, 0))); }
  if (B.Bip01_MJaw) { const j = en.jaw + (en.st === 'chase' ? .28 + Math.sin(t * 9) * .07 : 0); B.Bip01_MJaw.quaternion.multiply(Q.setFromEuler(EU.set(0, 0, j))); }
  for (const n of ['Bip01_L_Hand', 'Bip01_R_Hand']) if (B[n]) B[n].scale.setScalar(1.16 + en.grow * .25); if (en.ant) en.ant.visible = en.grow > .02; if (en.ant && en.grow > 0) en.ant.scale.setScalar(1);
  if (en.face) en.face.emissiveIntensity = en.st === 'chase' || en.grow > 0 ? 1.7 : .55;
}
export function scareCam(t) { // hold the face right in front of the lens
  const B = en.bones.Bip01_Head; root.updateMatrixWorld(true); HP.setFromMatrixPosition(B.matrixWorld); const f = new THREE.Vector3(Math.sin(en.yaw), 0, Math.cos(en.yaw)); const c = E.cam; c.position.copy(HP).addScaledVector(f, .60 - Math.min(.16, t * .22)); c.position.y += .04; c.lookAt(HP.x, HP.y + .055, HP.z); c.rotation.z += Math.sin(t * 38) * .03 * (1 - t * .4); c.rotation.x += (Math.random() - .5) * .02;
}
