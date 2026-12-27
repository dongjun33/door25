// 공간: 존 로딩, 끝없는 복도, 승강기, 바깥 풍경, 이불(미이주 세대)
import { T, Engine, G, LN, zoneU } from './engine.js';
const V3 = T.Vector3, V4 = T.Vector4;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
export const mod = (a, n) => ((a % n) + n) % n;
const FL = new V3(0, 0, -1);

/* ================= 로더 ================= */
export class Loader {
  constructor(base, small) { this.base = base; this.small = small; this.c = {}; this.total = 0; this.done = 0; this.snd = {}; }
  _t(k, f) { return this.c[k] ||= (this.total++, f().then(r => { this.done++; this.onp?.(this.done, this.total); return r; })); }
  async _f(p, n = 0) { try { const r = await fetch(this.base + p); if (!r.ok) throw new Error(r.status); return r; } catch (e) { if (n > 2) throw e; await new Promise(s => setTimeout(s, 400 * (n + 1))); return this._f(p, n + 1); } }
  json(p) { return this._t(p, async () => (await this._f(p)).json()); }
  img(p, max) { return this._t(p, async () => { const b = await (await this._f(p)).blob(); const o = { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }; let m = await createImageBitmap(b, o); if (max && m.width > max) { const s = max / m.width; const q = await createImageBitmap(b, { ...o, resizeWidth: max, resizeHeight: Math.round(m.height * s), resizeQuality: 'high' }); m.close(); m = q; } return m; }); }
  sound(n) { return this._t('snd/' + n, async () => { this.snd[n] = await (await this._f('snd/' + n + '.mp3')).arrayBuffer(); }); }
}
const TEX = 'paint floorpaint terrazzo concrete ceiltex steel metalpaint tilew tileb tilef tiler wood jangpan wallpaper mat fabric cardboard plain mink1 mink2 mink3'.split(' ');
export async function loadTextures(eng, L) {
  const mx = L.small ? 512 : 1024; const add = (n, im, s, c) => { const t = eng.addTex(n, im, s, c); t.flipY = false; return t; };
  await Promise.all([...TEX.flatMap(n => [L.img(`tex/${n}_a.webp`, mx).then(i => add(n + '_a', i, true)), L.img(`tex/${n}_n.webp`, mx).then(i => add(n + '_n', i, false))]), L.img('tex/signA.webp').then(i => add('signA', i, true, true)), L.img('tex/signB.webp').then(i => add('signB', i, true, true)), L.img('tex/macro.webp', mx).then(i => { G.uMacro.value = add('macro', i, false); }), L.img('tex/facade.webp').then(i => { const t = add('facade', i, true); t.minFilter = T.LinearFilter; t.generateMipmaps = false; })]);
}

/* ================= 이불 정점 애니메이션 ================= */
export class Cloth {
  constructor(j) {
    this.k = {}; for (const n in j) { const c = j[n], N = c.n, f = c.f, raw = new Uint16Array(Uint8Array.from(atob(c.d), q => q.charCodeAt(0)).buffer), D = new Float32Array(N * N * 4 * (f + 1)); for (let i = 0; i < f + 1; i++) { const s = Math.min(i, f - 1); for (let q = 0; q < N * N; q++) for (let a = 0; a < 3; a++) D[(i * N * N + q) * 4 + a] = raw[(s * N * N + q) * 3 + a] / 65535; } const t = new T.DataArrayTexture(D, N, N, f + 1); t.format = T.RGBAFormat; t.type = T.FloatType; t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; this.k[n] = { tex: t, lo: c.lo, sp: c.sp, n: N, f, t: (c.t || [0]).map(x => x / 90) }; }
    const N = 72, g = this.g = new T.BufferGeometry(), a = new Float32Array(N * N * 2), I = []; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { a[(y * N + x) * 2] = x; a[(y * N + x) * 2 + 1] = y; if (x < N - 1 && y < N - 1) { const p = y * N + x; I.push(p, p + 1, p + N, p + 1, p + N + 1, p + N); } } g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * N * 3), 3)); g.setAttribute('aG', new T.BufferAttribute(a, 2)); g.setIndex(I);
  }
}
export class Figure {
  constructor(eng, cloth, ZU, kind = 'stand', mink = 1) { this.vat = cloth.k[kind]; this.kind = kind; this.m = eng.clothMat(ZU, 'mink' + mink, this.vat); this.o = new T.Mesh(cloth.g, this.m); this.o.frustumCulled = false; this.o.visible = false; this.u = this.m.uniforms; this.u.uAoK.value = kind === 'lie' ? .3 : 0; this.at = -1; this.sp = 1; this.head = 0; this.headT = 0; this.yaw = 0; this.p = this.o.position; }
  set(x, y, z, yaw = 0) { this.o.position.set(x, y, z); this.yaw = this.o.rotation.y = yaw; this.o.visible = true; return this; }
  show(v = true) { this.o.visible = v; return this; }
  face(p, k = 1) { const w = Math.atan2(-(p.x - this.p.x), -(p.z - this.p.z)); let d = mod(w - this.yaw + Math.PI, Math.PI * 2) - Math.PI; this.yaw += d * k; this.o.rotation.y = this.yaw; return this; }
  collapse(sp = 1) { if (this.at < 0) { this.at = 0; this.sp = sp; } return this; }
  rest(fr) { this.at = -1; this.u.uFr.value = fr; return this; }
  reset() { this.at = -1; this.u.uFr.value = 0; this.u.uSway.value = 1; this.u.uDim.value = 1; this.u.uFade.value = 1; this.u.uWetC.value = 0; this.u.uHead.value = this.head = this.headT = 0; this.down = false; return this; }
  end() { this.at = -1; this.u.uFr.value = this.vat.f - 1; this.u.uSway.value = 0; this.down = true; return this; }
  update(dt) {
    if (this.at >= 0) { this.at += dt * this.sp; const t = this.vat.t; let i = 0; while (i < t.length - 1 && t[i + 1] <= this.at) i++; if (i >= t.length - 1) this.end(); else this.u.uFr.value = i + (this.at - t[i]) / (t[i + 1] - t[i]); this.u.uSway.value = Math.max(0, 1 - this.at * 3); }
    this.head += (this.headT - this.head) * (1 - Math.exp(-dt * 1.6)); this.u.uHead.value = this.head;
  }
}

