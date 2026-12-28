// 하교시각 — renderer: baked light layers + box-projected probes + volumetrics + film post
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { Reflector } from '../lib/Reflector.js';
export { THREE };

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/* ---------- box-projected environment reflections ---------- */
THREE.ShaderChunk.envmap_physical_pars_fragment = THREE.ShaderChunk.envmap_physical_pars_fragment
  .replace('vec3 getIBLIrradiance(', `
  #ifdef USE_BPC
    uniform vec3 uPPos, uPMin, uPMax;
    vec3 bpc(vec3 r){ vec3 a=(uPMax-vWPos)/r, b=(uPMin-vWPos)/r, m=max(a,b); float d=min(min(m.x,m.y),m.z); return normalize(vWPos+r*max(d,.01)-uPPos); }
  #endif
  vec3 getIBLIrradiance(`)
  .replace('vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );', `
  #ifdef USE_BPC
    vec4 envMapColor = textureCubeUV( envMap, bpc(reflectVec), roughness );
  #else
    vec4 envMapColor = textureCubeUV( envMap, reflectVec, roughness );
  #endif`);

export const ROOMS = { // probe centre + projection box
  c1a: [0, 12.35, 0, 3, 0, 2.6], c1b: [12.35, 24.7, 0, 3, 0, 2.6], c1c: [24.7, 37, 0, 3, 0, 2.6],
  c2a: [0, 12.35, 3.5, 6.5, 0, 2.6], c2b: [12.35, 24.7, 3.5, 6.5, 0, 2.6], c2c: [24.7, 37, 3.5, 6.5, 0, 2.6],
  ent: [5, 14, 0, 3, 2.6, 9.6], staff: [14, 23, 0, 3, 2.6, 9.6], inf: [23, 28.5, 0, 3, 2.6, 9.6], bro: [28.5, 32, 0, 3, 2.6, 9.6],
  a: [5, 14, 3.5, 6.5, 2.6, 9.6], b: [14, 23, 3.5, 6.5, 2.6, 9.6], sci: [23, 32, 3.5, 6.5, 2.6, 9.6],
  sw: [0, 5, 0, 6.5, 2.6, 9.6], se: [32, 37, 0, 6.5, 2.6, 9.6]
};
export const roomAt = (x, y, z) => {
  const f2 = y > 2.6;
  if (z < 2.6) return (f2 ? 'c2' : 'c1') + (x < 12.35 ? 'a' : x < 24.7 ? 'b' : 'c');
  if (x < 5) return 'sw'; if (x > 32) return 'se';
  if (f2) return x < 14 ? 'a' : x < 23 ? 'b' : 'sci';
  return x < 14 ? 'ent' : x < 23 ? 'staff' : x < 28.5 ? 'inf' : 'bro';
};
// light layer colours: moon, hydrant red, fluorescent, warm(candle/lamp), exit green, sky
const LC = [[.50, .70, 1.0], [1.0, .085, .035], [.86, 1.0, .90], [1.0, .52, .20], [.10, 1.0, .42], [.30, .44, .68]];
export const LV = { moon: 1.05, red: 1.0, fluo: 0, warm: 0, exit: .8, sky: .85 };

const BAKE_P = `
uniform vec3 uL[6]; centroid varying vec3 vA0, vA1;
vec3 bakedLight(){ vec3 a=clamp(vA0,0.,1.), b=clamp(vA1,0.,1.); a*=a*a; b*=b*b; return a.r*uL[0]+a.g*uL[1]+a.b*uL[2]+b.r*uL[3]+b.g*uL[4]+b.b*uL[5]; }`;
const BAKE_L = `
uniform vec3 uL[6]; uniform sampler2D uLM0,uLM1; varying vec2 vLm;
vec3 bakedLight(){ vec3 a=texture2D(uLM0,vLm).rgb, b=texture2D(uLM1,vLm).rgb; a*=a*a; b*=b*b; return a.r*uL[0]+a.g*uL[1]+a.b*uL[2]+b.r*uL[3]+b.g*uL[4]+b.b*uL[5]; }`;
const BAKE_D = `
uniform vec3 uAC[6];
vec3 bakedLight(){ vec3 n=inverseTransformDirection(normal,viewMatrix), q=n*n; return q.x*(n.x>0.?uAC[0]:uAC[1])+q.y*(n.y>0.?uAC[2]:uAC[3])+q.z*(n.z>0.?uAC[4]:uAC[5]); }`;

