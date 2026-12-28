// 술래: a rig posed entirely in code. Every joint is solved in model space from the rest pose.
import * as THREE from 'three';
import { V3, dynMat, blob } from './world.js';
const QI = () => new THREE.Quaternion(), UP = V3(0, 1, 0), X = V3(1, 0, 0), Z = V3(0, 0, 1);
const cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ss = x => { x = cl(x); return x * x * (3 - 2 * x); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const ax = (x, y, z) => QI().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
export const angd = (a, b) => { let d = (b - a) % 6.28318531; if (d > Math.PI) d -= 6.28318531; if (d < -Math.PI) d += 6.28318531; return d; };
function basis(F0, T0, F1, T1) { // rotation carrying one finger/thumb frame to another
  const m = (F, T) => { const f = F.clone().normalize(), n = V3().crossVectors(f, T).normalize(), t = V3().crossVectors(n, f); return new THREE.Matrix4().makeBasis(f, t, n); }; return QI().setFromRotationMatrix(m(F1, T1).multiply(m(F0, T0).transpose()));
}
export function skyFace(skyTex, k = 1.6) {
  return new THREE.ShaderMaterial({ uniforms: { t: { value: skyTex }, k: { value: k }, time: { value: 0 }, open: { value: 1 } }, side: THREE.DoubleSide,
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 w,n;void main(){vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position;
#include <skinning_vertex>
vec4 p=modelMatrix*vec4(transformed,1.);w=p.xyz;n=normalize(mat3(modelMatrix)*objectNormal);gl_Position=projectionMatrix*viewMatrix*p;}`,
    fragmentShader: `varying vec3 w,n;uniform sampler2D t;uniform float k,time,open;void main(){vec3 v=normalize(w-cameraPosition);float r=abs(dot(normalize(n),-v));v.y=v.y*.75+.20;v=normalize(v);float a=atan(v.x,-v.z)/6.2831853+.31+time*.0035;vec2 u=vec2(fract(a),.5-asin(v.y)/3.14159);vec3 c=textureLod(t,u,1.5).rgb*k;c*=mix(.35,1.05,smoothstep(.05,.55,r))*open;gl_FragColor=vec4(c,1.);}` });
}
export class Tagger {
  constructor(gltf, skyTex) {
    this.root = new THREE.Group(); this.m = gltf; this.root.add(gltf); gltf.updateMatrixWorld(true); this.B = {}; const inv = gltf.matrixWorld.clone().invert();
    gltf.traverse(o => { if (o.isBone) { const w = inv.clone().multiply(o.matrixWorld), p = V3(), q = QI(); w.decompose(p, q, V3()); this.B[o.name] = { o, p, q, D: QI(), P: p.clone() }; } });
    for (const k in this.B) { const b = this.B[k]; b.par = b.o.parent && this.B[b.o.parent.name]; b.lp = b.o.position.clone(); }
    this.face = skyFace(skyTex); const mats = {}; this.mats = [];
    gltf.traverse(o => { if (!o.isMesh) return; o.frustumCulled = false; const n = o.material.name; o.material = mats[n] ||= n === 'facesky' ? this.face : dynMat(o.material, { p: n === 'skin' ? { roughness: .42 } : n === 'strand' || n === 'hair' ? { roughness: .55, side: THREE.DoubleSide } : { side: THREE.DoubleSide }, env: 1, key: 'tg' }); if (n !== 'facesky' && !this.mats.includes(o.material)) this.mats.push(o.material); });
    this.light = new THREE.PointLight(0x9cc8ff, 0, 7, 1.6); this.light.position.set(0, 2.5, .5); this.root.add(this.light); this.sh = blob(.62, .55); this.sh.position.y = .015; this.root.add(this.sh); this.sh.userData.noInner = 1;
    this.pos = V3(); this.yaw = 0; this.cover = 1; this.coverT = 1; this.reach = 0; this.reachT = 0; this.ph = 0; this.sp = 0; this.t = Math.random() * 9; this.look = V3(); this.lookK = 0; this.lookKT = 0; this.hang = 0; this.lean = 0; this.size = 1; this.sad = 0; this.tw = 0; this.moveBlend = 0; this.onstep = null; this.scan = 0;
    this.hT = {}; for (const s of ['L', 'R']) { const g = s === 'L' ? 1 : -1; this.hT[s] = { g }; }
  }
  get visible() { return this.root.visible; } set visible(v) { this.root.visible = v; }
  setD(n, q) { const b = this.B[n]; b.D.copy(q); return b; }
  fk(n) { const b = this.B[n], a = b.par; if (a) b.P.copy(b.p).sub(a.p).applyQuaternion(a.D).add(a.P); return b; }
  aim(n, child, dir, base) { const b = this.B[n], r = this.B[child].p.clone().sub(b.p).normalize().applyQuaternion(base); b.D.copy(QI().setFromUnitVectors(r, dir)).multiply(base); }
  limb(a, b, c, target, pole, base) {
    const A = this.fk(a), L1 = this.B[b].p.distanceTo(A.p), L2 = this.B[c].p.distanceTo(this.B[b].p); const d = V3().copy(target).sub(A.P); let l = cl(d.length(), .12, (L1 + L2) * .9985); d.normalize(); const k = (L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), an = Math.acos(cl(k, -1, 1)); const n = V3().copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const e = d.clone().multiplyScalar(Math.cos(an)).addScaledVector(n, Math.sin(an));
    this.aim(a, b, e, base); const E = this.fk(b); const f = V3().copy(A.P).addScaledVector(d, l).sub(E.P).normalize(); this.aim(b, c, f, this.B[a].D); return this.fk(c);
  }
  update(dt, speed = 0) {
    this.t += dt; const t = this.t; this.face.uniforms.time.value = t; this.sp = damp(this.sp, speed, 7, dt); this.cover = damp(this.cover, this.coverT, 5.5, dt); this.reach = damp(this.reach, this.reachT, 5, dt); this.lookK = damp(this.lookK, this.lookKT, 4, dt); const mv = this.moveBlend = damp(this.moveBlend, this.sp > .15 ? 1 : 0, 6, dt);
    const S = this.size, stride = cl(.75 + this.sp * .30, .8, 1.9) * S; const p0 = this.ph; this.ph += this.sp * dt / stride; if (Math.floor(p0 * 2) !== Math.floor(this.ph * 2) && this.sp > .2) this.onstep && this.onstep();
    if (Math.random() < dt * .55) this.tw = 1; this.tw = Math.max(0, this.tw - dt * 5); const tw = this.tw * this.tw * Math.sin(t * 60);
    const w = this.ph * 6.28318, run = ss((this.sp - 1.8) / 1.6), br = Math.sin(t * 1.35) * .5 + .5, B = this.B, c = this.cover, r = this.reach, sad = this.sad;
    // trunk
    const bob = -Math.abs(Math.sin(w)) * .035 * mv - .035 - run * .10 - sad * .02; B.hips.P.copy(B.hips.p).add(V3(Math.sin(w) * .035 * mv, bob, -run * .06)); this.setD('hips', ax(run * .16 + .03, Math.sin(w) * .10 * mv, Math.cos(w) * .03 * mv));
    const lean = .06 + run * .28 + this.lean + sad * .24 + c * .06; const q1 = B.hips.D.clone().multiply(ax(lean * .5, -Math.sin(w) * .10 * mv, Math.sin(t * .7) * .015)); this.setD('spine', q1); this.fk('spine'); const q2 = q1.clone().multiply(ax(lean * .5 + br * .015, -Math.sin(w) * .08 * mv, tw * .02)); this.setD('chest', q2); this.fk('chest');
    // head: counts bowed, scans, or tracks a target with a tilt
    let hy = Math.sin(t * .9) * .55 * this.scan * (1 - c), hx = .05 + c * .20 + sad * .25 - run * .30, hz = .10 * Math.sin(t * .41) * (1 - c) + tw * .10;
    if (this.lookK > .01) { const v = this.look.clone().sub(this.pos); const y = cl(angd(this.yaw, Math.atan2(v.x, v.z)), -1.5, 1.5), d = Math.hypot(v.x, v.z), p = cl(Math.atan2(2.5 * S - v.y, d), -.3, 1.1); hy += (y - hy) * this.lookK; hx += (p - lean * .7 - hx) * this.lookK; hz += (.30 - hz) * this.lookK * .8; }
    this.setD('neck', q2.clone().multiply(ax(hx * .4, hy * .4, hz * .4))); this.fk('neck'); this.setD('head', q2.clone().multiply(ax(hx, hy, hz))); this.fk('head');
    // legs
    for (const [s, g] of [['L', 1], ['R', -1]]) {
      const p = ((this.ph + (g > 0 ? 0 : .5)) % 1 + 1) % 1, st = .60 - run * .14; let z, y = 0, pt = 0; if (p < st) z = (.5 - p / st) * stride * st / S; else { const u = (p - st) / (1 - st); z = (-.5 + ss(u)) * stride * st / S; y = Math.sin(u * Math.PI) * (.10 + run * .20); pt = (1 - u) * .9 * Math.sin(u * 3.14) + run * .3; }
      const tg = V3(g * (.095 + .02 * (1 - mv)), .085 + y * mv, -.02 + z * mv + (1 - mv) * (g > 0 ? .06 : -.05)); this.fk('thigh' + s); this.limb('thigh' + s, 'shin' + s, 'foot' + s, tg, V3(g * .08, 0, 1), B.hips.D); this.setD('foot' + s, ax(pt * mv, g * .12, 0));
    }
    // arms: hanging / covering the face / reaching
    const H = B.head, hq = H.D;
    for (const s of ['L', 'R']) {
      const g = s === 'L' ? 1 : -1; this.setD('clav' + s, q2.clone().multiply(ax(0, 0, g * (c * .16 + r * .06)))); const C = this.fk('clav' + s); C.P; const A = this.fk('uarm' + s);
      const sw = Math.sin(w + (g > 0 ? Math.PI : 0)) * mv; const W1 = A.P.clone().add(V3(g * (.13 + br * .01), -1.36, .08 + sw * .28 + sad * .12)); const F1 = V3(-g * .04, -1, .10 + sw * .15), T1 = V3(-g * .25, .05, 1);
      const o = V3(g * .070, -.045, .165).applyQuaternion(hq).add(H.P); const F2 = V3(-g * .16, 1, .02).applyQuaternion(hq), T2 = V3(g, .15, .12).applyQuaternion(hq);
      const q = Math.sin(t * 5 + g) * .04; const W3 = A.P.clone().add(V3(-g * .02 + q, .10 + Math.sin(t * 3.1 + g * 2) * .06, 1.38)); W3.y += (this.look.y - this.pos.y + .42 - W3.y) * cl(this.lookK) * .9; const F3 = V3(-g * .10, .22 + q * 2, 1), T3 = V3(-g * .7, .75, 0);
      const wC = c * (1 - r), wR = r, wH = Math.max(0, 1 - wC - wR); const tgt = V3().addScaledVector(W1, wH).addScaledVector(o, wC).addScaledVector(W3, wR); tgt.z += Math.sin(wC * Math.PI) * .28; tgt.x += g * Math.sin(wC * Math.PI) * .16;
      const pole = V3(g * (.30 + c * .22), -.25 - c * .9 - r * .8, -1 + c * 1.55 + r * .4); const fr = ['farm' + s, 'hand' + s]; this.limb('uarm' + s, ...fr, tgt, pole, C.D);
      const F0 = V3(0, -1, 0), T0 = V3(0, 0, 1); const Q1 = basis(F0, T0, F1, T1), Q2 = basis(F0, T0, F2, T2), Q3 = basis(F0, T0, F3, T3); const hd = Q1.slerp(Q2, wC / (wC + wH + 1e-5)).slerp(Q3, wR); this.setD('hand' + s, hd);
      // fingers curl about the thumb axis
      for (let i = 0; i < 4; i++) { const tr = Math.sin(t * 2.3 + i * 1.7 + g) * .05; const cu = wH * (.22 + i * .05 + sad * .1) + wC * (.10 + tr * .6) + wR * (.42 + Math.sin(t * 7 + i * 1.3) * .20); const sp = (i - 1.5) * (wC * .085 + wR * .13 + .02); const e = QI().setFromAxisAngle(Z, -g * cu).multiply(QI().setFromAxisAngle(X, -sp)); this.setD(`f${i}a${s}`, hd.clone().multiply(e)); this.setD(`f${i}b${s}`, hd.clone().multiply(e).multiply(QI().setFromAxisAngle(Z, -g * cu * 1.25))); }
      const te = QI().setFromAxisAngle(X, -(.10 + wR * .35 + wC * .22)); this.setD('tha' + s, hd.clone().multiply(te)); this.setD('thb' + s, hd.clone().multiply(te));
    }
    for (const k in B) { const b = B[k]; const wq = b.D.clone().multiply(b.q); if (b.par) b.o.quaternion.copy(b.par.D.clone().multiply(b.par.q).invert().multiply(wq)); else { b.o.quaternion.copy(wq); b.o.position.copy(b.P); } }
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; this.root.scale.setScalar(S); const op = 1 - c; this.light.intensity = (.25 + op * 1.5) * (this.lightK ?? 1); this.face.uniforms.open.value = .55 + .6 * op;
  }
}
// ---------- behaviour
export class Seeker {
  constructor(T, L, A, P, o = {}) { Object.assign(this, { T, L, A, P, o }); this.mode = 'idle'; this.path = []; this.wi = 0; this.seen = 0; this.last = V3(); this.tm = 0; this.nv = 4; this.y = o.y || 0; this.speed = 0; this.alert = 0; T.onstep = () => { if (T.visible) A.play('st_tag' + (Math.random() * 4 | 0), { pos: T.pos, v: this.mode === 'chase' ? 1.1 : .8, rate: .9 + Math.random() * .2, ref: 2.2 }); }; }
  place(x, z, yaw = 0, y = this.y) { this.T.pos.set(x, y, z); this.T.yaw = yaw; this.path = []; }
  turn(yaw, k, dt) { this.T.yaw += angd(this.T.yaw, yaw) * (1 - Math.exp(-k * dt)); }
  goto(p) { this.path = this.L.grid ? this.L.path(this.T.pos, p) : [p]; this.dest = p; }
  step(dt, sp) { // follow the current path
    const T = this.T, n = this.path[0]; if (!n) { this.speed = 0; return true; } const dx = n.x - T.pos.x, dz = n.z - T.pos.z, d = Math.hypot(dx, dz); if (d < .18) { this.path.shift(); return !this.path.length; }
    const ya = Math.atan2(dx, dz); this.turn(ya, 6, dt); const al = Math.max(.15, Math.cos(angd(T.yaw, ya))); const v = Math.min(sp * al, d / Math.max(dt, 1e-3)); T.pos.x += dx / d * v * dt; T.pos.z += dz / d * v * dt; this.speed = v; return false;
  }
  say(k, v = 1) { this.voice && this.voice.stop(); this.voice = this.A.play('v:' + k, { pos: this.T.pos, v, ref: 3.2, roll: .8, bus: 'voice' }); this.sayCb && this.sayCb(k); return this.voice; }
  sees() { const P = this.P, T = this.T; if (P.closed || P.safe) return 0; const dx = P.pos.x - T.pos.x, dz = P.pos.z - T.pos.z, d = Math.hypot(dx, dz), R = this.o.range || 13; if (d > R) return 0; const a = Math.abs(angd(T.yaw, Math.atan2(dx, dz))); if (a > (d < 2.2 ? 1.75 : this.o.fov || 1.0)) return 0; if (!this.L.sight(T.pos, P.pos, (this.y || 0) + 1.35)) return 0; return 1 + 2.2 * (1 - d / R); }
  touch() { const P = this.P, T = this.T; return !P.safe && T.visible && Math.abs(P.pos.y - T.pos.y) < 1.1 && Math.hypot(P.pos.x - T.pos.x, P.pos.z - T.pos.z) < (this.o.reach || .66); }
  setMode(m) { if (m === this.mode) return; const o = this.mode; this.mode = m; this.tm = 0; this.onmode && this.onmode(m, o); }
  update(dt) {
    const T = this.T, P = this.P, o = this.o; this.tm += dt; { const d = Math.hypot(P.pos.x - T.pos.x, P.pos.z - T.pos.z), b = (this.mode === 'found' || this.mode === 'chase') && d < 3.2 ? .62 * (1 - d / 4.2) : 0; if (this.mode !== 'script' && this.mode !== 'idle') T.lean += (b - T.lean) * (1 - Math.exp(-5 * dt)); } let sp = 0; T.lookKT = 0; T.reachT = 0; T.scan = 0;
    if (this.mode === 'patrol' || this.mode === 'search') {
      T.coverT = 0; T.scan = 1; const s = this.sees(); this.seen = Math.max(0, this.seen + (s ? s * dt / (o.notice || .55) : -dt * .7)); if (s) { T.look.copy(P.pos).y += 1.3; T.lookKT = 1; this.last.copy(P.pos); }
      if (this.seen > 1) { this.setMode('found'); this.say('t_found'); this.A.play('sting', { v: .8 }); }
      else if (s && this.seen > .25) { this.turn(Math.atan2(P.pos.x - T.pos.x, P.pos.z - T.pos.z), 5, dt); }
      else {
        if (this.wait > 0) { this.wait -= dt; } else if (this.step(dt, this.mode === 'search' ? (o.search || 1.5) : (o.walk || 1.15))) { this.wait = .5 + Math.random() * 1.6; if (this.mode === 'search') { this.sn = (this.sn || 0) + 1; if (this.sn > 3) { this.sn = 0; this.setMode('patrol'); this.next(); } else { const a = Math.random() * 6.28, r = 1.2 + Math.random() * 2.2; this.goto({ x: this.last.x + Math.cos(a) * r, z: this.last.z + Math.sin(a) * r }); } } else this.next(); }
        sp = this.wait > 0 ? 0 : this.speed; this.nv -= dt; if (this.nv < 0) { this.nv = (o.talk || 6) + Math.random() * (o.talk || 8); this.say(this.mode === 'search' ? ['t_smell', 't_where', 't_name'][Math.random() * 3 | 0] : ['t_hide', 't_name', 't_where'][Math.random() * 3 | 0], .85); }
      }
    } else if (this.mode === 'found') { T.coverT = 0; T.look.copy(P.pos).y += 1.3; T.lookKT = 1; T.reachT = ss(this.tm / 1.1); if (!P.closed) { this.last.copy(P.pos); } this.turn(Math.atan2(this.last.x - T.pos.x, this.last.z - T.pos.z), 9, dt); if (this.tm > (o.grace || 1.15)) { this.setMode('chase'); this.goto(this.last); this.rp = 0; } }
    else if (this.mode === 'chase') {
      T.coverT = 0; T.reachT = 1; T.look.copy(this.last).y += 1.3; T.lookKT = 1; this.rp = (this.rp || 0) - dt; const s = this.sees() || (!P.closed && Math.hypot(P.pos.x - T.pos.x, P.pos.z - T.pos.z) < 5); if (s) { this.last.copy(P.pos); if (this.rp < 0) { this.goto(this.last); this.rp = .25; } this.lost = 0; } else this.lost = (this.lost || 0) + dt;
      const e = this.step(dt, (o.run || 3.3) * Math.min(1, .45 + this.tm * .6)); sp = this.speed; if ((e && !s) || this.lost > 4) { this.setMode('search'); this.sn = 0; this.wait = 1.1; this.say(Math.random() < .5 ? 't_smell' : 't_where'); this.seen = 0; }
    } else if (this.mode === 'script') { sp = this.path.length ? (this.step(dt, this.ss || 1.2), this.speed) : 0; if (this.fy !== undefined && !this.path.length) this.turn(this.fy, 4, dt); if (this.eye) { T.look.copy(P.pos).y += 1.3; T.lookKT = 1; } T.scan = this.sc ? 1 : 0; }
    else if (this.mode === 'pool') { // blind on the empty pool floor, but it hears footsteps
      T.coverT = this.ear ? 0 : .0; T.scan = 1; this.hr = (this.hr ?? 2) - dt; if (this.hr < 0) { this.hr = (o.hear || 5) + Math.random() * 3; const r = (o.err || 4.5) * (.5 + Math.random() * .6), a = Math.random() * 6.28, q = P.pos; if (P.onBottom) this.goto({ x: q.x + Math.cos(a) * r, z: q.z + Math.sin(a) * r }); else this.next(); }
      if (P.sunk) { T.reachT = 1; T.look.copy(P.pos).y += 1; T.lookKT = 1; this.rp = (this.rp || 0) - dt; if (this.rp < 0) { this.rp = .4; this.goto({ x: P.pos.x, z: P.pos.z }); } } if (this.step(dt, P.sunk ? (o.run || 2.6) : (o.walk || 1.0))) this.hr = Math.min(this.hr, .8); sp = this.speed; this.nv -= dt; if (this.nv < 0) { this.nv = 7 + Math.random() * 7; this.say(['t_where', 't_name', 't_hide'][Math.random() * 3 | 0], .9); }
    }
    T.update(dt, sp); if (this.voice && this.voice.panner) this.A.move(this.voice.panner, T.pos); return this.mode !== 'idle' && this.mode !== 'off' && !this.harmless && this.touch();
  }
  next() { const w = this.o.wps; if (!w || !w.length) return; let b = this.wi; for (let k = 0; k < 6; k++) { b = Math.random() * w.length | 0; const d = Math.hypot(w[b][0] - this.T.pos.x, w[b][1] - this.T.pos.z); if (b !== this.wi && d > 3 && d < 14) break; } this.wi = b; this.goto({ x: w[b][0], z: w[b][1] }); }
}
