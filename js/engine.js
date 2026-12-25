// Rendering core: room loading, baked two-layer lighting, flashlight, post-processing
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {dressCharacter} from '../charmat.js';
import {data, json, image} from './net.js';
export {THREE};
const touch = matchMedia('(pointer:coarse)').matches || 'ontouchstart' in window;
export const isTouch = touch;
export const E = {};               // shared engine state
export const v3 = (x, y, z) => new THREE.Vector3(x, z, -y);   // Blender -> three coordinates
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const loadModel = n => loader.parseAsync(data(n + '.glb').buffer, '');
const tex = async k => { const t = new THREE.Texture(await image(k)); t.needsUpdate = true; return t; };
export const rooms = {};
export const ROOMS = ['bedroom', 'hall', 'living', 'kitchen', 'cellar'];
const CENTER = {hall: [-.8, .6, 2.2], living: [-7.1, 3.4, 1.5], kitchen: [6.2, -1.6, 1.5], bedroom: [-7.4, 2.4, 4.9], cellar: [-1.6, 11.6, -1.5]};

const DIM = {hall: [.26, .62], living: [.85, 1.05], kitchen: [1.1, 1.3], bedroom: [1.15, 1.2], cellar: [1.6, 1.25]};   // grading per room: moon, lamps
export function initEngine(canvas) {
  const r = E.r = new THREE.WebGLRenderer({canvas, antialias: false, powerPreference: 'high-performance', stencil: false});
  r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false;
  const s = E.scene = new THREE.Scene(); s.background = new THREE.Color(0x020308);
  s.fog = new THREE.FogExp2(0x05070c, .035);
  const c = E.cam = new THREE.PerspectiveCamera(68, 1, .04, 60); c.rotation.order = 'YXZ'; s.add(c);
  // flashlight
  const L = E.flash = new THREE.SpotLight(0xffedd0, 0, 16, .56, .75, 1.7);
  L.castShadow = true; L.shadow.mapSize.set(touch ? 512 : 1024, touch ? 512 : 1024); L.shadow.camera.near = .12; L.shadow.camera.far = 13; L.shadow.bias = -.0006; L.shadow.normalBias = .012; L.shadow.radius = 2.2;
  L.map = cookie(); s.add(L, L.target);
  E.fire = new THREE.PointLight(0xff6a24, 0, 7, 1.8); s.add(E.fire);
  E.red = new THREE.PointLight(0xff1408, 0, 9, 1.6); s.add(E.red);
  initPost(); E.scale = touch ? .8 : 1; resize(); addEventListener('resize', resize);
}
function cookie() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, n, n);
  let q = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); q.addColorStop(0, '#fff'); q.addColorStop(.28, '#e9e0cf'); q.addColorStop(.42, '#8b7f6c'); q.addColorStop(.62, '#6a5f50'); q.addColorStop(.9, '#2a241c'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, n, n);
  g.lineWidth = 3; for (const [r, a] of [[52, .22], [70, .14], [96, .10]]) { g.strokeStyle = `rgba(255,240,210,${a})`; g.beginPath(); g.arc(n / 2 + 2, n / 2 - 1, r, 0, 7); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// ------------------------------------------------------------------ baked light
const GI_V = `
#ifdef GI_VERT
attribute vec3 giA;attribute vec3 giB;varying vec3 vGA;varying vec3 vGB;
#endif
#ifdef GI_MAP
attribute vec2 giUv;varying vec2 vGU;
#endif
`, GI_F = `
#ifdef GI_VERT
varying vec3 vGA;varying vec3 vGB;
#endif
#ifdef GI_MAP
varying vec2 vGU;uniform sampler2D giTA;uniform sampler2D giTB;
#endif
uniform vec3 giKA;uniform vec3 giKB;uniform float giS;
`;
export function giPatch(m, kind, u) {
  if (m.userData.gi) return m; m.userData.gi = kind; m.defines = Object.assign(m.defines || {}, {['GI_' + kind]: ''});
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = function (s, r) {
    prev && prev.call(this, s, r); Object.assign(s.uniforms, u);
    s.vertexShader = GI_V + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef GI_VERT
vGA=giA;vGB=giB;
#endif
#ifdef GI_MAP
vGU=giUv;
#endif`);
    s.fragmentShader = GI_F + s.fragmentShader.replace('#include <lights_fragment_maps>', `
vec3 gA,gB;
#ifdef GI_VERT
gA=vGA*vGA;gB=vGB*vGB;
#elif defined(GI_MAP)
gA=texture2D(giTA,vGU).rgb;gB=texture2D(giTB,vGU).rgb;gA*=gA;gB*=gB;
#else
gA=vec3(1.);gB=vec3(1.);
#endif
vec3 gi=gA*giKA+gB*giKB;
#if defined(USE_ENVMAP)
#include <lights_fragment_maps>
irradiance=getAmbientLightIrradiance(ambientLightColor);
#ifdef RE_IndirectSpecular
float giL=dot(gi,vec3(.33));radiance*=clamp(giL*giS,0.,1.6);
#endif
#endif
irradiance+=gi;`);
  };
  const k = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null, base = prev ? prev.toString().length : 0;
  m.customProgramCacheKey = () => 'gi' + kind + base; m.needsUpdate = true; return m;
}
export const loadGLB = loadModel;
export async function loadTex(u, srgb = true) { const t = await tex(u); if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }
export async function loadRoom(n) {
  const [g, meta, tA, tB] = await Promise.all([loadModel(n), json(n + '.json'), tex(`${n}_a.webp`), tex(`${n}_b.webp`)]);
  for (const t of [tA, tB]) { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.anisotropy = 2; }
  const R = rooms[n] = {name: n, g: g.scene, meta, A: 1, B: 1, ka: DIM[n][0], kb: DIM[n][1], tint: new THREE.Color(1, 1, 1), tintA: new THREE.Color(1, 1, 1), u: {giKA: {value: new THREE.Vector3()}, giKB: {value: new THREE.Vector3()}, giTA: {value: tA}, giTB: {value: tB}, giS: {value: 14}}, uf: {giKA: {value: new THREE.Vector3()}, giKB: {value: new THREE.Vector3()}, giS: {value: 14}}};
  R.av = meta.probes.reduce((a, p) => { for (let i = 0; i < 6; i++) a[i] += p[i + 3] / meta.probes.length; return a; }, [0, 0, 0, 0, 0, 0]);
  const mats = {};
  g.scene.traverse(o => {
    if (!o.isMesh) return; o.receiveShadow = true; o.castShadow = true; o.matrixAutoUpdate = false; o.updateMatrix();
    const ge = o.geometry;
    if (ge.attributes._a) { ge.setAttribute('giA', ge.attributes._a); ge.setAttribute('giB', ge.attributes._b); ge.deleteAttribute('_a'); ge.deleteAttribute('_b'); }
    else if (ge.attributes.uv1) { ge.setAttribute('giUv', ge.attributes.uv1); ge.deleteAttribute('uv1'); }
    const kind = ge.attributes.giA ? 'VERT' : 'MAP', key = o.material.uuid + kind; const m = o.material = mats[key] ||= o.material.clone(); m.vertexColors = false;
    const name = m.name;
    if (/^fir/.test(name)) { m.color.setScalar(1.25); m.transparent = false; m.depthWrite = true; m.alphaTest = .45; m.side = THREE.DoubleSide; }
    else if (m.transparent && !/glass|Palette/i.test(name)) { m.transparent = false; m.depthWrite = true; m.alphaTest = .4; }
    if (/dustcloth|curtain|velvet|coatcloth/.test(name)) m.side = THREE.DoubleSide; else m.side = m.side;
    if (name === 'height') { m.map.wrapS = THREE.RepeatWrapping; m.map.repeat.x = -1; m.map.offset.x = 1; }
    if (m.map) { m.map.anisotropy = touch ? 4 : 8; }
    if (/^(cbrick|cstone|cfloor|beam|kwall)/.test(name) && m.normalMap) m.normalScale.set(1.2, 1.2);
    if (/^fir/.test(name)) giPatch(m, 'PROBE', R.uf); else giPatch(m, kind, R.u); m.shadowSide = THREE.FrontSide;
  });
  g.scene.visible = false; E.scene.add(g.scene); return R;
}
export function setRoomLight(R) {
  const mA = R.meta.maxA * Math.PI * R.A * R.ka * E.expA, mB = R.meta.maxB * Math.PI * R.B * R.kb * E.expB;
  R.u.giKA.value.set(R.tintA.r * mA, R.tintA.g * mA, R.tintA.b * mA); R.u.giKB.value.set(R.tint.r * mB, R.tint.g * mB, R.tint.b * mB);
  const a = Math.PI * R.A * R.ka * E.expA, b = Math.PI * R.B * R.kb * E.expB, v = R.av; R.uf.giKA.value.set(v[0] * a * R.tintA.r, v[1] * a * R.tintA.g, v[2] * a * R.tintA.b); R.uf.giKB.value.set(v[3] * b * R.tint.r, v[4] * b * R.tint.g, v[5] * b * R.tint.b);
}
E.expA = 5.2; E.expB = 5.2;
export function captureEnv(pm, n) {     // reflections of each room, from its own baked light
  const R = rooms[n], rt = new THREE.WebGLCubeRenderTarget(touch ? 96 : 160, {type: THREE.HalfFloatType}), cc = new THREE.CubeCamera(.1, 40, rt);
  const old = Object.values(rooms).map(q => q.g.visible); Object.values(rooms).forEach(q => q.g.visible = q === R); setRoomLight(R);
  const [x, y, z] = CENTER[n]; cc.position.copy(v3(x, y, z)); const f = E.scene.fog; E.scene.fog = null; cc.update(E.r, E.scene); E.scene.fog = f;
  const env = pm.fromCubemap(rt.texture).texture; rt.dispose(); R.env = env;
  R.g.traverse(o => { if (o.isMesh) { o.material.envMap = env; o.material.envMapIntensity = 1; o.material.needsUpdate = true; } });
  Object.values(rooms).forEach((q, i) => q.g.visible = old[i]);
}
// dynamic objects sample the baked probes
const _p = new THREE.Vector3();
export function sampleProbe(pos, out) {
  let wS = 0, a = [0, 0, 0], b = [0, 0, 0]; const bx = pos.x, by = -pos.z, bz = pos.y;
  for (const n in rooms) { const R = rooms[n]; if (!R.g.visible) continue; for (const p of R.meta.probes) {
    const d = (p[0] - bx) ** 2 + (p[1] - by) ** 2 + 2.2 * (p[2] - bz) ** 2; if (d > 9) continue; const w = 1 / (d * d + .03); wS += w; const kA = R.A * R.ka * E.expA * w, kB = R.B * R.kb * E.expB * w;
    a[0] += p[3] * kA * R.tintA.r; a[1] += p[4] * kA * R.tintA.g; a[2] += p[5] * kA * R.tintA.b; b[0] += p[6] * kB * R.tint.r; b[1] += p[7] * kB * R.tint.g; b[2] += p[8] * kB * R.tint.b; } }
  if (wS > 0) out.set(a[0] + b[0], a[1] + b[1], a[2] + b[2]).multiplyScalar(Math.PI / wS); return out;
}
export function dynamic(root) {         // give a movable object probe lighting
  const u = {giKA: {value: new THREE.Vector3(.02, .02, .03)}, giKB: {value: new THREE.Vector3()}, giS: {value: 14}}; root.userData.probe = u;
  root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) { o.material = o.material.clone(); giPatch(o.material, 'PROBE', u); o.castShadow = o.material.name !== 'fur'; o.receiveShadow = true; } });
  E.dyn.push(root); return root;
}
E.dyn = [];
export function updateDynamics() { for (const o of E.dyn) { if (!o.visible) continue; o.getWorldPosition(_p); if (o.userData.lift) _p.y += o.userData.lift; const t = o.userData.pt || (o.userData.pt = new THREE.Vector3()); sampleProbe(_p, t); o.userData.probe.giKA.value.lerp(t, .15); } }
export async function loadChar(n) { const g = await loadModel(n); dressCharacter(g.scene); dynamicChar(g.scene); E.scene.add(g.scene); g.scene.visible = false; return g; }
function dynamicChar(root) {
  const u = {giKA: {value: new THREE.Vector3(.02, .02, .03)}, giKB: {value: new THREE.Vector3()}, giS: {value: 10}}; root.userData.probe = u; root.userData.lift = 1.2;
  root.traverse(o => { if (o.isMesh) { giPatch(o.material, 'PROBE', u); o.receiveShadow = !/fur|strand/.test(o.material.name); } }); E.dyn.push(root);
}
// ------------------------------------------------------------------ post
const P = {}; E.post = {grain: .055, vig: 1, ca: .0, fear: 0, fade: 1, white: 0, bloom: .85, warp: 0, sat: .92, exp: 1.0, red: 0};
function initPost() {
  P.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); P.sc = new THREE.Scene(); P.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); P.q.frustumCulled = false; P.sc.add(P.q);
  const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', mk = (f, u) => new THREE.ShaderMaterial({vertexShader: V, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false});
  P.down = mk(`varying vec2 v;uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(float(i&1)*2.-1.,float(i>>1)*2.-1.);c+=min(texture2D(t,v+o*px).rgb,vec3(12.));}c*=.25;if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th*.6,th*2.2,l);}gl_FragColor=vec4(c,1.);}`, {t: {value: null}, px: {value: new THREE.Vector2()}, th: {value: 0}});
  P.up = mk(`varying vec2 v;uniform sampler2D t;uniform sampler2D b;uniform vec2 px;void main(){vec3 c=texture2D(t,v).rgb*4.;c+=(texture2D(t,v+vec2(px.x,0.)).rgb+texture2D(t,v-vec2(px.x,0.)).rgb+texture2D(t,v+vec2(0.,px.y)).rgb+texture2D(t,v-vec2(0.,px.y)).rgb)*2.;c+=texture2D(t,v+px).rgb+texture2D(t,v-px).rgb+texture2D(t,v+vec2(px.x,-px.y)).rgb+texture2D(t,v+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/16.+texture2D(b,v).rgb,1.);}`, {t: {value: null}, b: {value: null}, px: {value: new THREE.Vector2()}});
  P.fin = mk(`varying vec2 v;uniform sampler2D t;uniform sampler2D b;uniform float time,grain,vig,ca,fear,fade,white,bloom,warp,sat,ex,red,asp;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 aces(vec3 x){x*=.62;return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){vec2 c=v-.5;float r=dot(c*vec2(asp,1.),c*vec2(asp,1.))/(.25*(asp*asp+1.));vec2 u=v;
u+=c*warp*(.06*sin(time*3.)+.04)*r;u.x+=warp*.004*sin(v.y*24.+time*9.);
float k=(ca+fear*.0035)*(.25+r);vec3 o;o.r=texture2D(t,u+c*k).r;o.g=texture2D(t,u).g;o.b=texture2D(t,u-c*k).b;
o+=texture2D(b,u).rgb*bloom;o*=ex;
o=aces(o);o=pow(o,vec3(1./2.2));
float l=dot(o,vec3(.3,.59,.11));o=mix(vec3(l),o,sat-fear*.30);
o=mix(o,o*vec3(.94,1.,1.07)+vec3(0.,.004,.012),smoothstep(.5,0.,l));o=mix(o,o*vec3(1.05,1.,.93),smoothstep(.3,1.,l));
o=mix(o,o*vec3(1.25,.55,.5),red);
o*=1.-vig*smoothstep(.18,1.15,r)*(.72+fear*.28);
o+=(h(gl_FragCoord.xy+fract(time)*917.)-.5)*(grain+fear*.05)*(1.25-l);
o=mix(o,vec3(.93,.95,1.),white);o*=fade;gl_FragColor=vec4(o,1.);}`, Object.fromEntries(['t', 'b', 'time', 'grain', 'vig', 'ca', 'fear', 'fade', 'white', 'bloom', 'warp', 'sat', 'ex', 'red', 'asp'].map(k => [k, {value: 0}])));
}
const RT = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, Object.assign({type: THREE.HalfFloatType, depthBuffer: false}, o));
export function resize() {
  const W = innerWidth, H = innerHeight, d = Math.min(devicePixelRatio || 1, touch ? 1.6 : 1.75) * E.scale; E.r.setPixelRatio(d); E.r.setSize(W, H, false); const w = Math.max(2, W * d | 0), h = Math.max(2, H * d | 0);
  E.cam.aspect = W / H; E.cam.fov = W < H ? 78 : 66; E.cam.updateProjectionMatrix();
  P.main?.dispose(); P.main = RT(w, h, {depthBuffer: true, samples: touch ? 2 : 4}); (P.ch || []).forEach(x => x.dispose()); P.ch = []; P.uu?.forEach(x => x.dispose()); P.uu = []; let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); P.ch.push(RT(a, b)); P.uu.push(RT(a, b)); }
}
function pass(m, dst) { P.q.material = m; E.r.setRenderTarget(dst); E.r.render(P.sc, P.cam); }
export function render(t) {
  const r = E.r; r.info.reset(); r.setRenderTarget(P.main); r.clear(); r.render(E.scene, E.cam); r.shadowMap.autoUpdate = false;
  let s = P.main.texture, w = P.main.width, h = P.main.height; P.ch.forEach((d, i) => { P.down.uniforms.t.value = s; P.down.uniforms.px.value.set(.5 / w, .5 / h); P.down.uniforms.th.value = i ? 0 : .95; pass(P.down, d); s = d.texture; w = d.width; h = d.height; });
  let u = P.ch[4]; for (let i = 3; i >= 0; i--) { P.up.uniforms.t.value = u.texture; P.up.uniforms.b.value = P.ch[i].texture; P.up.uniforms.px.value.set(1 / u.width, 1 / u.height); pass(P.up, P.uu[i]); u = P.uu[i]; }
  const f = P.fin.uniforms, o = E.post; f.t.value = P.main.texture; f.b.value = u.texture; f.time.value = t % 100; f.asp.value = w / h; f.ex.value = o.exp * (o.bright || 1); f.bloom.value = o.bloom * .16; for (const k of ['grain', 'vig', 'ca', 'fear', 'fade', 'white', 'warp', 'sat', 'red']) f[k].value = o[k];
  f.asp.value = innerWidth / innerHeight; pass(P.fin, null); r.shadowMap.autoUpdate = true;
}
E.P = P;