export class Engine {
  constructor(canvas, opt = {}) {
    this.mobile = opt.mobile; this.q = opt.quality || (opt.mobile ? 0 : 2);
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opt.keep });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = true; r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(68, 1, .06, 120);
    this.time = { value: 0 }; this.groups = {}; this.roomU = {}; this.mats = {}; this.dyn = {}; this.tex = {}; this.probeRT = {}; this.pend = [];
    this.fx = { fear: 0, damage: 0, black: 0, glitch: 0, mirror: 0, white: 0, sepia: 0, flash: 0 };
    this.scale = 1; this.maxPR = this.q == 0 ? 1 : this.q == 1 ? 1.25 : 1.5; this.ft = 16;
    for (const k in ROOMS) { const g = this.groups[k] = new THREE.Group(); this.scene.add(g); this.roomU[k] = { L: LC.map(() => V3(0, 0, 0)), warm: 1, fluo: 1, red: 1 }; }
    this.initPost(); this.initLights(); addEventListener('resize', () => this.resize());
  }
  /* ================= loading: assets ship in a few packs so progress is real bytes ================= */
  async packs(base, onp) {
    const I = await fetch(base + 'pack/index.json', { cache: 'no-cache' }).then(r => { if (!r.ok) throw Error('index ' + r.status); return r.json(); }); this.I = I; const total = I.size.concat(Object.values(I.img)).reduce((a, b) => a + b, 0); let got = 0; this.tick = n => { got += n; onp(got / total); };
    const B = await Promise.all(I.size.map(async (n, i) => { for (let t = 0; ; t++) { let mine = 0; try { const r = await fetch(`${base}pack/p${i}.bin`); if (!r.ok) throw Error(`pack ${i} ${r.status}`); const u = new Uint8Array(n); if (r.body && r.body.getReader) { const d = r.body.getReader(); for (; ;) { const { done, value } = await d.read(); if (done) break; u.set(value, mine); mine += value.length; got += value.length; onp(got / total); } } else { u.set(new Uint8Array(await r.arrayBuffer())); mine = n; got += n; onp(got / total); } if (mine != n) throw Error('pack ' + i); return u.buffer; } catch (e) { got -= mine; if (t >= 2) throw e; } } }));
    this.file = n => { const f = I.files[n]; if (!f) throw Error('no file ' + n); return B[f[0]].slice(f[1], f[1] + f[2]); }; this.json = n => JSON.parse(new TextDecoder().decode(this.file(n)));
  }
  async load(base, onp) {
    await this.packs(base, onp); const J = async u => this.json(u), B = async u => this.file(u);
    const W = this.W = await J('mdl/world.json'), X = await J('mdl/extra.json'); Object.assign(W.mats, X.mats); Object.assign(W.dyn, X.dyn); W.mats.bbB.d = 'bb4.jpg'; let bin, probe;
    const files = new Set(['lm0.jpg', 'lm1.jpg', 'bb1.jpg', 'bb2.jpg', 'bb3.jpg', 'bb4.jpg', 'gh_strand.png']);
    for (const m of Object.values(W.mats)) for (const k of 'dnr') if (m[k]) files.add(m[k]);
    for (const c of ['gh', 'f1', 'm1', 'm2']) { files.add(c + '_head.jpg'); files.add(c + '_body.jpg'); files.add(c + '_body_n.jpg'); files.add(c + '_head_n.jpg'); if (c != 'm2') files.add(c + '_opac.png'); }
    const tasks = [...files].map(f => () => this.loadTex(base, f));
    tasks.push(async () => { bin = await B('mdl/world.bin'); }, async () => { probe = await B('mdl/probe.bin'); });
    this.chars = {}; const gl = new GLTFLoader();
    for (const c of ['ghost', 'f1', 'm1', 'm2']) tasks.push(async () => { const b = await B('mdl/' + c + '.glb'); this.chars[c] = await gl.parseAsync(b, ''); });
    if (this.extraTasks) tasks.push(...this.extraTasks);
    let i = 0; const run = async () => { while (i < tasks.length) { const t = tasks[i++]; await t(); } };
    await Promise.all(Array.from({ length: 10 }, run));
    this.PB = new Uint8Array(probe); this.build(bin); this.build(await B('mdl/extra.bin'), X.meshes); this.buildSky(); this.buildChars(); this.file = null; this.sheets = null;
  }
  sheet(base, f) { // one JPEG holds colour | normal | AO-rough-metal of a material
    const S = this.sheets = this.sheets || {}; if (S[f]) return S[f]; return S[f] = (async () => { let b; for (let t = 0; ; t++) { try { const r = await fetch(base + 'tex/' + f); if (!r.ok) throw Error(f + ' ' + r.status); b = await r.blob(); break; } catch (e) { if (t >= 2) throw e; } } this.tick(this.I.img[f]); const u = URL.createObjectURL(b); return new Promise((ok, no) => { const im = new Image(); im.onload = () => { ok(im); setTimeout(() => URL.revokeObjectURL(u), 9e3); }; im.onerror = () => no(Error('image ' + f)); im.src = u; }); })();
  }
  async loadTex(base, name) {
    const q = this.I.rect[name] || (name == 'bb4.jpg' && [name]); if (!q) throw Error('no texture ' + name); const im = await this.sheet(base, q[0]); const w = q[3] || im.width, h = q[4] || im.height;
    const keep = /^(lm|bb|decal|kok|painted_pl|terrazzo|gh_)/.test(name), nr = /_[nr]\.jpg$/.test(name), small = this.q == 0 && !keep && (w > 512 || nr && w > 256); let src = im;
    if (small || q.length > 1) { const c = document.createElement('canvas'); c.width = small ? w / 2 : w; c.height = small ? h / 2 : h; c.getContext('2d').drawImage(im, q[1] || 0, q[2] || 0, w, h, 0, 0, c.width, c.height); src = c; }
    const t = new THREE.Texture(src); t.flipY = false; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = this.q == 0 ? 2 : 8;
    t.colorSpace = /(_d|bb\d|decal|kokkuri|_head|_body|_opac|_strand)\.(jpg|png)$/.test(name) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    if (name.startsWith('lm')) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; }
    t.needsUpdate = true; this.tex[name] = t; this.r.initTexture(t); const W = src.width, H = src.height; t.image = { width: W, height: H }; if (src != im) src.width = src.height = 0;
  }
  mat(m, group, kind) {
    const key = m + '|' + group + '|' + kind; if (this.mats[key]) return this.mats[key];
    const d = this.W.mats[m], T = n => n ? this.tex[n] : null; let M;
    if (d.gl) {
      M = new THREE.MeshStandardMaterial({ color: 0x0a1214, transparent: true, opacity: m == 'glass' ? .30 : .22, roughness: .1, metalness: 0, depthWrite: false, side: THREE.DoubleSide });
      M.envMapIntensity = 5; M.userData.glass = 1;
    } else if (d.em == 'tube') { M = new THREE.MeshBasicMaterial({ color: 0x222422 }); M.userData.em = 'tube'; }
    else if (d.em == 'red') { M = new THREE.MeshBasicMaterial({ color: 0xff2008 }); M.userData.em = 'red'; }
    else if (d.em == 'exit') { M = new THREE.MeshBasicMaterial({ map: T(d.d) }); M.userData.em = 'exit'; }
    else if (d.em == 'flame') { M = new THREE.MeshBasicMaterial({ map: T(d.d), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); M.userData.em = 'flame'; }
    else {
      M = new THREE.MeshStandardMaterial({ map: T(d.d), normalMap: T(d.n), roughnessMap: T(d.r), metalnessMap: T(d.r), aoMap: T(d.r), roughness: d.rk, metalness: d.r ? 1 : (d.m || 0) });
      M.color.setRGB(...d.c); M.normalScale.set(1, -1);
      if (d.ds || (kind != 'l' && !m.startsWith('P_') && !d.tr)) M.side = THREE.DoubleSide;
      if (d.tr) { M.transparent = true; M.polygonOffset = true; M.polygonOffsetFactor = -2; M.polygonOffsetUnits = -2; M.alphaTest = .02; }
      if (d.al) { M.alphaTest = .5; M.side = THREE.DoubleSide; }
    }
    M.name = m; M.userData.room = group; this.patch(M, group, kind, d.g); this.mats[key] = M; return M;
  }
  patch(M, group, kind, grunge) {
    if (M.isMeshBasicMaterial) return;
    const U = this.roomU[group], P = ROOMS[group] || ROOMS.c1a, self = this;
    M.defines = { ...(M.defines || {}), USE_BPC: 1 }; if (grunge) M.defines.GRUNGE = 1;
    const pu = M.userData.pu = { uPPos: { value: V3((P[0] + P[1]) / 2, P[2] + 1.5, (P[4] + P[5]) / 2) }, uPMin: { value: V3(P[0], P[2], P[4]) }, uPMax: { value: V3(P[1], P[3], P[5]) } };
    const ac = kind == 'd' ? (M.userData.AC = Array.from({ length: 6 }, () => V3(0, 0, 0))) : null;
    M.onBeforeCompile = s => {
      Object.assign(s.uniforms, pu);
      if (kind == 'd') s.uniforms.uAC = { value: ac }; else s.uniforms.uL = { value: U.L };
      if (kind == 'l') { s.uniforms.uLM0 = { value: self.tex['lm0.jpg'] }; s.uniforms.uLM1 = { value: self.tex['lm1.jpg'] }; }
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        varying vec3 vWPos; ${kind == 'v' ? 'attribute vec4 aL0,aL1; centroid varying vec3 vA0,vA1;' : kind == 'l' ? 'attribute vec2 aLm; varying vec2 vLm;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>
        vWPos=(modelMatrix*vec4(transformed,1.)).xyz; ${kind == 'v' ? 'vA0=aL0.xyz; vA1=aL1.xyz;' : kind == 'l' ? 'vLm=aLm;' : ''}`);
      let f = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWPos;').replace('#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>\n${kind == 'v' ? BAKE_P : kind == 'l' ? BAKE_L : BAKE_D}`)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          vec3 bk=bakedLight(); irradiance+=bk*3.14159265; iblIrradiance=vec3(0.);
          float so=clamp(dot(bk,vec3(.4,.4,.2))*14.+.22,0.,1.); radiance*=mix(so,1.,.35);`);
      if (kind != 'l' && kind != 'v') f = f.replace('vec3 bakedLight(){', 'vec3 bakedLight_(vec3 normal){').replace('vec3 bk=bakedLight();', 'vec3 bk=bakedLight_(normal);');
      if (grunge) f = f.replace('#include <map_fragment>', `#include <map_fragment>
          { vec3 g=texture2D(map,vMapUv*.13+.31).rgb; float gl=dot(g,vec3(.33))/.62; float h=mod(vWPos.y,3.5); diffuseColor.rgb*=mix(1.,clamp(gl*gl,.5,1.12),.8)*mix(.62,1.,smoothstep(0.,.34,h))*mix(.80,1.,smoothstep(3.02,2.72,h)); }`);
      s.fragmentShader = f;
    };
    M.customProgramCacheKey = () => kind + (grunge ? 'g' : '');
  }
  build(bin, meshes = this.W.meshes) {
    const W = this.W, g8 = new Uint8Array(bin);
    for (const m of meshes) {
      const n = m.n, q = new Uint16Array(bin, m.p, n * 3), P = new Float32Array(n * 3), N = new Int8Array(bin.slice(m.nn, m.nn + n * 3)), uq = new Uint16Array(bin, m.uv, n * 2), U = new Float32Array(n * 2), N4 = new Int8Array(n * 4);
      const s = m.sc / 65535; for (let i = 0; i < n; i++) { for (let c = 0; c < 3; c++) { P[i * 3 + c] = q[i * 3 + c] * s + m.mn[c]; N4[i * 4 + c] = N[i * 3 + c]; } U[i * 2] = uq[i * 2] / 65535 * m.us[0] + m.u0[0]; U[i * 2 + 1] = uq[i * 2 + 1] / 65535 * m.us[1] + m.u0[1]; }
      if (m.m == 'decal' && m.g == 'b') for (let i = 0; i < n; i++) { if (U[i * 2 + 1] > .128) continue; const u = U[i * 2]; if (u < .0905) U[i * 2] += .181640625; else if (u > .637 && u < .7265) U[i * 2] -= .181640625; } // B반 붓글씨에서 '水野'를 뺀다 (A반에만 있어야 한다)
      const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.BufferAttribute(P, 3)); G.setAttribute('normal', new THREE.BufferAttribute(N4, 4, true)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2));
      if (m.k == 'l') G.setAttribute('aLm', new THREE.BufferAttribute(new Uint16Array(bin.slice(m.l, m.l + n * 4)), 2, true));
      else if (m.l !== undefined) { const L = g8.subarray(m.l, m.l + n * 6), a = new Uint8Array(n * 4), b = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) { a[i * 4 + c] = L[i * 6 + c]; b[i * 4 + c] = L[i * 6 + 3 + c]; } G.setAttribute('aL0', new THREE.BufferAttribute(a, 4, true)); G.setAttribute('aL1', new THREE.BufferAttribute(b, 4, true)); }
      const I = m.i32 ? new Uint32Array(bin.slice(m.i, m.i + m.ni * 4)) : new Uint16Array(bin.slice(m.i, m.i + m.ni * 2)); G.setIndex(new THREE.BufferAttribute(I, 1));
      const md = W.mats[m.m];
      if (m.k != 'd') { const o = new THREE.Mesh(G, this.mat(m.m, m.g, m.k)); this.setup(o, md); this.groups[m.g].add(o); }
      else {
        const D = W.dyn[m.d]; let e = this.dyn[m.d]; const c = D.pivot, rm = this.zone(D.room, c);
        if (!e) { e = this.dyn[m.d] = new THREE.Group(); e.name = m.d; e.userData = { ...D, zone: rm }; e.position.set(...c); if (!D.local) this.groups[rm].add(e); }
        if (m.m == 'mirror') { this.mkMirror(e, G); continue; }
        const o = new THREE.Mesh(G, m.l === undefined || D.kind == 'exit' ? this.mat(m.m, rm + '#' + m.d, 'd') : this.mat(m.m, rm, 'v')); this.setup(o, md); e.add(o);
      }
    }
  }
  zone(r, c) { return r == 'c1' || r == 'c2' ? r + (c[0] < 12.35 ? 'a' : c[0] < 24.7 ? 'b' : 'c') : r; }
  setup(o, md) { const no = md.gl || md.em || md.tr; o.castShadow = !no; o.receiveShadow = !md.em && !md.gl; o.matrixAutoUpdate = true; if (md.gl) o.renderOrder = 5; if (md.tr) o.renderOrder = 2; }
  mkMirror(e, G) {
    const pg = new THREE.PlaneGeometry(2.04, 1.99), s = this.q == 0 ? 384 : 768, m = this.mirror = new Reflector(pg, { textureWidth: s, textureHeight: s, clipBias: .003, multisample: 0, color: 0x9fb0ad });
    m.material.fragmentShader = `uniform vec3 color; uniform sampler2D tDiffuse; varying vec4 vUv; uniform float uT;
      void main(){ vec2 p=vUv.xy/vUv.w; p+=vec2(sin(p.y*40.+uT*2.),cos(p.x*34.+uT*1.7))*uT*.0; vec4 b=texture2D(tDiffuse,p); float v=smoothstep(.0,.25,min(min(p.x,1.-p.x),min(p.y,1.-p.y))); gl_FragColor=vec4(b.rgb*color*2.1*mix(.6,1.,v)+vec3(.001,.002,.002),1.); }`;
    m.material.uniforms.uT = { value: 0 }; const orig = m.onBeforeRender; this.mirrorOn = false; const self = this;
    m.onBeforeRender = function (r, s, c) { if (self.mirrorOn && !self.inProbe) { const h = self.onMirror; h && h(true); const ae = r.shadowMap.autoUpdate; orig.call(this, r, s, c); r.shadowMap.autoUpdate = ae; h && h(false); } };
    m.rotation.y = Math.PI; m.position.set(0, .025, -.003); e.add(m); e.userData.kind = 'mirror';
  }
  /* ================= sky ================= */
  buildSky() {
    this.skyU = { t: this.time, uF: { value: 0 }, uDawn: { value: 0 } };
    const m = this.sky = new THREE.Mesh(new THREE.SphereGeometry(90, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: this.skyU, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform float t,uF,uDawn;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);} float fb(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.1;a*=.5;}return s;}
      void main(){ vec3 r=normalize(d); vec3 md=normalize(vec3(-.42,.62,-.78)); float el=r.y;
        vec3 c=mix(vec3(.030,.052,.088),vec3(.006,.012,.030),smoothstep(-.05,.7,el)); vec2 p=r.xz/(abs(el)+.18); float cl=fb(p*1.3+vec2(t*.012,0.)); float md1=max(dot(r,md),0.);
        c+=vec3(.30,.40,.55)*pow(md1,28.)*.55+vec3(.16,.22,.32)*pow(md1,5.)*.22; float disk=smoothstep(.99935,.9996,md1); c+=vec3(1.,.96,.85)*disk*3.2*(.75+.25*n(r.xy*70.));
        c=mix(c,c*.55+vec3(.05,.07,.10)*(pow(md1,6.)*2.+.18),smoothstep(.42,.78,cl)*.9); c+=vec3(.55,.62,.85)*uF*(.35+cl);
        vec3 dw=mix(vec3(1.0,.52,.28),vec3(.35,.45,.70),smoothstep(0.,.5,el))*1.5; c=mix(c,dw,uDawn);
        float az=atan(r.z,r.x); float tr=.03+.13*fb(vec2(az*7.,2.))+.05*n(vec2(az*60.,1.))+.02*n(vec2(az*160.,4.)); float bl=step(.35,fract(az*1.1+.2))*step(fract(az*1.1+.2),.62)*.13; float ho=max(tr,bl*step(0.,-r.z));
        float k=smoothstep(ho+.006,ho-.006,el); c=mix(c,mix(vec3(.0035,.006,.008),vec3(.10,.06,.05),uDawn),k); c=mix(c,vec3(.012,.018,.022)*(1.-uDawn)+uDawn*vec3(.25,.17,.12),smoothstep(.02,-.25,el)*.8);
        gl_FragColor=vec4(c,1.);}` })); m.frustumCulled = false; m.renderOrder = -10; m.position.set(18, 3, 5); this.scene.add(m);
    // 유리창 밖 실루엣 달빛은 레이마칭 패스에서 처리
  }
  /* ================= characters ================= */
  charMat(tag, name) {
    const k = name.split('_').pop().split('.')[0], T = this.tex; let M;
    if (k == 'opacity') M = new THREE.MeshStandardMaterial({ map: T[tag + '_opac.png'], alphaTest: .35, side: THREE.DoubleSide, roughness: .55 });
    else if (k == 'strand') M = new THREE.MeshStandardMaterial({ map: T['gh_strand.png'], alphaTest: .3, side: THREE.DoubleSide, roughness: .42 });
    else M = new THREE.MeshStandardMaterial({ map: T[`${tag}_${k}.jpg`], normalMap: T[`${tag}_${k}_n.jpg`], roughness: k == 'head' ? .52 : .8 });
    M.normalScale.set(1, -1); M.name = tag + k; this.patch(M, 'a', 'd'); return M;
  }
  buildChars() {
    for (const [c, tag] of [['ghost', 'gh'], ['f1', 'f1'], ['m1', 'm1'], ['m2', 'm2']]) {
      const g = this.chars[c], root = new THREE.Group(); root.add(g.scene); g.root = root; const ms = []; g.scene.traverse(o => { if (o.isMesh) { o.material = this.charMat(tag, o.material.name); o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; ms.push(o.material); } });
      g.mats = ms; g.mixer = new THREE.AnimationMixer(g.scene); g.act = {}; for (const a of g.animations) { if (/^(limp|run|walk)$/.test(a.name)) for (const t of a.tracks) if (/Pelvis\.position$/.test(t.name)) for (let i = 0; i < t.values.length; i += 3) t.values[i] = 0; /* the game moves her; the clip must walk on the spot */ g.act[a.name] = g.mixer.clipAction(a); } root.visible = false; this.scene.add(root);
      g.bones = {}; g.scene.traverse(o => { if (o.isBone) g.bones[o.name] = o; });
    }
  }
  /* ================= ambient cube probes for moving things ================= */
  probeAt(x, y, z, out) {
    const { x: X, y: Y, z: Z } = this.W.probe, B = this.PB, R = this.W.rng, U = this.roomU[roomAt(x, y, z)].L, nx = X.length, nz = Z.length;
    const fx = Math.max(0, Math.min(nx - 1.001, x - X[0])), ix = fx | 0, tx = fx - ix; let iz = 0; while (iz < nz - 2 && z > Z[iz + 1]) iz++; const tz = Math.max(0, Math.min(1, (z - Z[iz]) / (Z[iz + 1] - Z[iz])));
    const iy = y > 4.55 ? 3 : y > 2.7 ? 2 : y > 1.05 ? 1 : 0;
    for (let f = 0; f < 6; f++) {
      let r = 0, g = 0, b = 0; for (let k = 0; k < 4; k++) {
        const a = k & 1, c = k >> 1, w = (a ? tx : 1 - tx) * (c ? tz : 1 - tz); if (w < .001) continue; const o = (((iy * nz + iz + c) * nx + ix + a) * 6 + f) * 6;
        for (let l = 0; l < 6; l++) { const v = B[o + l] / 255, e = v * v * v * w; r += e * U[l].x; g += e * U[l].y; b += e * U[l].z; }
      } out[f].set(r, g, b);
    }
  }
  lightDyn(o, x, y, z, mats) { const t = this._ac || (this._ac = Array.from({ length: 6 }, () => V3(0, 0, 0))); this.probeAt(x, y, z, t); const rm = roomAt(x, y, z), P = ROOMS[rm]; const f = M => { if (!M.userData.AC) return; for (let i = 0; i < 6; i++) M.userData.AC[i].copy(t[i]); M.userData.pu.uPPos.value.set((P[0] + P[1]) / 2, P[2] + 1.5, (P[4] + P[5]) / 2); M.userData.pu.uPMin.value.set(P[0], P[2], P[4]); M.userData.pu.uPMax.value.set(P[1], P[3], P[5]); const e = this.probeRT[rm]; if (e && M.envMap != e.texture) { M.envMap = e.texture; } }; if (mats) mats.forEach(f); else o.traverse(m => m.isMesh && m.material && f(m.material)); }
  /* reflection probes, captured from the baked scene itself */
  capture(room) {
    if (!this.pm) this.pm = new THREE.PMREMGenerator(this.r); const P = ROOMS[room], stair = room[0] == 's' && room != 'sci' && room != 'staff', s = this.q == 0 ? 64 : 128;
    const vis = {}; for (const k in this.groups) { vis[k] = this.groups[k].visible; this.groups[k].visible = true; } const f = this.flash.intensity, b = this.bounce.intensity, sp = this.spare.intensity, cv = []; this.flash.intensity = this.bounce.intensity = this.spare.intensity = 0; for (const c in this.chars) { cv.push([c, this.chars[c].root.visible]); this.chars[c].root.visible = false; }
    this.inProbe = true; const old = this.probeRT[room], au = this.r.shadowMap.autoUpdate; this.r.shadowMap.autoUpdate = false;
    const rt = this.pm.fromScene(this.scene, 0, .1, 60, { size: s, position: V3((P[0] + P[1]) / 2, P[2] + (stair ? 3.6 : 1.5), (P[4] + P[5]) / 2) });
    this.inProbe = false; this.r.shadowMap.autoUpdate = au; this.flash.intensity = f; this.bounce.intensity = b; this.spare.intensity = sp; for (const k in vis) this.groups[k].visible = vis[k]; cv.forEach(([c, v]) => this.chars[c].root.visible = v);
    this.probeRT[room] = rt; for (const k in this.mats) { const M = this.mats[k]; if (M.isMeshStandardMaterial && M.userData.room.split('#')[0] == room) M.envMap = rt.texture; }
    if (old) setTimeout(() => old.dispose(), 100);
  }
  dummyEnv() { this.pm = this.pm || new THREE.PMREMGenerator(this.r); const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial())); this.env0 = this.pm.fromScene(s, 0, .1, 10, { size: this.q == 0 ? 64 : 128, position: V3(5, 0, 0) }).texture; for (const k in this.mats) if (this.mats[k].isMeshStandardMaterial) this.mats[k].envMap = this.env0; }
  recapture() { this.pend = Object.keys(ROOMS); }
  /* ================= lights ================= */
  initLights() {
    const L = this.flash = new THREE.SpotLight(0xffe0ae, 0, 26, .60, .8, 1.45); L.castShadow = true; const s = this.q == 0 ? 512 : 1024; L.shadow.mapSize.set(s, s); L.shadow.camera.near = .12; L.shadow.camera.far = 18; L.shadow.bias = -.0012; L.shadow.normalBias = .012; L.shadow.radius = 2.2;
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'), im = x.createImageData(256, 256); // reflector-ring cookie of a cheap 80s torch
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { const u = (i - 128) / 128, v = (j - 128) / 128, r = Math.hypot(u, v), a = Math.atan2(v, u); let k = .42 + .75 * Math.exp(-r * r * 9) + .20 * Math.exp(-(((r - .52) / .05) ** 2)) + .10 * Math.exp(-(((r - .74) / .035) ** 2)) + .035 * Math.sin(a * 9 + r * 14) + .03 * Math.sin(a * 23 - r * 30); k *= r > .98 ? 0 : 1 - Math.pow(r, 7); k = Math.max(0, Math.min(1.3, k)) / 1.3 * 255; const o = (j * 256 + i) * 4; im.data[o] = k; im.data[o + 1] = k * (1 - .05 * r); im.data[o + 2] = k * (1 - .16 * r); im.data[o + 3] = 255; }
    x.putImageData(im, 0, 0); L.map = new THREE.CanvasTexture(c); L.map.colorSpace = THREE.SRGBColorSpace; this.scene.add(L, L.target);
    this.bounce = new THREE.PointLight(0xffcf9a, 0, 5, 1.6); this.scene.add(this.bounce); // fake GI from the lit spot
    this.spare = new THREE.PointLight(0xffa050, 0, 6, 1.8); this.scene.add(this.spare);
  }
  updateLayers() {
    const R = this.W.rng, base = [LV.moon, LV.red, LV.fluo, LV.warm, LV.exit, LV.sky + this.fx.flash * 5.5];
    for (const k in this.roomU) { const U = this.roomU[k], m = [1, U.red, U.fluo, U.warm, 1, 1]; for (let i = 0; i < 6; i++) { const v = base[i] * m[i] * R[i]; U.L[i].set(LC[i][0] * v, LC[i][1] * v, LC[i][2] * v); } }
    this.skyU.uF.value = this.fx.flash * .8;
    for (const k in this.mats) { const M = this.mats[k], e = M.userData.em; if (!e) continue; const U = this.roomU[M.userData.room.split('#')[0]]; if (e == 'tube') { const v = LV.fluo * U.fluo; M.color.setRGB(.012 + v * 3.2, .016 + v * 3.7, .016 + v * 3.3); } else if (e == 'red') { const v = LV.red * U.red; M.color.setRGB(.02 + 5 * v, .003 + .22 * v, .002 + .08 * v); } else if (e == 'exit') { const v = .06 + LV.exit * 1.25; M.color.setRGB(v * .8, v, v * .86); } else if (e == 'flame') { const v = LV.warm * U.warm; M.color.setRGB(9 * v, 5.4 * v, 2.2 * v); M.visible = v > .02; } }
  }
  /* ================= post ================= */
  initPost() {
    const fs = this.fs = { cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc: new THREE.Scene() }; fs.q = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); fs.q.frustumCulled = false; fs.sc.add(fs.q);
    const sh = (u, f) => new THREE.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;\n' + f });
    this.pDown = sh({ t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, `uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=texture2D(t,v).rgb*.5;c+=(texture2D(t,v+px*vec2(1,1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,-1)).rgb)*.125;if(th>0.){c=min(c,vec3(14.));float l=max(c.r,max(c.g,c.b));c*=smoothstep(th*.35,th*1.6,l);}gl_FragColor=vec4(c,1.);}`);
    this.pUp = sh({ t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .8 } }, `uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,v).rgb*.25;c+=(texture2D(t,v+px*vec2(1,0)).rgb+texture2D(t,v-px*vec2(1,0)).rgb+texture2D(t,v+px*vec2(0,1)).rgb+texture2D(t,v-px*vec2(0,1)).rgb)*.125;c+=(texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+px*vec2(1,-1)).rgb+texture2D(t,v+px*vec2(-1,1)).rgb)*.0625;gl_FragColor=vec4(texture2D(b,v).rgb+c*k,1.);}`);
    // volumetric moonlight (analytic window test) + torch beam
    this.pVol = sh({ dT: { value: null }, iP: { value: new THREE.Matrix4() }, iV: { value: new THREE.Matrix4() }, cp: { value: V3() }, t: this.time, moon: { value: 1 }, fl: { value: V3() }, fp: { value: V3() }, fd: { value: V3() }, fz: { value: 0 }, amb: { value: V3() }, sd: { value: 0 } }, `
      uniform sampler2D dT;uniform mat4 iP,iV;uniform vec3 cp,fl,fp,fd,amb;uniform float t,moon,fz,sd;
      float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));} float n(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
      float box(float x,float a,float b,float s){return smoothstep(a-s,a+s,x)*smoothstep(b+s,b-s,x);}
      float win(vec3 p){ float f=p.y>3.25?3.5:0.; if(p.x<0.||p.x>37.||p.y<0.||p.y>6.5)return 0.; float r=0.;
        if(p.z<4.5&&p.z>0.){ float k=p.z/.78; float x=p.x-.42*k,y=p.y+.62*k-f; float m=mod(x-.7,3.); float s=.05+.16*k; r+=(box(m,0.,1.2,s*.6)+box(m,1.2,2.4,s*.6))*box(y,.98,2.42,s)*exp(-k*.55); if(p.z>2.6)r*=.25; }
        if(p.z>5.6&&p.z<9.6&&p.x>5.&&p.x<32.&&(f>0.||(p.x>14.&&p.x<23.))){ float k=(9.6-p.z)/.74; float x=p.x-.30*k,y=p.y+.66*k-f; float m=mod(x-5.3,3.); float s=.06+.15*k; r+=(box(m,.42,1.2,.09)+box(m,1.2,1.98,.09))*box(y,.88,2.47,s)*.8*exp(-k*.5); }
        return r; }
      void main(){ float z=texture2D(dT,v).x; vec4 q=iP*vec4(v*2.-1.,z*2.-1.,1.); q/=q.w; vec3 w=(iV*q).xyz; vec3 d=w-cp; float L=min(length(d),26.); d=normalize(d); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+sd);
        vec3 a=vec3(0.); float ph=.55+.9*pow(max(dot(d,normalize(vec3(-.42,.62,-.78))),0.),4.); const int N=STEPS; float dt=L/float(N); float T=1.;
        for(int i=0;i<N;i++){ float s=(float(i)+j)*dt; vec3 p=cp+d*s; float du=.55+.9*n(p*1.7+vec3(t*.05,-t*.03,t*.02))*n(p*5.+vec3(0.,t*.08,0.)); vec3 e=amb*.6; if(moon>.001)e+=vec3(.50,.70,1.)*win(p)*moon*ph;
          vec3 l=p-fp; float r=length(l)+.001; float c=dot(l/r,fd); if(c>.78) e+=fl*pow(smoothstep(.825,.995,c),1.6)/(r*r*.55+.45)*smoothstep(16.,4.,r)*smoothstep(.05,.7,r);
          a+=e*du*dt*T; T*=exp(-dt*.022);} gl_FragColor=vec4(a*.075,T); }`);
    this.pVol.defines = { STEPS: this.q == 0 ? 10 : this.q == 1 ? 18 : 26 };
    this.pBlur = sh({ t: { value: null }, d: { value: new THREE.Vector2() } }, `uniform sampler2D t;uniform vec2 d;void main(){vec4 c=texture2D(t,v)*.28;c+=(texture2D(t,v+d)+texture2D(t,v-d))*.22;c+=(texture2D(t,v+d*2.1)+texture2D(t,v-d*2.1))*.14;gl_FragColor=c;}`);
    this.pFinal = sh({ t: { value: null }, b: { value: null }, vo: { value: null }, tm: this.time, ex: { value: 1 }, res: { value: new THREE.Vector2() }, fear: { value: 0 }, dmg: { value: 0 }, blk: { value: 0 }, gl: { value: 0 }, mir: { value: 0 }, wh: { value: 0 }, sep: { value: 0 }, eye: { value: 0 } }, `
      uniform sampler2D t,b,vo;uniform float tm,ex,fear,dmg,blk,gl,mir,wh,sep,eye;uniform vec2 res;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec3 aces(vec3 x){ x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x; vec3 a=x*(x+.0245786)-.000090537,c=x*(.983729*x+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/c),0.,1.);}
      void main(){ vec2 u=v; if(mir>.5)u.x=1.-u.x; vec2 c=u-.5; float r2=dot(c,c); u=.5+c*(1.-.045*r2+fear*.03*sin(tm*7.)*r2);
        if(gl>.0){ float ln=floor(u.y*90.),k=h(vec2(ln,floor(tm*24.))); u.x+=(k-.5)*gl*.09*step(.72-.3*gl,k); u.y+=gl*.012*sin(tm*60.); }
        float ca=(.0016+.0075*fear+.012*gl)*(.3+r2*3.); vec2 o=c*ca*2.; vec3 s; s.r=texture2D(t,u+o).r; s.g=texture2D(t,u).g; s.b=texture2D(t,u-o).b; vec4 V=texture2D(vo,u); s=s*V.a+V.rgb; s+=texture2D(b,u).rgb*.075;
        s*=ex; s=aces(s*1.05);
        float l=dot(s,vec3(.3,.59,.11)); s=mix(vec3(l),s,.90-.45*fear); // film stock: teal shadows, amber highs
        s+=vec3(-.006,.004,.009)*(1.-smoothstep(0.,.35,l)); s*=mix(vec3(1.),vec3(1.045,1.0,.93),smoothstep(.2,.9,l)); s=mix(s,vec3(l)*vec3(1.08,.95,.76),sep);
        s=pow(max(s,0.),vec3(1./2.2)); s=mix(s,s*s*(3.-2.*s),.22);
        float vg=smoothstep(.95,.18,length(c*vec2(1.,.92))*(1.+.35*fear)); s*=mix(.30,1.,vg); s=mix(s,s*vec3(1.1,.25,.2),dmg*(1.-vg*.7));
        float g=h(gl_FragCoord.xy+fract(tm)*913.)-.5; s+=g*(.050+.11*fear*fear+.2*gl)*(1.-.55*l); s+=(h(vec2(floor(gl_FragCoord.x*.5),floor(tm*18.)))>.99988?.06:0.);
        float ey=abs(c.y)*2.; s*=1.-smoothstep(1.02-eye*1.15,1.10-eye*1.15,ey)*step(.001,eye);
        s=mix(s,vec3(1.,.985,.94),wh); s*=1.-blk; gl_FragColor=vec4(s,1.); }`);
  }
  resize() {
    const w = innerWidth, h = innerHeight, pr = Math.min(devicePixelRatio || 1, this.maxPR) * this.scale, W = Math.max(2, w * pr | 0), H = Math.max(2, h * pr | 0); if (this.W_ == W && this.H_ == H) return; this.W_ = W; this.H_ = H;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.cam.aspect = w / h; this.cam.fov = w < h ? 82 : 66; this.cam.updateProjectionMatrix(); this.rts && this.rts.forEach(x => { x.depthTexture && x.depthTexture.dispose(); x.dispose(); });
    const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, mk = (a, b, p) => new THREE.WebGLRenderTarget(Math.max(2, a | 0), Math.max(2, b | 0), { ...o, ...p });
    this.rt = mk(W, H, { depthBuffer: true, samples: this.q == 0 ? 2 : 4, depthTexture: new THREE.DepthTexture(W, H) }); const k = this.q == 0 ? 3 : 2; this.v0 = mk(W / k, H / k); this.v1 = mk(W / k, H / k); this.bl = []; for (let i = 0, a = W / 2, b = H / 2; i < 5; i++, a /= 2, b /= 2) this.bl.push([mk(a, b), mk(a, b)]);
    this.rts = [this.rt, this.v0, this.v1, ...this.bl.flat()]; this.pFinal.uniforms.res.value.set(W, H);
  }
  pass(m, t) { this.fs.q.material = m; this.r.setRenderTarget(t || null); this.r.render(this.fs.sc, this.fs.cam); }
  render(dt) {
    const r = this.r, c = this.cam; this.time.value += dt; r.info.reset(); if (this.pend.length) this.capture(this.pend.shift()); this.updateLayers(); this.cull();
    if (this.mirror) this.mirror.material.uniforms.uT.value = this.time.value;
    this.fn = (this.fn || 0) + 1; if (this.q == 0) { r.shadowMap.autoUpdate = false; r.shadowMap.needsUpdate = this.fn % 2 == 0; }
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c);
    const U = this.pVol.uniforms; U.dT.value = this.rt.depthTexture; U.iP.value.copy(c.projectionMatrixInverse); U.iV.value.copy(c.matrixWorld); U.cp.value.copy(c.position); U.moon.value = LV.moon * .55; const f = this.flash; const fi = f.visible ? f.intensity * .0042 : 0; U.fl.value.set(f.color.r * fi, f.color.g * fi, f.color.b * fi); U.fp.value.copy(f.position); U.fd.value.copy(f.target.position).sub(f.position).normalize(); U.sd.value = (this.time.value * 7.31) % 1; const rm = this.roomU[roomAt(c.position.x, c.position.y, c.position.z)]; const fv = LV.fluo * rm.fluo; U.amb.value.set(.010 + fv * .05 + this.fx.flash * .06, .015 + fv * .06 + this.fx.flash * .07, .022 + fv * .055 + this.fx.flash * .1);
    this.pass(this.pVol, this.v0); const B = this.pBlur.uniforms; B.t.value = this.v0.texture; B.d.value.set(1.2 / this.v0.width, 0); this.pass(this.pBlur, this.v1); B.t.value = this.v1.texture; B.d.value.set(0, 1.2 / this.v0.height); this.pass(this.pBlur, this.v0);
    const D = this.pDown.uniforms; let s = this.rt; this.bl.forEach(([a], i) => { D.t.value = s.texture; D.px.value.set(1 / s.width, 1 / s.height); D.th.value = i ? 0 : .8; this.pass(this.pDown, a); s = a; });
    const P = this.pUp.uniforms; for (let i = this.bl.length - 2; i >= 0; i--) { P.t.value = s.texture; P.b.value = this.bl[i][0].texture; P.px.value.set(1 / s.width, 1 / s.height); this.pass(this.pUp, this.bl[i][1]); s = this.bl[i][1]; }
    const F = this.pFinal.uniforms, x = this.fx; F.t.value = this.rt.texture; F.b.value = s.texture; F.vo.value = this.v0.texture; F.fear.value = x.fear; F.dmg.value = x.damage; F.blk.value = x.black; F.gl.value = x.glitch; F.mir.value = x.mirror; F.wh.value = x.white; F.sep.value = x.sepia; F.eye.value = x.eye || 0; F.ex.value = this.exposure || 2.6; this.pass(this.pFinal, null);
  }
  cull() {
    const p = this.cam.position, f2 = p.y > 4.4, f1 = p.y < 3.3, st = (p.x < 5.2 || p.x > 31.8), z0 = p.z;
    for (const k in this.groups) { const R = ROOMS[k], c = k[0] == 'c'; let v; if (k == 'sw' || k == 'se') v = Math.abs(p.x - (k == 'sw' ? 2.5 : 34.5)) < 30; else { const up = R[2] > 1; v = up ? !f1 : !f2; if (st && z0 > 2.4) v = v || (up ? p.y > 1.2 : p.y < 4.9); if (!c && v) { const dx = Math.max(R[0] - p.x, p.x - R[1], 0); v = dx < 11; } } this.groups[k].visible = v; }
    this.sky.position.copy(p);
  }
  adapt(ms) { if (this.pend.length) return; this.ft += (Math.min(ms, 100) - this.ft) * .04; this.at = (this.at || 0) + ms; if (this.at < 1500) return; this.at = 0; const s = this.scale; if (this.ft > 27) this.scale = Math.max(.5, s * .88); else if (this.ft < 15 && s < 1) this.scale = Math.min(1, s * 1.06); if (this.scale != s) this.resize(); }
}
