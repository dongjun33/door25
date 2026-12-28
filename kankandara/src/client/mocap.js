// 사람 동작 기록(Microsoft Rocketbox, MIT)을 뼈대에 옮긴다. 속도에 맞는 걸음 두 개를 섞고 다리 길이에 맞춰 보폭을 잡는다.
import * as T from 'three'; import { lerp, clamp, smooth, damp } from '../core/math.js';
const D = await fetch(new URL('../../assets/mocap.json', import.meta.url)).then(r => r.ok ? r.json() : null).catch(() => null), qn = () => new T.Quaternion(), v3 = () => new T.Vector3(); const Q = qn(), Q2 = qn(), Y = qn(), A = v3(), B = v3(), C = v3();
if (D) { D.ix = Object.fromEntries(D.bones.map((b, i) => [b, i])); for (const k in D.clips) { const c = D.clips[k], b = atob(c.q), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); c.q = new Int16Array(u.buffer); c.sp = c.stride / c.dur; } }
// 걸음: 빠르기(다리 길이/초)와 동작. 빠른 걸음과 달리기는 섞으면 어색해서 좁은 틈에서 넘어간다
const G = [['stroll', .87], ['walk', 1.76], ['fast', 2.6], ['fast', 3.35], ['run', 3.95], ['dash', 7.6]];
export class Mocap {
  static ok = !!D;
  constructor(rig, leg, seed) { this.r = rig; this.L = leg; this.ph = seed % 1; this.ti = seed * 3.7; this.m = D.bones.map(qn); this.p = [0, 0, 0]; this.inv = D.bones.map(b => rig.b['Bip01_' + b]?.rq.clone().invert()); this.o = { foot: v3(), hand: v3(), pole: v3() }; this.s = 0; }
  add(c, u, w, first) { const n = c.n, f = ((u % 1) + 1) % 1 * n, i = Math.floor(f) % n, j = (i + 1) % n, k = f - Math.floor(f), N = D.bones.length; for (let b = 0; b < N; b++) { const a = (i * N + b) * 4, d = (j * N + b) * 4, q = c.q; let x = lerp(q[a], q[d], k), y = lerp(q[a + 1], q[d + 1], k), z = lerp(q[a + 2], q[d + 2], k), e = lerp(q[a + 3], q[d + 3], k); const m = this.m[b], s = (first || m.x * x + m.y * y + m.z * z + m.w * e >= 0 ? w : -w) / 32767; if (first) m.set(x * s, y * s, z * s, e * s); else { m.x += x * s; m.y += y * s; m.z += z * s; m.w += e * s; } } for (let a = 0; a < 3; a++) this.p[a] = (first ? 0 : this.p[a]) + w * lerp(c.p[i * 3 + a], c.p[j * 3 + a], k); }
  // v: 뼈대 기준 초속, go: 움직이는 정도(0~1)
  step(dt, v, go) { const s = v / this.L; let i = 0; while (i < G.length - 2 && s > G[i + 1][1]) i++; const k = clamp((s - G[i][1]) / (G[i + 1][1] - G[i][1])), a = D.clips[G[i][0]], b = D.clips[G[i + 1][0]], st = lerp(a.stride, b.stride, k); this.ph = (this.ph + v * dt / (st * this.L)) % 1; this.ti += dt; const I = D.clips.idle1; this.add(I, this.ti / I.dur, 1 - go, true); if (go > .001) { this.add(a, this.ph, go * (1 - k)); if (k > .001) this.add(b, this.ph, go * k); } for (let n = 0; n < this.m.length; n++) { this.m[n].normalize(); if (this.inv[n]) this.m[n].multiply(this.inv[n]); } }
  pel(H) { return A.set(this.p[0] * this.L, this.p[1] * this.L - H, this.p[2] * this.L); }
  // 부모의 지금 자세 위에 기록의 관절 각도를 얹는다
  base(b, w) { const e = this.r.b['Bip01_' + b], i = D.ix[b]; if (!e || i === undefined) return; this.r.get(e); if (e.par) { const j = D.ix[e.par.n.replace('Bip01_', '')]; Q.copy(j === undefined ? Y : this.m[j]).invert().multiply(this.m[i]); } else Q.copy(this.m[i]); if (w < 1) Q.slerp(Q2.identity(), 1 - w); e.d.multiply(Q); }
  // 기록 속의 방향 그대로. ch를 주면 지금 가슴에 맞춰 돌린다
  abs(b, ch) { const o = Q2.copy(this.m[D.ix[b]]); return ch ? o.premultiply(Q.copy(this.m[D.ix.Spine2]).invert()).premultiply(ch) : o; }
  chain(a, b, c, e, ch) { const r = this.r, p = v => 'Bip01_' + v, o1 = r.b[p(b)].off, o2 = r.b[p(c)].off; B.copy(o1).applyQuaternion(this.abs(a, ch)).add(e.p); C.copy(o2).applyQuaternion(this.abs(b, ch)).add(B); this.o.pole.copy(e.p).add(C).multiplyScalar(-.5).add(B); if (this.o.pole.lengthSq() < 1e-5) this.o.pole.set(0, 0, 1); this.o.pole.normalize(); return C; }
  leg(s, e) { this.o.foot.copy(this.chain(s + '_Thigh', s + '_Calf', s + '_Foot', e)); return this.o; }
  arm(s, e) { this.o.hand.copy(this.chain(s + '_UpperArm', s + '_Forearm', s + '_Hand', e, this.r.get('Bip01_Spine2').d)); return this.o; }
}