/* ================= 표지판 사각형 ================= */
const _sg = {};
/** 앞면이 -z 를 보는 사각형 (복도 벽 기준) */
export function signGeo(meta, name, w, h) {
  const k = name + w + '_' + (h || ''); if (_sg[k]) return _sg[k]; const r = meta.signs[name], H = h || w / r[4]; return _sg[k] = rectGeo(w, H, r);
}
export function rectGeo(w, H, r = [0, 0, 1, 1]) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array([w / 2, -H / 2, 0, -w / 2, -H / 2, 0, -w / 2, H / 2, 0, w / 2, H / 2, 0]), 3)); g.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1]), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array([r[0], r[1], r[2], r[1], r[2], r[3], r[0], r[3]]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); return Engine.plainAttr(g); }
export function box(w, h, d, uvs = 1) { const g = new T.BoxGeometry(w, h, d); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)) > .5 ? [p.getZ(i), p.getY(i)] : Math.abs(n.getY(i)) > .5 ? [p.getX(i), p.getZ(i)] : [p.getX(i), p.getY(i)]; u.setXY(i, ax[0] * uvs, ax[1] * uvs); } return Engine.plainAttr(g); }

/* ================= 존 ================= */
export class Zone {
  constructor(W, name, j, lm) {
    this.W = W; this.eng = W.eng; this.name = name; this.j = j; this.meta = j.meta || {}; this.marks = j.marks; this.root = new T.Group(); this.root.visible = false; W.eng.scene.add(this.root);
    const U = this.U = zoneU(); this.lm = lm; U.uLmA.value = lm.main; U.uLmB.value = lm.amb || W.eng.black; this.gA = 1; this.gB = 1; U.uKA.value = j.lm.main; U.uKB.value = j.lm.amb || 0; this.mats = {}; this.obj = {}; this.figs = []; this.solids = j.solids.map(s => ({ r: s.slice(0, 4), h: s[4], on: true })); this.floors = j.floors || []; this.lamps = j.lamps.map(l => ({ p: new V3(l[0], l[1], l[2]), g: l[4], w: l[3] < .99 && name !== 'aca' ? 1 : 1, r: l[3] })); this.grp = {}; this.items = []; this.flick = 0;
    this.build();
  }
  mat(n, own) { if (own) return this.eng.mat(n, this.U); return this.mats[n] ||= this.eng.mat(n, this.U); }
  build() { for (const m of this.j.meshes) { const o = new T.Mesh(Engine.geo(m), this.mat(m.m)); o.matrixAutoUpdate = true; const g = this.obj[m.o] ||= (() => { const q = new T.Group(); q.name = m.o; this.root.add(q); return q; })(); g.add(o); if (/lamp|warm|glass/.test(m.m)) this.eng.noShadow.push(o); if (m.m === 'glass') o.renderOrder = 5; if (/^decal/.test(m.m)) o.renderOrder = 2; } }
  /** 회전축을 옮겨 문처럼 돌릴 수 있게 */
  pivot(name, x, z) { const g = this.obj[name]; if (g.userData.p) return g; g.userData.p = 1; g.children.forEach(c => c.position.set(-x, 0, -z)); g.position.set(x, 0, z); return g; }
  mark(n) { const m = this.marks[n]; return new V3(m[0], m[1], m[2]); }
  figure(kind, mink) { const f = this.figs.find(q => !q.o.visible && !q.keep && q.kind === kind && q.mink === mink); if (f) { f.reset(); return f; } const n = new Figure(this.eng, this.W.cloth, this.U, kind, mink); n.mink = mink; this.figs.push(n); this.root.add(n.o); return n; }
  clearFigs() { this.figs.forEach(f => { f.o.visible = false; f.keep = false; f.reset(); }); }
  ground(x, z) { let y = 0; for (const f of this.floors) if (x >= f[0] && x <= f[2] && z >= f[1] && z <= f[3]) y = f[4]; return y; }
  near(p) { return this.lamps; }
  lampW(l) { return (this.grp[l.g] ?? 1) * l.w; }
  update(dt, cam) {
    const L = this.near(cam); let a = L; if (a.length > LN) { a.forEach(l => { l._d = (l.p.x - cam.x) ** 2 + (l.p.z - cam.z) ** 2; }); a = a.slice().sort((x, y) => x._d - y._d).slice(0, LN); } const u = this.U.uL.value; a.forEach((l, i) => u[i].set(l.p.x, l.p.y, l.p.z, this.lampW(l))); this.U.uLN.value = a.length; for (const f of this.figs) if (f.o.visible) f.update(dt);
  }
  setGain(a, b) { this.gA = a; this.gB = b; this.U.uKA.value = this.j.lm.main * a; this.U.uKB.value = (this.j.lm[this.ambK || 'amb'] || 0) * b; }
  env(x, y, z, box) { const U = this.U; this.envPos = new V3(x, y, z); this.envBox = box; U.uEnvP.value.set(x, y, z); if (box) { U.uEnvA.value.set(box[0], box[1], box[2]); U.uEnvB.value.set(box[3], box[4], box[5]); } this.capture(); }
  capture() { if (!this.envPos) return; const v = this.root.visible; this.update(0, this.envPos); this.U.uEnv.value = this.W.eng.black && this.W.dummyCube; this.rt = this.eng.capture(this.envPos, this.rt); this.U.uEnv.value = this.rt.texture; this.root.visible = v; }
  walls(p) { return this.solids; }
}

