// 예고편 촬영: 게임 장면을 한 프레임씩 똑같은 간격으로 움직여 찍는다. 판정은 멈춰 두고 자리와 카메라만 여기서 정한다.
import * as T from 'three'; import { U } from '../../src/client/gfx.js'; import { MOOD, setMood } from '../../src/client/mood.js'; import { lerp, smooth, clamp } from '../../src/core/math.js';
const v3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), PI = Math.PI, FPS = 24; const K = window.KKN, g = K.game, V = K.V, W = g.W, S = g.S, kk = g.kk;
const gy = (x, z) => W.ground(x, z), tr = z => { const L = W.map.trail; for (let i = 0; i + 1 < L.length; i++) if (z <= L[i][1] && z >= L[i + 1][1]) return [lerp(L[i + 1][0], L[i][0], (z - L[i + 1][1]) / (L[i][1] - L[i + 1][1])), z]; return [L[z > L[0][1] ? 0 : L.length - 1][0], z]; }, sm = (a, b, t) => smooth(a, b, t), mix = (a, b, t) => a.map((q, i) => lerp(q, b[i], t));
const yaw = (dx, dz) => Math.atan2(-dx, -dz), dir = (a, b) => yaw(b[0] - a[0], b[1] - a[1]);
// ── 판 하나: 사람 셋, 카메라를 대신하는 네 번째, 괴물 ──
let base, st, cur; const oFrame = g.frame.bind(g);
const P = o => ({ x: 0, z: 0, yaw: 0, pitch: 0, spd: 0, ck: -1, state: 'free', side: 'in', tele: 0, hidden: 0, light: 0, sticks: 0, arm: 0, human: 0, ...o });
function reset(ph) { base = structuredClone(g.ss.last); base.sn = -1; base.c2 = 0; base.ph = ph; base.sub = ''; st = { s: base, P: [P({ hidden: 1 }), P({ hidden: 1 }), P({ hidden: 1 }), P({ hidden: 1 })], m: null }; g.me = 3; g.b.v = 0; g.b.pitch = 0; g.held = null; g.boxOn = false; g.boxLook = false; g.shk = 0; g.mst = ''; g.kk.mode = 0; g.cuts.cur = null; g.cuts.act = {}; g.cuts.sh = null; g.pt.fill(null); g.light = false; g.auto = null; g.pz = 0; g.gd = 0; g.near = 99; Object.assign(V.P, { red: 0, blur: 0, cold: 0, eyes: 0, dim: 0 }); g.fade = g.fadeTo = 1; S.lidK = 0; if (g.kk.tm) g.kk.tm.visible = false; U.uShk.value.forEach(q => q.w = 0); V.scene.children.forEach(o => { if (o.userData.trailer) V.scene.remove(o); }); post = null; }
let post = null, cam = null, FV = 40; Object.defineProperty(g, 'fv', { get: () => FV, set() { }, configurable: true });
function step(dt, t, draw) { g.t += dt; cur.tick?.(t, dt); g.s = st.s; g.sm = st; g.rt = st.s.T; const c = cam(t); g.b.x = c.p.x; g.b.z = c.p.z; g.b.yaw = yaw(c.l.x - c.p.x, c.l.z - c.p.z); g.photo = q => { q.position.copy(c.p); q.up.set(Math.sin(c.r || 0), Math.cos(c.r || 0), 0); q.lookAt(c.l); q.near = c.near || .06; }; FV = c.fov || 40; g.nr = !draw; g.world(dt, st); post?.(t, dt); g.view(dt, st); V.P.fade = c.fade ?? 1; V.P.dim = 0; V.P.vig = c.vig ?? V.P.vig; if (draw) V.render(g.t % 3600); }
const scene = (kind, m, x) => { g.sceneKind = ''; g.scene(kind, m); if (x) setMood(V, S, m, x); S.sunC = 0; V.sunC.set(1e9, 0, 0); };
// 손에 쥔 카메라의 작은 흔들림
const hand = (t, a = 1) => v3(Math.sin(t * 1.1) * .012 + Math.sin(t * 2.7 + 1) * .005, Math.sin(t * 1.4 + 2) * .010 + Math.sin(t * 3.1) * .004, 0).multiplyScalar(a);
const sway = (t, p, l, o = {}) => ({ p: p.clone().add(hand(t, o.k ?? 1)), l: l.clone().add(hand(t * .83 + 4, (o.k ?? 1) * 1.6)), ...o });
const walk = (i, z0, dx, sp, o = {}) => { const p = st.P[i]; Object.assign(p, { hidden: 0, light: 1, side: 'out', ...o }); p.go = (t) => { const z = z0 - sp * t, a = tr(z), b = tr(z - 1); p.x = a[0] + dx; p.z = z; p.yaw = yaw(b[0] - a[0], -1); p.spd = sp; }; p.go(0); return p; };
export const SHOTS = {};
const def = (id, dur, set, o = {}) => SHOTS[id] = { dur, set, pre: 1.2, ...o };
export { T, U, MOOD, setMood, lerp, smooth, clamp, v3, PI, FPS, K, g, V, W, S, kk, gy, tr, sm, mix, yaw, dir, P, scene, hand, sway, walk, def, st };
export const cx = { get st() { return st; }, set cam(f) { cam = f; }, set post(f) { post = f; }, set tick(f) { cur.tick = f; }, reset, step, oFrame };
export function start(w, h) { g.frame = () => { }; K.noRender = true; V.auto = 1; V.q.max = 1; V.q.px = 1; g.ui.hud.hidden = true; document.querySelector('#ui').style.display = 'none'; V.resize(w, h); }
export function begin(id) { const s = SHOTS[id]; reset(s.ph || 'trail'); cur = { tick: null }; s.set(); s.t = -s.pre; const n = Math.round(s.pre * FPS); for (let i = 0; i < n; i++) { step(1 / FPS, Math.min(0, s.t), false); s.t += 1 / FPS; } s.t = 0; return Math.round(s.dur * FPS); }
export function frame(id, q = .93, draw = true) { const s = SHOTS[id]; step(1 / FPS, s.t, draw); s.t += 1 / FPS; return draw ? V.r.domElement.toDataURL('image/jpeg', q) : null; }
