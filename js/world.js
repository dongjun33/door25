// Collision field, doors, player controller, input
import {json, image} from './net.js';
import {THREE, E, v3, rooms, ROOMS, dynamic, isTouch} from './engine.js';
import {sfx, sfx3} from './audio.js';
export const N = {}; const TMP = new THREE.Vector3();
export async function initNav() {
  const m = json('nav.json'), im = await image('nav.png');
  Object.assign(N, m); const c = document.createElement('canvas'); c.width = m.nx; c.height = m.ny; const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(im, 0, 0); const d = g.getImageData(0, 0, m.nx, m.ny).data;
  N.f = [0, 1].map(l => { const a = new Float32Array(m.nx * m.ny); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + l] / 200; return a; }); buildGraph();
}
const cell = (l, i, j) => (i < 0 || j < 0 || i >= N.nx || j >= N.ny) ? 0 : N.f[l][j * N.nx + i];
export function dist(l, x, y) { const a = (x - N.x0) / N.s - .5, b = (y - N.y0) / N.s - .5, i = Math.floor(a), j = Math.floor(b), u = a - i, w = b - j; return (cell(l, i, j) * (1 - u) + cell(l, i + 1, j) * u) * (1 - w) + (cell(l, i, j + 1) * (1 - u) + cell(l, i + 1, j + 1) * u) * w; }
export function floorZ(l, x, y) { let z = null; for (const r of N.r) { if (r[0] !== l || x < r[1] - .03 || x > r[2] + .03 || y < r[3] - .03 || y > r[4] + .03) continue; if (r[5] === null) { z = r[6]; } else { const t = r[5] === 'y' ? (y - r[3]) / (r[4] - r[3]) : (x - r[1]) / (r[2] - r[1]); z = r[6] + (r[7] - r[6]) * Math.min(1, Math.max(0, t)); } break; } return z === null ? (l ? 3.56 : .03) : z; }
export function roomOf(l, x, y) {
  if (l === 1) return x < -4.2 ? 'bedroom' : 'hall';
  if (y > 9.4 || (y > 5.25 && x > -3.7 && x < -2.3) || (y > 3.48 && x > 6.8)) return 'cellar'; if (x < -4.2) return 'living'; if (x > 2.6) return 'kitchen'; return 'hall';
}
export const surf = (l, x, y) => { const r = roomOf(l, x, y); if (r === 'cellar') return (y < 9.4 && x < 0) || (x > 6.8 && y < 9.9) ? 'wood' : 'stone'; if (r === 'living' && x > -8.6 && x < -5.7 && y > 3.7 && y < 6.2) return 'carpet'; if (r === 'hall' && l === 0 && ((x > -2.4 && x < .2 && y > -.3 && y < 2.6) || (x > -1.45 && x < -.15 && y < -1.5))) return 'carpet'; if (r === 'bedroom' && x > -9.1 && x < -6.8 && y > 1 && y < 2.7) return 'carpet'; return 'wood'; };
// circle against distance field
export function slide(o, dx, dy, rad) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / .06)); for (let k = 0; k < n; k++) {
    let x = o.x + dx / n, y = o.y + dy / n;
    for (let q = 0; q < 4; q++) { const d = dist(o.l, x, y); if (d >= rad) break; const e = .06, gx = dist(o.l, x + e, y) - dist(o.l, x - e, y), gy = dist(o.l, x, y + e) - dist(o.l, x, y - e), g = Math.hypot(gx, gy); if (g < 1e-4) { x = o.x; y = o.y; break; } x += gx / g * (rad - d) * .9; y += gy / g * (rad - d) * .9; }
    if (dist(o.l, x, y) < rad * .55 && dist(o.l, x, y) <= dist(o.l, o.x, o.y)) { x = o.x; y = o.y; }
    for (const D of doors) if (D.l === o.l && !D.open) { const a = D.ax === 'y'; const c = a ? x : y, c0 = a ? o.x : o.y, p = a ? D.x : D.y, t = a ? y - D.y : x - D.x; if (Math.abs(t) < .62 && Math.abs(c - p) < rad + .04) { const s = Math.sign(c0 - p) || 1; if (a) x = p + s * (rad + .045); else y = p + s * (rad + .045); } }
    o.x = x; o.y = y;
    if (o.l === 0 && o.x > .70 && o.x < 2.36 && o.y > .75 && o.y < 1.2) o.l = 1; else if (o.l === 1 && o.x > .1 && o.y < .70 && o.y > 0) o.l = 0;
  }
}
export function los(l0, x0, y0, l1, x1, y1) {
  if (l0 !== l1) { // through the stairwell only
    if (roomOf(l0, x0, y0) !== 'hall' || roomOf(l1, x1, y1) !== 'hall') return false; const f = (l, x, y) => l ? x > -2.4 : (x > -1.8 && y > -.9 && y < 3.2); return f(l0, x0, y0) && f(l1, x1, y1);
  }
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / .1); let bad = 0; for (let i = 1; i < n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; if (dist(l0, x, y) < .012 && isWall(l0, x, y)) { if (++bad > 0) return false; } }
  for (const D of doors) if (D.l === l0 && !D.open) { const a = D.ax === 'y', p = a ? D.x : D.y, u0 = (a ? x0 : y0) - p, u1 = (a ? x1 : y1) - p; if (u0 * u1 < 0) { const t = u0 / (u0 - u1), w = a ? y0 + (y1 - y0) * t - D.y : x0 + (x1 - x0) * t - D.x; if (Math.abs(w) < .6) return false; } }
  return true;
}
const WALLS = [[0, -4.26, 1.85, -4.11, 7.8], [0, -4.26, -5, -4.11, .65], [0, 2.5, -5, 2.65, -3.4], [0, 2.5, -2.4, 2.65, 5.2], [0, -4.11, -1.07, -1.13, -.85], [0, 1.12, -1.07, 2.5, -.85], [0, -4.11, 5.18, -3.5, 5.33], [0, -2.5, 5.18, 3, 5.33], [0, 2.6, 3.4, 6.95, 3.6], [0, 7.93, 3.4, 8.7, 3.6], [0, -5.5, 9.4, -3.5, 9.62], [0, -2.5, 9.4, 1.5, 9.62], [0, 1.45, 9.6, 1.6, 10.4], [0, 1.45, 11.7, 1.6, 15], [0, -3.62, 5.3, -3.5, 9.6], [0, -2.5, 5.3, -2.38, 9.6], [0, 1.6, 10.2, 6.94, 10.4], [0, 6.8, 3.5, 6.94, 10.4], [0, .45, 1.4, .6, 5.2], [1, -4.26, 1.65, -4.11, 5.2], [1, -4.26, -1, -4.11, .75], [1, -10.44, 3, -10.4, 5]];
function isWall(l, x, y) { for (const w of WALLS) if (w[0] === l && x >= w[1] - .03 && x <= w[3] + .03 && y >= w[2] - .03 && y <= w[4] + .03) return true; return false; }
// ---------------------------------------------------------------- path graph
const G = {s: .2}; const STAIR = [[1.5, .80]];
function buildGraph() { G.nx = Math.floor(N.nx * N.s / G.s); G.ny = Math.floor(N.ny * N.s / G.s); G.c = [0, 1].map(l => { const a = new Float32Array(G.nx * G.ny); for (let j = 0; j < G.ny; j++) for (let i = 0; i < G.nx; i++) a[j * G.nx + i] = dist(l, N.x0 + (i + .5) * G.s, N.y0 + (j + .5) * G.s); return a; }); }
export function findPath(a, b, avoid) {
  const nx = G.nx, ny = G.ny, S = nx * ny, id = (l, x, y) => { let i = Math.floor((x - N.x0) / G.s), j = Math.floor((y - N.y0) / G.s), best = -1, bd = 1e9; for (let r = 0; r < 7 && best < 0; r++) for (let q = -r; q <= r; q++) for (let p = -r; p <= r; p++) { const u = i + p, v = j + q; if (u < 0 || v < 0 || u >= nx || v >= ny) continue; if (G.c[l][v * nx + u] > .24) { const d = p * p + q * q; if (d < bd) { bd = d; best = l * S + v * nx + u; } } } return best; };
  const s = id(a.l, a.x, a.y), t = id(b.l, b.x, b.y); if (s < 0 || t < 0) return null; const gs = new Float32Array(S * 2).fill(1e9), pr = new Int32Array(S * 2).fill(-1), done = new Uint8Array(S * 2), heap = []; const tx = t % S % nx, ty = Math.floor(t % S / nx);
  const H = k => { const q = k % S; return Math.hypot(q % nx - tx, Math.floor(q / nx) - ty) * (k >= S === t >= S ? 1 : .6); }, push = (k, f) => { let i = heap.length; heap.push([f, k]); while (i) { const p = i - 1 >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } }, pop = () => { const r = heap[0], e = heap.pop(); if (heap.length) { heap[0] = e; let i = 0; for (;;) { let m = i, l = 2 * i + 1; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; } } return r; };
  gs[s] = 0; push(s, H(s)); let it = 0; while (heap.length && it++ < 26000) {
    const [, k] = pop(); if (done[k]) continue; done[k] = 1; if (k === t) break; const l = k >= S ? 1 : 0, q = k % S, i = q % nx, j = Math.floor(q / nx);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const u = i + di, v = j + dj; if (u < 0 || v < 0 || u >= nx || v >= ny) continue; const c = G.c[l][v * nx + u]; if (c < .22) continue; const n = l * S + v * nx + u; if (done[n]) continue; let w = Math.hypot(di, dj) * (1 + Math.max(0, .5 - c) * 3); if (avoid) w += avoid(l, N.x0 + (u + .5) * G.s, N.y0 + (v + .5) * G.s); const g = gs[k] + w; if (g < gs[n]) { gs[n] = g; pr[n] = k; push(n, g + H(n)); } }
    const x = N.x0 + (i + .5) * G.s, y = N.y0 + (j + .5) * G.s; if (x > .8 && x < 2.2 && y > .45 && y < .8) { const n = (1 - l) * S + q; if (!done[n] && gs[k] + .1 < gs[n] && G.c[1 - l][q] > .1) { gs[n] = gs[k] + .1; pr[n] = k; push(n, gs[n] + H(n)); } }
  }
  if (!done[t]) return null; const p = []; for (let k = t; k >= 0; k = pr[k]) { const q = k % S; p.push({l: k >= S ? 1 : 0, x: N.x0 + (q % nx + .5) * G.s, y: N.y0 + (Math.floor(q / nx) + .5) * G.s}); } p.reverse();
  const o = [p[0]]; let c = 0; while (c < p.length - 1) { let e = Math.min(p.length - 1, c + 14); for (; e > c + 1; e--) { if (p[e].l !== p[c].l) continue; let ok = true; const A = p[c], B = p[e], n = Math.ceil(Math.hypot(B.x - A.x, B.y - A.y) / .1); for (let i = 1; i < n; i++) if (dist(A.l, A.x + (B.x - A.x) * i / n, A.y + (B.y - A.y) * i / n) < .30) { ok = false; break; } if (ok) break; } c = e; o.push(p[c]); } return o;
}
// ---------------------------------------------------------------- doors
export const doors = []; export const door = {};
const DD = [ // id, layer, x, y, z, axis, hinge side, swing, rooms
  ['living', 0, -4.19, 1.2, .035, 'y', 1, 1, 'hall', 'living'], ['kitchen', 0, 2.58, -2.9, .05, 'y', 1, -1, 'hall', 'kitchen'], ['bedroom', 1, -4.23, 1.2, 3.565, 'y', -1, 1, 'hall', 'bedroom'], ['cellar', 0, -3, 5.23, .035, 'x', 1, 1, 'hall', 'cellar'], ['tunnel', 0, 7.44, 3.45, .05, 'x', 1, -1, 'kitchen', 'cellar']];