/* ================= 끝없는 12층 복도 ================= */
const PAT = ['E', 'A', 'B', 'C', 'A', 'B', 'C', 'A'], NUM = [0, 1201, 1202, 1203, 1205, 1206, 1207, 1208], OFF = { E: 0, A: 6, B: 12, C: 18 };
export class Corridor extends Zone {
  build() {
    this.geo = { A: [], B: [], C: [], E: [] }; this.W_ = 1.65; const by = {}; this.vis = 7; this.pools = { A: [], B: [], C: [], E: [] }; this.used = new Map(); this.st = new Map(); this.numOf = k => NUM[mod(k, 8)]; this.typeOf = k => PAT[mod(k, 8)]; this.lit = () => 1; this.bays = [];
    for (const m of this.j.meshes) { const t = m.o.slice(-1); const e = { o: m.o, m: m.m, g: Engine.geo(m) }; if (/^(bay|door|win)/.test(m.o)) this.geo[t].push(e); else this.geo.E.push(e); }
    this.hallM = this.eng.mat('metalpaint', this.U, { dyn: 1, tint: [.52, .6, .57], g: .8 }); this.signM = this.eng.mat('signA', this.U, { dyn: 1 }); this.stk = this.eng.mat('signA', this.U, { dyn: 1, blend: 1 }); this.panG = box(.476, 2.1, .03, 1);
    this.sol = { A: [], B: [], C: [], E: [] }; for (const s of this.j.solids) { const c = (s[0] + s[2]) / 2, t = c < 6 ? 'E' : c < 12 ? 'A' : c < 18 ? 'B' : 'C'; if (s[1] > -1.64 && s[3] < .05) this.sol[t].push({ r: [s[0] - OFF[t], s[1], s[2] - OFF[t], s[3]], h: s[4] }); }
    this.lampPool = Array.from({ length: LN }, () => ({ p: new V3(), w: 1, g: 0 })); this.open = new Map(); this.doorA = new Map();
  }
  inst(t) {
    const free = this.pools[t].pop(); if (free) { free.g.visible = true; return free; } const g = new T.Group(), b = { t, g }; const off = OFF[t]; b.frost = this.eng.mat('frost', this.U); b.frost.uniforms.uWinO.value = -off - 3.275; b.obj = {};
    for (const e of this.geo[t]) { const m = new T.Mesh(e.g, e.m === 'frost' ? b.frost : this.mat(e.m)); if (e.m === 'lamp') this.eng.noShadow.push(m); if (/^decal/.test(e.m)) m.renderOrder = 2; const q = b.obj[e.o] ||= (() => { const z = new T.Group(); g.add(z); return z; })(); q.add(m); if (/^door/.test(e.o)) { const h = this.marks[e.o + '_hinge']; m.position.set(-h[0], 0, -h[2]); q.position.set(h[0] - off, 0, h[2]); b.door = q; } else m.position.x = -off; }
    if (t !== 'E') { const m = this.marks['no_' + t]; b.plate = new T.Mesh(signGeo(this.W.meta, 'no1201', .26), this.signM); const d = b.door, dx = m[0] - off - d.position.x; let fz = 0; d.traverse(o => { const q = o.geometry?.attributes.position; if (q) for (let i = 0; i < q.count; i++) { const y = q.getY(i), x = q.getX(i) + o.position.x; if (y > 1.45 && Math.abs(x - dx) < .5) fz = Math.min(fz, q.getZ(i) + o.position.z); } }); b.plate.position.set(dx, 1.76, fz - .004); d.add(b.plate); }
    else { b.hd = [-1, 1].map(s => { const p = new T.Mesh(this.panG, this.hallM); p.position.set(3.025 + s * .238, 1.05, .075); g.add(p); return p; }); const w = new T.Mesh(signGeo(this.W.meta, 'ev_warn', .2), this.stk); w.position.set(-.02, .42, -.0165); b.hd[0].add(w); b.ind = new T.Mesh(this.W.ledGeo, this.W.ledMat(this.U)); const q = this.marks.ind; b.ind.position.set(q[0], q[1], q[2] - .001); g.add(b.ind); }
    this.root.add(g); return b;
  }
  s(k) { let s = this.st.get(k); if (!s) this.st.set(k, s = { w: 1, win: null, sil: 0, no: null, base: hash(k * 3.7 + .3) < .12 ? .25 + .3 * hash(k) : .9 + .15 * hash(k * 1.3), fl: hash(k * 9.1) < .1 }); return s; }
  update(dt, cam) {
    const c = Math.floor(cam.x / 6), v = this.vis; for (const [k, b] of this.used) if (k < c - v || k > c + v) { b.g.visible = false; this.pools[b.t].push(b); this.used.delete(k); }
    for (let k = c - v; k <= c + v; k++) { let b = this.used.get(k); const s = this.s(k); this.winF?.(k, s); if (!b) { b = this.inst(this.typeOf(k)); b.k = k; b.g.position.x = k * 6; this.used.set(k, b); b.no = -1; } if (b.plate) { const n = s.no || this.plate?.(k) || this.numOf(k); if (b.no !== n) { b.no = n; if (n > 0) b.plate.geometry = signGeo(this.W.meta, 'no' + n, .26); b.plate.visible = n > 0; } const da = this.doorA.get(k) || 0; b.door.rotation.y = -da; if (da > 0 && !b.room) { this.roomM ||= this.eng.mat('wallpaper', this.U, { dyn: 1, two: 1 }); b.room = new T.Mesh(box(2.6, 2.4, 2.2, .55), this.roomM); b.room.position.set(1.2, 1.19, 1.28); b.g.add(b.room); } if (b.room) b.room.visible = da > 0; } else { const o = this.open.get(k) || 0; b.hd[0].position.x = 3.025 - .238 - .47 * o; b.hd[1].position.x = 3.025 + .238 + .47 * o; }
      const w = b.frost.uniforms, wc = s.win; if (wc) { w.uWinC.value.set(wc[0], wc[1], wc[2], wc[3] || 0); w.uWinS.value = s.sil; } else { w.uWinC.value.set(0, 0, 0, 0); w.uWinS.value = 0; } }
    const L = this.U.uL.value, h = LN / 2, c0 = Math.round(cam.x / 6 - .5) - h + 1; for (let i = 0; i < LN; i++) { const k = c0 + i, s = this.s(k); let w = s.w * s.base * this.lit(k); if (s.fl && w > 0) { const t = G.uTime.value; w *= Math.sin(t * 31 + k) * Math.sin(t * 7.3 + k * 2) > -.55 ? 1 : .25; } L[i].set(k * 6 + 3, 2.35, -.85, w); }
    this.U.uLN.value = LN; for (const f of this.figs) if (f.o.visible) f.update(dt);
  }
  lampAt(x) { const k = Math.floor(x / 6), s = this.s(k); return s.w * s.base * this.lit(k); }
  walls(p) { const k = Math.floor(p.x / 6), out = []; for (let i = k - 1; i <= k + 1; i++) { const t = this.typeOf(i); for (const s of this.sol[t]) out.push({ r: [s.r[0] + i * 6, s.r[1], s.r[2] + i * 6, s.r[3]], h: s.h, on: true }); if (t === 'E') out.push({ r: [i * 6 - .1, 0, i * 6 + 2.55, .3], h: 9, on: true }, { r: [i * 6 + 3.5, 0, i * 6 + 6.1, .3], h: 9, on: true }); else { const d = this.doorA.get(i) || 0; if (d > .9) out.push({ r: [i * 6 - .1, 0, i * 6 + .74, .3], h: 9, on: true }, { r: [i * 6 + 1.6, 0, i * 6 + 6.1, .3], h: 9, on: true }); else out.push({ r: [i * 6 - .1, 0, i * 6 + 6.1, .3], h: 9, on: true }); } } out.push({ r: [p.x - 9, -2.2, p.x + 9, -1.65], h: 9, on: true }); return out; }
  reset() { this.st.clear(); this.open.clear(); this.doorA.clear(); this.plate = null; this.winF = null; this.root.position.set(0, 0, 0); this.lit = () => 1; this.numOf = k => NUM[mod(k, 8)]; this.clearFigs(); }
  dawn(on) { this.U.uLmB.value = on ? this.lm.dawn : this.lm.amb; this.ambK = on ? 'dawn' : 'amb'; }
}

