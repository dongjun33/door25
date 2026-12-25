// WebAudio: one-shots, positional sounds, crossfading loops
import {THREE, E} from './engine.js';
import {data, sounds} from './net.js';
export const A = {b: {}, loops: {}, vol: 1};
let raw = {};
export function readAudio() { for (const k of sounds()) raw[k.slice(0, -4)] = data(k).buffer; }
export async function startAudio() {
  if (A.c) { A.c.resume?.(); return; } const C = A.c = new (window.AudioContext || window.webkitAudioContext)(); A.m = C.createGain(); A.m.gain.value = A.vol; const k = C.createDynamicsCompressor(); k.threshold.value = -9; k.ratio.value = 5; A.m.connect(k).connect(C.destination); C.resume?.();
  await Promise.all(Object.keys(raw).map(async n => { try { A.b[n] = await C.decodeAudioData(raw[n].slice(0)); } catch (e) {} })); raw = {};
}
export function setVol(v) { A.vol = v; if (A.m) A.m.gain.value = v; }
export function sfx(n, g = 1, r = 1, when = 0) { const C = A.c, b = A.b[n]; if (!C || !b) return null; const s = C.createBufferSource(), q = C.createGain(); s.buffer = b; s.playbackRate.value = r; q.gain.value = g; s.connect(q).connect(A.m); s.start(C.currentTime + when); s.g = q; return s; }
const rel = new THREE.Vector3(), inv = new THREE.Quaternion();
export function sfx3(n, p, g = 1, r = 1, ref = 2.2, occ = 0) {
  const C = A.c, b = A.b[n]; if (!C || !b) return null; const s = C.createBufferSource(), q = C.createGain(), pn = C.createStereoPanner ? C.createStereoPanner() : null; s.buffer = b; s.playbackRate.value = r; rel.copy(p).sub(E.cam.position); const d = rel.length(); inv.copy(E.cam.quaternion).invert(); rel.applyQuaternion(inv); q.gain.value = g * Math.min(1, ref / Math.max(ref, d * 1.1)) ** 1.25; let o = s;
  const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = occ ? 700 : Math.max(900, 14000 / (1 + d * .55)); o = o.connect(f); if (pn) { pn.pan.value = Math.max(-.85, Math.min(.85, rel.x / Math.max(1, d))); o = o.connect(pn); } o.connect(q).connect(A.m); s.start(); return s;
}
export function loop(n, g, fade = 1.5, r = 1) { const C = A.c; if (!C || !A.b[n]) return; let L = A.loops[n]; if (!L) { if (!g) return; const s = C.createBufferSource(), q = C.createGain(); s.buffer = A.b[n]; s.loop = true; q.gain.value = 0; s.connect(q).connect(A.m); s.start(); L = A.loops[n] = {s, q, t: 0}; } L.s.playbackRate.value = r; if (Math.abs(L.t - g) > .004) { const x = C.currentTime; L.q.gain.cancelScheduledValues(x); L.q.gain.setValueAtTime(L.q.gain.value, x); L.q.gain.linearRampToValueAtTime(g, x + fade); L.t = g; if (!g) { const l = L; delete A.loops[n]; setTimeout(() => { try { l.s.stop(); } catch (e) {} }, fade * 1000 + 200); } } }
export function stopLoops(f = 1) { for (const n in A.loops) loop(n, 0, f); }