export function initDoors(props) {
  for (const [id, l, x, y, z, ax, hs, sw, ra, rb] of DD) { const g = new THREE.Group(), m = props.door.clone(true); g.add(m); m.rotation.set(0, 0, 0); m.position.set(0, 0, 0); if (hs < 0) m.scale.set(1, 1, 1);
    const px = ax === 'x' ? x - hs * .43 : x, py = ax === 'y' ? y - hs * .43 : y; g.position.copy(v3(px, py, z)); const base = ax === 'x' ? (hs > 0 ? 0 : Math.PI) : (hs > 0 ? Math.PI / 2 : -Math.PI / 2); g.rotation.y = base; E.scene.add(g); dynamic(g); g.userData.lift = 1.1;
    const D = {id, l, x, y, z, ax, g, base, sw, a: 0, open: false, locked: false, ra, rb, vis: 0}; doors.push(D); door[id] = D; }
}
export function setDoor(D, open, loud) { if (D.open === open) return; D.open = open; const p = v3(D.x, D.y, D.z + 1); sfx3(open ? 'door_open' : loud ? 'door_slam' : 'door_close', p, open ? .7 : 1); if (loud) E.shake = .5; }
export function updateDoors(dt) { for (const D of doors) { const t = D.open ? 1.62 * D.sw : 0; const sp = D.open ? 3.2 : 7; D.a += (t - D.a) * Math.min(1, dt * sp); if (D.rattle > 0) { D.rattle -= dt; D.g.rotation.y = D.base + D.a + Math.sin(D.rattle * 70) * .012; } else D.g.rotation.y = D.base + D.a; } }
export function updateVisibility() {
  const r = roomOf(pl.l, pl.x, pl.y), v = {[r]: 1}; E.room = r; for (const D of doors) if (D.open || Math.abs(D.a) > .02) { if (v[D.ra] === 1) v[D.rb] ||= 2; else if (v[D.rb] === 1) v[D.ra] ||= 2; }
  if (E.forceVis) for (const n of E.forceVis) v[n] = 1; for (const n of ROOMS) rooms[n].g.visible = !!v[n]; for (const D of doors) D.g.visible = !!(v[D.ra] || v[D.rb]);
}
// ---------------------------------------------------------------- input + player
export const pl = {x: -7.0, y: 2.4, l: 1, yaw: 0, pitch: 0, h: 1.34, st: 1, crouch: false, on: false, noise: 0, flash: false, hasFlash: false, bob: 0, vx: 0, vy: 0, z: 3.56, hide: null, steps: 0};
export const keys = {}; export const inp = {mx: 0, my: 0, run: false, lx: 0, ly: 0, sens: 1};
export const lookAt = (x, y, z) => { const e = E.cam.position; const d = TMP.copy(v3(x, y, z)).sub(e); pl.yaw = Math.atan2(-d.x, -d.z); pl.pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)); };
export function movePlayer(dt) {
  const can = pl.on && !pl.hide; let mx = 0, my = 0; if (can) { mx = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0) + inp.mx; my = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0) + inp.my; }
  const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
  let run = can && m > .3 && my > -.2 && (keys.ShiftLeft || keys.ShiftRight || inp.run) && !pl.crouch && !pl.tired; if (run) { pl.st -= dt / (E.chase ? 11 : 6.5); if (pl.st <= 0) { pl.st = 0; pl.tired = true; } } else { pl.st = Math.min(1, pl.st + dt / 5.5); if (pl.st > .32) pl.tired = false; } pl.run = run;
  const sp = pl.crouch ? 1.05 : run ? 3.75 : 2.0, s = Math.sin(pl.yaw), c = Math.cos(pl.yaw), tx = (mx * c - my * s) * sp, tz = (-mx * s - my * c) * sp, k = Math.min(1, dt * 9); pl.vx += (tx - pl.vx) * k; pl.vy += (-tz - pl.vy) * k;
  const ox = pl.x, oy = pl.y; if (can) slide(pl, pl.vx * dt, pl.vy * dt, .235); const mv = Math.hypot(pl.x - ox, pl.y - oy) / Math.max(dt, 1e-4);
  const z = floorZ(pl.l, pl.x, pl.y); pl.z += (z - pl.z) * Math.min(1, dt * 12); const H = pl.crouch ? .72 : 1.34; pl.h += (H - pl.h) * Math.min(1, dt * 8);
  const pb = pl.bob; if (mv > .3) pl.bob += dt * mv * (run ? 1.55 : 2.05); if (Math.floor(pb / Math.PI) !== Math.floor(pl.bob / Math.PI)) { const q = surf(pl.l, pl.x, pl.y), n = q === 'wood' ? 5 : 4; sfx(`step_${q}${Math.random() * n | 0}`, pl.crouch ? .10 : run ? .62 : .30, .9 + Math.random() * .2); if (q === 'wood' && Math.random() < .10 && !pl.crouch) { sfx('creak' + (Math.random() * 3 | 0), .20); pl.noise = Math.max(pl.noise, 4.5); } }
  pl.noise = Math.max(pl.noise - dt * 6, mv < .3 ? 0 : pl.crouch ? 0 : run ? 7.5 : 2.6); pl.moving = mv;
}
const camP = new THREE.Vector3(), qF = new THREE.Quaternion(), dirF = new THREE.Vector3();
export function placeCamera(dt, t) {
  const c = E.cam, a = Math.min(1, pl.moving || 0) * (pl.hide ? 0 : 1), bx = Math.sin(pl.bob) * .018 * a * (pl.run ? 1.8 : 1), by = -Math.abs(Math.cos(pl.bob)) * .028 * a * (pl.run ? 1.7 : 1) + Math.sin(t * 1.4) * .004;
  if (E.cine) return; if (pl.hide) { const h = pl.hide; camP.copy(v3(h.x, h.y, h.z)); c.position.lerp(camP, Math.min(1, dt * 7)); }
  else { const s = Math.sin(pl.yaw), k = Math.cos(pl.yaw); c.position.set(pl.x + bx * k, pl.z + pl.h + by, -pl.y - bx * s); }
  E.shake = Math.max(0, (E.shake || 0) - dt * 1.6); const q = E.shake * .03; c.rotation.set(pl.pitch + (Math.random() - .5) * q, pl.yaw + (Math.random() - .5) * q, bx * .35 + (Math.random() - .5) * q);
}
export function placeFlash(dt, t) {
  const L = E.flash, c = E.cam; c.getWorldDirection(dirF); if (!E.fd) E.fd = dirF.clone(); E.fd.lerp(dirF, Math.min(1, dt * 11)).normalize(); const right = TMP.set(1, 0, 0).applyQuaternion(c.quaternion);
  L.position.copy(c.position).addScaledVector(right, .13); L.position.y -= .13; L.target.position.copy(L.position).addScaledVector(E.fd, 4); L.target.updateMatrixWorld(); let I = pl.flash ? 44 : 0; const f = E.flicker || 0; if (f > 0 && Math.sin(t * 47) + Math.sin(t * 31.7) > 1.1 - f * 1.6) I *= .08; L.intensity += (I - L.intensity) * Math.min(1, dt * 26); L.shadow.autoUpdate = L.intensity > .3;
}
export function bindInput(canvas, ui) {
  const lock = () => { try { const p = canvas.requestPointerLock?.({unadjustedMovement: false}); p?.catch?.(() => {}); } catch (e) { try { canvas.requestPointerLock(); } catch (e) {} } }; E.lock = () => { if (!isTouch) lock(); };
  addEventListener('keydown', e => { if (e.repeat) return; keys[e.code] = 1; ui.key(e.code, e); if (/^(Space|Arrow|Tab)/.test(e.code)) e.preventDefault(); }); addEventListener('keyup', e => { keys[e.code] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; inp.mx = inp.my = 0; });
  const turn = (dx, dy, k) => { if ((!pl.on && !pl.hide) || E.cine) return; pl.yaw -= dx * k * inp.sens; pl.pitch = Math.max(-1.35, Math.min(1.35, pl.pitch - dy * k * inp.sens)); if (pl.hide) { const h = pl.hide; let d = pl.yaw - h.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); pl.yaw = h.yaw + Math.max(-.75, Math.min(.75, d)); pl.pitch = Math.max(-.5, Math.min(.5, pl.pitch)); } };
  addEventListener('mousemove', e => { if (document.pointerLockElement === canvas) turn(Math.max(-150, Math.min(150, e.movementX)), Math.max(-150, Math.min(150, e.movementY)), .0021); else if (E.drag) { turn(e.clientX - E.drag[0], e.clientY - E.drag[1], .0036); E.drag = [e.clientX, e.clientY]; } });
  canvas.addEventListener('mousedown', e => { if (isTouch) return; if (document.pointerLockElement !== canvas) { E.drag = [e.clientX, e.clientY]; if (pl.on || pl.hide) lock(); } else if (e.button === 0) ui.key('KeyE'); }); addEventListener('mouseup', () => { E.drag = null; });
  // touch: left stick, right look
  let L = null, R = null; const st = document.getElementById('stick'), kn = document.getElementById('knob');
  canvas.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) { if (t.clientX < innerWidth * .42 && !L) { L = {id: t.identifier, x: t.clientX, y: t.clientY}; st.style.transform = `translate(${t.clientX - 60}px,${t.clientY - 60}px)`; st.classList.add('on'); } else if (!R) R = {id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now(), m: 0}; } }, {passive: false});
  canvas.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { if (L && t.identifier === L.id) { let dx = t.clientX - L.x, dy = t.clientY - L.y; const d = Math.hypot(dx, dy), m = 52; if (d > m) { dx *= m / d; dy *= m / d; } kn.style.transform = `translate(${dx}px,${dy}px)`; inp.mx = dx / m; inp.my = -dy / m; inp.run = d > m * 1.25; st.classList.toggle('run', inp.run); } else if (R && t.identifier === R.id) { const dx = t.clientX - R.x, dy = t.clientY - R.y; R.m += Math.abs(dx) + Math.abs(dy); turn(dx, dy, .0062); R.x = t.clientX; R.y = t.clientY; } } }, {passive: false});
  const end = e => { for (const t of e.changedTouches) { if (L && t.identifier === L.id) { L = null; inp.mx = inp.my = 0; inp.run = false; st.classList.remove('on', 'run'); kn.style.transform = ''; } else if (R && t.identifier === R.id) { if (R.m < 9 && performance.now() - R.t < 260) ui.key('KeyE'); R = null; } } }; canvas.addEventListener('touchend', end); canvas.addEventListener('touchcancel', end);
}