/* ================= 바깥: 맞은편 동 · 하늘 · 주차장 ================= */
const EXT = /* glsl */`precision highp float; uniform float uTime,uDawn,uOn,uOnly; uniform vec3 uCam; uniform vec4 uClip; uniform int uMode; varying vec3 vW; uniform sampler2D uFac;
float h1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); } float h2(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y); }
vec3 haze(vec3 d){ float y=d.y; vec3 n=mix(vec3(.034,.022,.016),vec3(.0035,.005,.011),smoothstep(-.12,.5,y)); float s=smoothstep(-.3,.9,d.x*.75-d.z*.35); vec3 w=mix(mix(vec3(.62,.52,.50),vec3(1.25,.72,.42),s),mix(vec3(.30,.37,.50),vec3(.52,.50,.56),s),smoothstep(-.06,.42,y)); return mix(n,w,uDawn); }
`;
const EVS = `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
export class Outside {
  constructor(eng) {
    this.root = new T.Group(); eng.scene.add(this.root); this.root.visible = false; const u = this.u = { uTime: G.uTime, uCam: G.uCam, uClip: G.uClip, uMode: G.uMode, uDawn: { value: 0 }, uOn: { value: 1 }, uOnly: { value: 0 }, uFac: { value: eng.tex.facade } }; const mk = (fs, o = {}) => new T.ShaderMaterial({ vertexShader: EVS, fragmentShader: EXT + fs, uniforms: u, ...o });
    const sky = new T.Mesh(new T.SphereGeometry(190, 40, 24), mk(/* glsl */`void main(){ if(uMode==1||dot(uClip,vec4(uCam.xz,vW.y,1.).xzyw)<-1e9) discard; vec3 d=normalize(vW-uCam); vec3 c=haze(d); float cl=vn(d.xz/(abs(d.y)+.12)*1.4+uTime*.004)*.6+vn(d.xz/(abs(d.y)+.12)*3.7)*.4; c*=.75+.6*cl;
      float az=atan(d.x,-d.z); for(int l=0;l<3;l++){ float fl=float(l); float n=48.+fl*26.; float q=az*n/6.2832*1.+fl*7.3; float id=floor(q),f=fract(q); float hh=(.015+.085*h1(id+fl*50.)*h1(id*1.7+2.))*(1.4-fl*.35)+.012; if(h1(id*3.1+fl)<.35) hh*=1.8; float e=d.y; if(e<hh&&f>.06*(1.+fl)){ vec3 b=mix(haze(vec3(d.x,.0,d.z))*(.35+.25*fl*.6),vec3(.0),.25*(1.-uDawn)); vec2 g=vec2(f*7.,e*260./(1.+fl*.2)); vec2 gi=floor(g); float on=step(.93,h2(gi+id*13.+fl*91.)); vec2 gf=abs(fract(g)-.5); on*=step(gf.x,.32)*step(gf.y,.3); vec3 wc=mix(vec3(1.,.72,.38),vec3(.75,.9,1.),step(.6,h2(gi*1.7+id))); b+=wc*on*.16*(1.-uDawn*.8); float air=smoothstep(.0035,.0,length(vec2((f-.5)/n*6.28,e-hh+.002)))*step(.8,h1(id*9.+fl)); b+=vec3(2.2,.1,.05)*air*(.5+.5*sin(uTime*2.+id)); c=b; break; } }
      for(int i=0;i<9;i++){ float a=float(i)*.698+.2; float x=(mod(az-a+3.14159,6.28318)-3.14159)*1.,y=d.y-(.055+.03*h1(float(i)*7.)); float s=.55+.4*h1(float(i)+3.); x/=s;y/=s; float v=smoothstep(.0011,.0004,abs(x))*step(abs(y),.011),hz=smoothstep(.0011,.0004,abs(y-.004))*step(abs(x),.0062); c+=vec3(3.2,.10,.12)*max(v,hz)*(1.-uDawn); c+=vec3(.25,.006,.01)*exp(-length(vec2(x,y))*130.)*(1.-uDawn); }
      gl_FragColor=vec4(c,1.); }`, { side: T.BackSide, depthWrite: false })); sky.renderOrder = -10; sky.frustumCulled = false; this.sky = sky; this.root.add(sky);
    const fac = new T.Mesh(new T.PlaneGeometry(320, 60), mk(/* glsl */`
      vec3 strip(vec2 p,float r){ vec2 q=vec2(p.x/24.,fract((p.y+.406)/2.8125)); float a=1./540.; vec2 u=vec2(fract(q.x),(clamp(q.y,.006,.994)+r)/3.); return textureLod(uFac,u,0.).rgb; }
      void main(){ if(uMode==1||dot(uClip,vec4(vW,1.))<0.) discard; const float P=112.; float o=vW.x+30.; float lx=mod(o,P),sg=floor(o/P); vec3 rd=normalize(vW-uCam); float dist=length(vW-uCam); vec3 hz=haze(vec3(rd.x,.02,rd.z)); vec3 c; float top=11.9;
        if(vW.y>top) discard; if(lx>84.){ float dx=rd.x>0.?P-lx:lx-84.; float t=dx/max(abs(rd.x),1e-4); float dz=-rd.z*t; float y=vW.y+rd.y*t; if(dz>11.5||y>top||y<-33.) discard; c=vec3(.20,.21,.20)*mix(.055,1.1,uDawn)*(.8+.3*vn(vec2(dz,y)*.6)); c*=1.-.35*vn(vec2(dz*3.,y*.15)); float yy=(y-6.2)/2.6; if(abs(yy)<.5&&abs(dz-5.7)<3.2){} dist+=t; c=mix(c,hz,1.-exp(-dist*.013)); gl_FragColor=vec4(c,1.); return; }
        float fl=floor((vW.y+.406)/2.8125),bay=floor(vW.x/6.); float on=step(.70,h1(fl*3.3+sg*17.))*step(.12,h2(vec2(bay,fl))); if(fl==0.) on=1.; on=max(on,step(.985,h2(vec2(bay*1.3,fl+9.)))); on*=(fl==0.?max(uOn,uOnly):uOn)*(1.-uDawn); if(h2(vec2(bay,fl*2.))>.93) on*=.55+.45*step(-.4,sin(uTime*23.+bay)*sin(uTime*5.1+fl));
        vec3 m=strip(vW.xy,2.); float fx=max(fwidth(vW.x),fwidth(vW.y)); m=m*m*2.2; vec3 am=strip(vW.xy,1.); am=am*.55+vec3(.0012,.0011,.0012); vec3 dn=strip(vW.xy,0.); dn=pow(dn,vec3(2.7))*1.9; float v=fract((vW.y+.406)/2.8125); float par=step(v,.62)*.0; c=mix(am,dn,uDawn)+m*on*.62; 
        c+=vec3(.05,.022,.006)*smoothstep(-14.,-34.,vW.y)*(1.-uDawn)*.4; c=mix(c,hz,1.-exp(-dist*(.0085+.002*uDawn))); gl_FragColor=vec4(c,1.); }`)); fac.position.set(0, -10, -36); fac.frustumCulled = false; this.fac = fac; this.root.add(fac);
    const gr = new T.Mesh(new T.PlaneGeometry(380, 380), mk(/* glsl */`void main(){ if(uMode==1||dot(uClip,vec4(vW,1.))<0.) discard; vec2 p=vW.xz; vec3 rd=normalize(vW-uCam); float dist=length(vW-uCam); float n=vn(p*.5)*.5+vn(p*2.3)*.3+vn(p*9.)*.2; vec3 a=vec3(.055,.053,.05)*(.6+.8*n); 
      float row=smoothstep(4.5,4.2,abs(p.y+12.))+smoothstep(4.5,4.2,abs(p.y+27.)); float ln=step(abs(fract(p.x/2.5)-.5)*2.5,.07)*row; a=mix(a,vec3(.42,.42,.38)*(.5+.5*n),ln*step(.35,vn(p*1.7))*.8);
      vec2 cid=vec2(floor(p.x/2.5+.5),step(-19.5,p.y)); if(h2(cid*3.7+1.)>.93&&row>.5){ vec2 q=vec2((fract(p.x/2.5+.5)-.5)*2.5,p.y+(cid.y>.5?12.:27.)); vec2 b=abs(q)-vec2(.78,2.0); float sd=length(max(b,0.))-.18; if(sd<0.){ a=vec3(.16,.15,.14)*(.5+h2(cid)); if(abs(q.y+.2)<1.05) a*=.6+1.*smoothstep(.75,.6,abs(q.x))*step(abs(q.y+.1),.7); } else a*=smoothstep(0.,.6,sd)*.6+.4; }
      vec3 L=vec3(0.); for(int i=-2;i<=3;i++){ float x=(floor(p.x/28.)+float(i))*28.+9.; float k=floor(x/28.); if(h1(k*5.)<.25) continue; vec2 c0=vec2(x+mod(floor(p.y/42.),2.)*13.,floor(p.y/42.)*42.+22.5); float d=length(p-c0); float g=1./(1.+d*d*.035+d*d*d*d*.0004); L+=vec3(1.,.5,.16)*g*1.5; L+=vec3(9.,5.,2.)*smoothstep(.35,.1,length(p-c0-vec2(0.,.0))); }
      vec3 c=a*(vec3(.012,.013,.018)+L)*(1.-uDawn)+a*vec3(1.1,.95,.9)*4.5*uDawn; vec3 hz=haze(vec3(rd.x,.0,rd.z)); c=mix(c,hz,1.-exp(-dist*mix(.0045,.0085,uDawn))); gl_FragColor=vec4(c,1.); }`)); gr.rotation.x = -Math.PI / 2; gr.position.y = -33; gr.frustumCulled = false; this.gr = gr; this.root.add(gr); eng.noShadow.push(sky, fac, gr);
  }
  update(cam) { this.sky.position.copy(cam); this.fac.position.x = cam.x; this.gr.position.x = cam.x; this.gr.position.z = -60; }
}

/* ================= 승강기 칸 ================= */
const PF = { '0': '7,5,5,5,7', '1': '2,6,2,2,7', '2': '7,1,7,4,7', '3': '7,1,7,1,7', '4': '5,5,7,1,1', '5': '7,4,7,1,7', '6': '7,4,7,5,7', '7': '7,1,1,1,1', '8': '7,5,7,5,7', '9': '7,5,7,1,7', B: '6,5,6,5,6', '-': '0,0,7,0,0', '^': '2,7,2,2,2', v: '2,2,2,7,2', ' ': '0,0,0,0,0' };
export class Car {
  constructor(W, j, lm) {
    this.W = W; const e = W.eng; this.z = new Zone(W, 'elev', j, lm); this.root = this.z.root; this.o = 0; this.oT = 0; this.H = null; this.lampW = 1; this.lampT = 1; this.inside = false; const U = this.z.U; this.z.setGain(.62, 0); if (this.z.mats.steel) { this.z.mats.steel.uniforms.uLodK.value = 9; }
    U.uDynI.value = .7; this.dm = e.mat('metalpaint', U, { dyn: 1, tint: [.95, .97, .98], g: .4 }); this.sm = e.mat('signA', U, { dyn: 1 }); this.stk = e.mat('signA', U, { dyn: 1, blend: 1 }); const g = box(.42, 2.08, .025); this.pan = [-1, 1].map(s => { const p = new T.Mesh(g, this.dm); p.position.set(s * .21, 1.04, .135); this.root.add(p); return p; }); const w = new T.Mesh(signGeo(W.meta, 'ev_warn', .19), this.stk); w.rotation.y = Math.PI; w.position.set(0, .42, .0135); this.pan[0].add(w);
    const m = this.z.marks.mat; this.mats = {}; for (const n of ['mat_fri', 'mat_thu', 'mat_wed', 'mat_sun']) { const q = new T.Mesh(signGeo(W.meta, n, 1.02), this.sm); q.rotation.order = 'YXZ'; q.rotation.set(Math.PI / 2, 0, 0); q.position.set(m[0], m[1] + .003, m[2]); q.visible = false; this.root.add(q); this.mats[n] = q; } this.setMat('mat_fri');
    this.led = new T.Mesh(W.ledGeo, W.ledMat(U)); const q = this.z.marks.ind; this.led.rotation.y = Math.PI; this.led.position.set(q[0], q[1], q[2] + .002); this.root.add(this.led);
    const rg = new T.RingGeometry(.0295, .0335, 48); Engine.plainAttr(rg); this.ringM = e.mat('btn', U, {}); this.ringM.uniforms.uEmi.value.set(9, 3.4, .6); this.ring = new T.Mesh(rg, this.ringM); this.ring.visible = false; this.root.add(this.ring); this.ring4 = null;
    this.cover = this.z.obj.cover; this.coverF = 0; this.mirror = this.z.obj.mirror; this.box = this.z.solids; this.M = new T.Matrix4(); this.I = new T.Matrix4(); this.root.visible = true;
  }
  setMat(n) { this.mn = n; for (const k in this.mats) this.mats[k].visible = k === n; }
  btnPos(l) { const s = this.W.meta.signs.ev_panel, b = this.W.meta.buttons[l], w = .26, h = w / s[4], p = this.z.marks.panel; return new V3(p[0] - w / 2 + b[0] * w, p[1] + h / 2 - b[1] * h, p[2] + .002); }
  light(l) { if (!l) { this.ring.visible = false; return; } this.ring.position.copy(this.btnPos(l)); this.ring.visible = true; }
  /** hall: {x,z,yaw,key} */
  place(h) { this.H = h; this.root.position.set(h.x, 0, h.z); this.root.rotation.y = h.yaw; this.root.updateMatrixWorld(true); this.M.copy(this.root.matrixWorld); this.I.copy(this.M).invert(); const L = this.z.j.lamps[0]; this.z.lamps[0].p.set(L[0], L[1], L[2]).applyMatrix4(this.M); this.z.envPos = new V3(0, 1.25, .92).applyMatrix4(this.M); const a = new V3(-.75, 0, .2).applyMatrix4(this.M), b = new V3(.75, 2.3, 1.62).applyMatrix4(this.M), U = this.z.U; U.uEnvA.value.set(Math.min(a.x, b.x), 0, Math.min(a.z, b.z)); U.uEnvB.value.set(Math.max(a.x, b.x), 2.3, Math.max(a.z, b.z)); U.uEnvP.value.copy(this.z.envPos); }
  local(p) { return new V3(p.x, p.y, p.z).applyMatrix4(this.I); }
  has(p) { const l = this.local(p); return Math.abs(l.x) < .8 && l.z > .12 && l.z < 1.7; }
  solids() { const out = []; const add = (r, h = 9) => { const a = new V3(r[0], 0, r[1]).applyMatrix4(this.M), b = new V3(r[2], 0, r[3]).applyMatrix4(this.M); out.push({ r: [Math.min(a.x, b.x), Math.min(a.z, b.z), Math.max(a.x, b.x), Math.max(a.z, b.z)], h, on: true }); }; for (const s of this.box) add(s.r); if (this.o < .8) add([-.6, .02, .6, .2]); return out; }
  update(dt, cam) {
    if (!this.H) return; const v = .62 * dt; this.o += clamp(this.oT - this.o, -v, v); const e = smooth(0, 1, this.o); this.pan[0].position.x = -.21 - .405 * e; this.pan[1].position.x = .21 + .405 * e; this.H.set?.(e);
    this.lampW += (this.lampT - this.lampW) * (1 - Math.exp(-dt * 26)); this.z.lamps[0].w = this.lampW; this.z.update(dt, cam); this.z.U.uAll.value = 1; const P = G.uPt.value[0], C = G.uPtC.value[0], s = new V3(0, 1.75, -.1).applyMatrix4(this.M); P.set(s.x, s.y, s.z, e * this.lampW * (this.spill ?? .5)); C.set(1, .97, .86);
    if (this.fall >= 0 && this.fall < 1) { this.fall = Math.min(1, this.fall + dt * 1.5); const f = this.fall * this.fall; this.cover.position.y = -.62 * Math.min(1, f * 1.5); this.cover.rotation.x = f * -.02; this.cover.scale.y = 1 - f * .8; if (this.fall >= 1) this.cover.visible = false; }
  }
  capture() { this.z.U.uEnv.value = this.W.dummyCube; const c = this.pan.map(p => p.position.x); this.z.update(0, this.z.envPos); this.z.rt = this.W.eng.capture(this.z.envPos, this.z.rt); this.z.U.uEnv.value = this.z.rt.texture; }
}

/* ================= 세계 ================= */
export class World {
  constructor(eng, L) { this.eng = eng; this.L = L; eng.noShadow = []; this.z = {}; this.pre = {}; this.dummyCube = new T.WebGLCubeRenderTarget(4).texture; this.cur = null; }
  core() { return this.coreP ||= this._core(); }
  async _core() {
    const [meta, cloth] = await Promise.all([this.L.json('geo/meta.json'), this.L.json('geo/cloth.json'), loadTextures(this.eng, this.L)]); this.meta = meta; this.cloth = new Cloth(cloth);
    const c = this.ledC = document.createElement('canvas'); c.width = 128; c.height = 48; const t = this.eng.addTex('led_a', c, false, true); t.minFilter = T.LinearFilter; t.generateMipmaps = false; this.ledT = t; this.ledGeo = rectGeo(.2, .075); this.setLed('12'); this.out = new Outside(this.eng); const [j, i] = await Promise.all([this.L.json('geo/elev.json'), this.L.img('lm/elev_main.webp')]); this.car = new Car(this, j, { main: this.lt(i) });
  }
  lt(i) { const t = this.eng.lmTex(i); t.flipY = false; return t; }
  ledMat(U) { const m = this.eng.mat('plain', U, { tex: 'led', nt: 'plain', emi: [3.2, .9, .12], tint: [.02, .02, .02], g: 0, dyn: 1 }); return m; }
  setLed(s) { if (this._led === s) return; this._led = s; const x = this.ledC.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 128, 48); const n = s.length, w = n * 4 - 1, k = 7, x0 = Math.round(64 - w * k / 2); for (let i = 0; i < n; i++) (PF[s[i]] || PF[' ']).split(',').forEach((r, y) => { for (let b = 0; b < 3; b++) if (+r >> (2 - b) & 1) { x.fillStyle = '#fff'; x.beginPath(); x.arc(x0 + (i * 4 + b) * k + 3.5, 6.5 + y * 8.5, 3.3, 0, 7); x.fill(); } }); this.ledT.flipY = true; this.ledT.needsUpdate = true; }
  preload(n) { return this.pre[n] ||= (async () => { const lms = { cor: ['main', 'amb', 'dawn'], home: ['main', 'amb', 'dawn'] }[n] || ['main', 'amb']; const [j, ...im] = await Promise.all([this.L.json(`geo/${n}.json`), ...lms.map(k => this.L.img(`lm/${n}_${k}.webp`))]); await this.core(); const lm = {}; lms.forEach((k, i) => lm[k] = this.lt(im[i])); const z = this.z[n] = new (n === 'cor' ? Corridor : Zone)(this, n, j, lm); return z; })(); }
  /** 승강장: 홀 쪽 문짝과 층 표시기 */
  hall(n, k = 0) {
    const z = this.z[n], m = z.marks.elev; if (n === 'cor') return { x: m[0] + k * 6, z: 0, yaw: 0, set: e => z.open.set(k, e), k }; if (z.H) return z.H;
    const g = new T.Group(); g.position.set(m[0], 0, m[2]); g.rotation.y = m[3]; const M = this.eng.mat('metalpaint', z.U, { dyn: 1, tint: [.52, .6, .57], g: .8 }), G2 = box(.476, 2.1, .03), hd = [-1, 1].map(s => { const p = new T.Mesh(G2, M); p.position.set(s * .238, 1.05, .075); g.add(p); return p; }); const w = new T.Mesh(signGeo(this.meta, 'ev_warn', .2), this.eng.mat('signA', z.U, { dyn: 1, blend: 1 })); w.position.set(-.02, .42, -.0165); hd[0].add(w); const q = z.marks.ind, l = new T.Mesh(this.ledGeo, this.ledMat(z.U)); l.position.set(0, q[1], -.026); g.add(l); z.root.add(g);
    return z.H = { x: m[0], z: m[2], yaw: m[3], set: e => { hd[0].position.x = -.238 - .47 * e; hd[1].position.x = .238 + .47 * e; } };
  }
  /** 보이는 존 바꾸기 */
  show(n) { for (const k in this.z) this.z[k].root.visible = k === n; this.cur = this.z[n]; this.out.root.visible = n === 'cor'; return this.cur; }
  update(dt, cam) { this.out.update(cam); this.cur?.update(dt, cam); this.car?.update(dt, cam); }
  /** 원 vs 사각형 충돌 */
  collide(p, r) {
    const S = [...this.cur.walls(p), ...(this.extra || [])]; if (this.car.H && this.car.root.visible) S.push(...this.car.solids()); for (let it = 0; it < 3; it++) for (const s of S) { if (!s.on || s.h < .12) continue; const [a, b, c, d] = s.r, x = clamp(p.x, a, c), z = clamp(p.z, b, d); let dx = p.x - x, dz = p.z - z; const q = dx * dx + dz * dz; if (q >= r * r) continue; if (q > 1e-9) { const l = Math.sqrt(q); p.x = x + dx / l * r; p.z = z + dz / l * r; } else { const m = [p.x - a, c - p.x, p.z - b, d - p.z], i = m.indexOf(Math.min(...m)); if (i === 0) p.x = a - r; else if (i === 1) p.x = c + r; else if (i === 2) p.z = b - r; else p.z = d + r; } }
  }
  /** a→b 사이를 벽이 가리는가 */
  blocked(a, b) { const S = this.cur.name === 'cor' ? [] : this.cur.walls(a); const dx = b.x - a.x, dz = b.z - a.z; for (const s of S) { if (!s.on || s.h < 2 || s.soft) continue; const [x0, z0, x1, z1] = s.r; let t0 = 0, t1 = 1; for (const [o, d, l, h] of [[a.x, dx, x0, x1], [a.z, dz, z0, z1]]) { if (Math.abs(d) < 1e-6) { if (o < l || o > h) { t0 = 2; break; } } else { let u = (l - o) / d, v = (h - o) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); } } if (t0 < t1 && t0 < 1) return true; } return false; }
}
