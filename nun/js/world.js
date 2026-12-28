// Level loading, light-mapped materials, sky, clouds, grass, water, collision.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { Q } from './render.js';

export const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const gl = new GLTFLoader();
export const prog = { n: 0, done: 0, cb: null };
const tick = p => { prog.n++; return p.finally(() => { prog.done++; prog.cb && prog.cb(prog.done / prog.n); }); };
export async function bytes(u) { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.arrayBuffer(); }
const texCache = {};
export function tex(u, o = {}) {
  const k = u + JSON.stringify(o); if (texCache[k]) return texCache[k];
  return texCache[k] = tick((async () => {
    const b = await createImageBitmap(new Blob([await bytes('a/' + u)], { type: u.endsWith('png') ? 'image/png' : 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: o.flip ? 'flipY' : 'none' });
    const t = new THREE.Texture(b); t.flipY = false; t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.anisotropy = o.aniso || 4; if (o.repeatX) t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true; return t;
  })());
}
// Models are glTF JSON with everything inside. Turn one back into a binary glTF in memory, which the loader reads without fetching data: addresses.
const raw = u => { const t = u.slice(u.indexOf(',') + 1); if (Uint8Array.fromBase64) return Uint8Array.fromBase64(t); const s = atob(t), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return b; };
function pack(j) {
  const parts = [], add = d => { const at = parts.length ? parts.at(-1)[0] + (parts.at(-1)[1].length + 3 & ~3) : 0; parts.push([at, d]); return at; }; add(raw(j.buffers[0].uri));
  for (const i of j.images || []) { const d = raw(i.uri); delete i.uri; i.bufferView = j.bufferViews.push({ buffer: 0, byteOffset: add(d), byteLength: d.length }) - 1; }
  const [at, end] = parts.at(-1), size = at + (end.length + 3 & ~3); j.buffers = [{ byteLength: size }]; let t = new TextEncoder().encode(JSON.stringify(j)); const pad = t.length + 3 & ~3, out = new ArrayBuffer(28 + pad + size), v = new DataView(out), u = new Uint8Array(out);
  [0x46546c67, 2, out.byteLength, pad, 0x4e4f534a].forEach((x, i) => v.setUint32(i * 4, x, true)); u.fill(32, 20, 20 + pad); u.set(t, 20); v.setUint32(20 + pad, size, true); v.setUint32(24 + pad, 0x004e4942, true); for (const [o, d] of parts) u.set(d, 28 + pad + o); return out;
}
export const glb = u => tick(bytes('a/m/' + u.replace('.glb', '.json')).then(b => new Promise((ok, no) => gl.parse(pack(JSON.parse(new TextDecoder().decode(b))), '', g => ok(g.scene), no))));

// ---------- materials
export const G = { // shared by every material
  time: { value: 0 }, wind: { value: 1 }, waterY: { value: -99 }, waterOn: { value: 0 }, caust: { value: 1 }, refl: { value: null }, reflOn: { value: 0 }, res: { value: new THREE.Vector2(1, 1) }, fogC: { value: new THREE.Color(0, 0, 0) }, fogD: { value: 0 }, fogH: { value: 0 }, breathe: { value: 0 },
};
const FOG_V = s => s.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', `vec4 wp4=vec4(transformed,1.);
#ifdef USE_INSTANCING
wp4=instanceMatrix*wp4;
#endif
wp4=modelMatrix*wp4; vWP=wp4.xyz;
#include <project_vertex>`);
const FOG_P = `varying vec3 vWP;uniform vec3 fogC;uniform float fogD,fogH,time;`;
const FOG_F = `float fd_=length(vWP-cameraPosition);float fa_=1.-exp(-fogD*fd_*(1.+fogH*smoothstep(3.,-.5,vWP.y)));gl_FragColor.rgb=mix(gl_FragColor.rgb,fogC,fa_);`;
const CAUST = `
float caus(vec2 u,float t0){vec2 p=mod(u*1.5708,6.2831853)-250.,i=p;float c=1.;for(int n=0;n<4;n++){float t=t0*(1.-3.5/float(n+1));i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}c/=4.;c=1.17-pow(c,1.4);return min(pow(abs(c),8.),1.6);}`;
const std = (m, extra = {}) => { // flatten physical extensions, which cost a lot and add nothing here
  const o = {}; for (const k of ['name', 'color', 'map', 'normalMap', 'normalScale', 'roughnessMap', 'metalnessMap', 'roughness', 'metalness', 'emissive', 'emissiveMap', 'emissiveIntensity', 'transparent', 'opacity', 'alphaTest', 'side', 'vertexColors']) if (m[k] !== undefined && m[k] !== null) o[k] = m[k];
  if (m.transmission > 0) { o.transparent = true; o.opacity = .12; } Object.assign(o, extra); const n = new THREE.MeshStandardMaterial(o); if (n.map) n.map.anisotropy = 8; if (n.normalMap) n.normalMap.anisotropy = 4; return n;
};
export function staticMat(src, L, o = {}) {
  const m = std(src); m.lightMap = L.A; m.lightMapIntensity = 1; const e0 = m.emissive.clone().multiplyScalar(m.emissiveIntensity); m.emissiveIntensity = 1; m.userData.e0 = e0; m.userData.eu = { value: new THREE.Color().copy(e0) };
  const F = o.refl ? 1 : 0, W = o.water ? 1 : 0; if (F) m.roughness = Math.min(m.roughness, .5);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, L.u, G); s.uniforms.emi = m.userData.eu; s.uniforms.rk = { value: o.refl || 0 };
    s.vertexShader = FOG_V(s.vertexShader);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FOG_P}uniform sampler2D lmB;uniform vec3 lA,lB;uniform vec3 emi;uniform float rk,waterY,waterOn,caust,reflOn;uniform sampler2D refl;uniform vec2 res;${W ? CAUST : ''}`)
      .replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emi;')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )', '#if 0'))
      .replace('#include <lights_fragment_maps>', `
        vec3 lmI=texture2D(lightMap,vLightMapUv).rgb*lA+texture2D(lmB,vLightMapUv).rgb*lB;
        #ifdef USE_NORMALMAP
        {vec3 Lk=normalize((viewMatrix*vec4(.42,.78,.36,0.)).xyz);vec3 Lk2=normalize((viewMatrix*vec4(-.6,.35,-.5,0.)).xyz);float w1=dot(geometryNormal-nonPerturbedNormal,Lk),w2=dot(geometryNormal-nonPerturbedNormal,Lk2);lmI*=clamp(1.+1.1*w1+.5*w2,.35,1.8);}
        #endif
        ${W ? `float wd=max(0.,waterY-vWP.y)*waterOn;if(waterY-vWP.y>0.&&waterOn>.0){vec2 cp=vWP.xz*1.15+vWP.y*.6;float c=caus(cp*.62,time*.6);lmI*=1.+waterOn*caust*(c*1.9-.22)*smoothstep(0.,.35,wd);}` : ''}
        irradiance+=lmI;
        float occ=clamp(dot(lmI,vec3(.2126,.7152,.0722))*.9,0.,1.);
        #ifdef USE_ENVMAP
        radiance+=getIBLRadiance(geometryViewDir,geometryNormal,material.roughness)*occ;
        #endif
        ${F ? `if(reflOn>0.){vec2 ru=gl_FragCoord.xy/res;ru+=(geometryNormal-nonPerturbedNormal).xy*vec2(.22,.30);float dl=length(vViewPosition);float lod=material.roughness*5.2;vec3 rc=textureLod(refl,ru,lod).rgb*.5+textureLod(refl,ru+vec2(.0,.006)*lod,lod+.8).rgb*.5;radiance=mix(radiance,rc,rk*reflOn);}` : ''}`)
      .replace('#include <opaque_fragment>', `${W ? `outgoingLight=mix(outgoingLight*exp(-vec3(.55,.09,.075)*wd*1.25),vec3(.02,.13,.15)*dot(lA+lB,vec3(.08)),(1.-exp(-wd*.18)));` : ''}
        #include <opaque_fragment>
        ${FOG_F}`);
    if (!s.fragmentShader.includes('nonPerturbedNormal;')) 0;
  };
  m.customProgramCacheKey = () => 'st' + F + W; return m;
}
// moving things: lit by the captured surroundings plus the few real lights
export function dynMat(src, o = {}) {
  const m = std(src, o.p); m.envMapIntensity = o.env ?? 1;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G); if (o.u) Object.assign(s.uniforms, o.u); s.vertexShader = FOG_V(s.vertexShader);
    if (o.sway) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time,wind;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.sway}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FOG_P}uniform float waterY,waterOn;${o.pars || ''}`).replace('#include <opaque_fragment>', `${o.frag || ''}
      {float wd=max(0.,waterY-vWP.y)*waterOn;outgoingLight=mix(outgoingLight*exp(-vec3(.55,.09,.075)*wd*1.5),vec3(.02,.10,.12),1.-exp(-wd*.25));}
      #include <opaque_fragment>
      ${FOG_F}`);
    if (o.vc) s.vertexShader = s.vertexShader.replace('void main() {', o.vc + '\nvoid main() {');
  }; m.customProgramCacheKey = () => 'dy' + (o.key || '') + (o.sway ? 1 : 0); return m;
}

// ---------- levels
export const LMR = { kinder_a: 4, kinder_b: 1.2, pool_a: 4, pool_b: 1.2, play_a: 2.5, play_b: .8, hub_day: 3.2, lawn_day: 3.2, hub_dusk: 2.4, lawn_dusk: 2.4, hub_night: .8, lawn_night: .8, house_a: .8, house_b: 4 };
const SWAY = 'float sw=time*1.6+(modelMatrix*vec4(position,1.)).x*.9+position.z*.7;transformed+=vec3(sin(sw),.35*sin(sw*1.3+2.),cos(sw*.8))*.028*wind*(1.+.6*sin(time*.37+position.x*.2));';
export class Level {
  constructor(n) { this.name = n; this.u = {}; this.mats = []; this.dyn = {}; this.root = new THREE.Group(); this.a = 1; this.b = 0; this.ga = 1; this.gb = 1; }
  async load(o) {
    this.o = o; const n = this.name; const lm = x => tex(x + '.webp', { aniso: 4 });
    const [g, j, ...ls] = await Promise.all([glb(n + '.glb'), tick(bytes(`a/${n}.json`)).then(b => JSON.parse(new TextDecoder().decode(b))), ...o.lm.map(lm), ...(o.lawn || []).map(lm)]);
    Object.assign(this, { col: j.col, ramp: j.ramp, mk: j.mk }); for (const t of ls) t.channel = 1; this.lms = Object.fromEntries(o.lm.map((k, i) => [k, ls[i]])); (o.lawn || []).forEach((k, i) => this.lms[k] = ls[o.lm.length + i]);
    this.A = ls[0]; this.u = { lmB: { value: ls[1] }, lA: { value: V3(1, 1, 1) }, lB: { value: V3() } };
    if (o.lawn) { this.L2 = { A: ls[o.lm.length], u: { lmB: { value: ls[o.lm.length + 1] }, lA: { value: V3() }, lB: { value: V3() } } }; }
    const done = new Map(); g.updateMatrixWorld(true);
    for (const c of [...g.children]) {
      this.root.add(c); const st = c.name === 'static', lawn = c.name === 'lawn'; if (!st && !lawn) this.dyn[c.name] = c;
      c.traverse(m => {
        if (!m.isMesh) return; const s = m.material; const k = (st ? 's' : lawn ? 'l' : 'd') + s.uuid; if (!done.has(k)) {
          let t; if (st) t = staticMat(s, this, { refl: (o.refl || {})[s.name], water: o.water }); else if (lawn) t = staticMat(s, this.L2, {});
          else if (c.name === 'leaves') t = dynMat(s, { p: { alphaTest: .45, side: THREE.DoubleSide, transparent: false }, sway: SWAY, env: 1.25, key: 'lf' }); else t = dynMat(s);
          t.name = s.name; if (s.name === 'leaf') { t.alphaTest = .45; t.transparent = false; t.side = THREE.DoubleSide; }
          done.set(k, t); if (st) this.mats.push(t);
        } m.material = done.get(k); if (m.material.transparent) m.renderOrder = 2;
      });
    }
    this.M = Object.fromEntries(this.mats.map(m => [m.name, m])); this.mix(1, 0); return this;
  }
  // turn a baked-in prop (one material) around its own centre
  spin(name, p, a) { for (const o of this.root.getObjectByName('static').children.concat(this.root.getObjectByName('static'))) if (o.isMesh && o.material.name === name) { const g = o.geometry; g.translate(-p.x, 0, -p.z); g.rotateY(a); g.translate(p.x, 0, p.z); g.computeBoundingSphere(); } }
  // light a loose panel from the baked wall around it, so that it does not stand out
  patch(name, test) {
    const read = t => { const c = document.createElement('canvas'), i = t.image; c.width = c.height = 512; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(i, 0, 0, 512, 512); return x.getImageData(0, 0, 512, 512).data; }; const I = this.o.lm.slice(0, 2).map(k => read(this.lms[k])); const S = []; const [px, zs, ys] = test; this.root.getObjectByName('static').traverse(o => { if (!o.isMesh || !o.geometry.attributes.uv1) return; const P = o.geometry.attributes.position, U = o.geometry.attributes.uv1, I2 = o.geometry.index.array; for (let i = 0; i < I2.length; i += 3) { const [a, b, c] = [I2[i], I2[i + 1], I2[i + 2]]; if (Math.abs(P.getX(a) - px) > .02 || Math.abs(P.getX(b) - px) > .02 || Math.abs(P.getX(c) - px) > .02) continue; const [az, ay, bz, by, cz, cy] = [P.getZ(a), P.getY(a), P.getZ(b), P.getY(b), P.getZ(c), P.getY(c)], d = (by - cy) * (az - cz) + (cz - bz) * (ay - cy); if (Math.abs(d) < 1e-9) continue; for (const z of zs) for (const y of ys) { const u = ((by - cy) * (z - cz) + (cz - bz) * (y - cy)) / d, v = ((cy - ay) * (z - cz) + (az - cz) * (y - cy)) / d, w = 1 - u - v; if (u < -1e-4 || v < -1e-4 || w < -1e-4) continue; S.push([V3(px, y, z), u * U.getX(a) + v * U.getX(b) + w * U.getX(c), u * U.getY(a) + v * U.getY(b) + w * U.getY(c), o.material.name]); } } });
    const smp = (d, u, v) => { const k = (Math.min(511, Math.max(0, v * 512 | 0)) * 512 + Math.min(511, Math.max(0, u * 512 | 0))) * 4; return [0, 1, 2].map(j => Math.pow(d[k + j] / 255, 2.2)); }; const u = this.u;
    this.dyn[name].traverse(o => { if (!o.isMesh) return; const P = o.geometry.attributes.position, n = P.count, a = new Float32Array(n * 3), b = new Float32Array(n * 3), v = V3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, i); let W = 0; const A = [0, 0, 0], B = [0, 0, 0]; for (const [q, x, y, m] of S) { if (m !== o.material.name) continue; const w = 1 / (.02 + q.distanceToSquared(v)); const c = smp(I[0], x, y), d = smp(I[1], x, y); W += w; for (let j = 0; j < 3; j++) { A[j] += c[j] * w; B[j] += d[j] * w; } } for (let j = 0; j < 3; j++) { a[i * 3 + j] = W ? A[j] / W : .1; b[i * 3 + j] = W ? B[j] / W : .02; } } o.geometry.setAttribute('ia', new THREE.BufferAttribute(a, 3)); o.geometry.setAttribute('ib', new THREE.BufferAttribute(b, 3));
      const m = std(o.material, { envMapIntensity: 0 }); m.onBeforeCompile = s => { Object.assign(s.uniforms, G, { lA: u.lA, lB: u.lB }); s.vertexShader = FOG_V(s.vertexShader).replace('#include <common>', '#include <common>\nattribute vec3 ia,ib;varying vec3 vA,vB;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvA=ia;vB=ib;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FOG_P}varying vec3 vA,vB;uniform vec3 lA,lB;`).replace('#include <lights_fragment_maps>', 'irradiance+=vA*lA+vB*lB;').replace('#include <opaque_fragment>', `#include <opaque_fragment>\n${FOG_F}`); }; m.customProgramCacheKey = () => 'patch'; o.material = m; });
  }
  // blend of the two baked lighting states
  mix(a, b) {
    this.a = a; this.b = b; const [n0, n1] = this.pair || this.o.lm, t = this.tint || [1, 1, 1], tb = this.tintB || [1, 1, 1], ra = LMR[n0] * Math.PI * a, rb = LMR[n1] * Math.PI * b;
    this.u.lA.value.set(ra * t[0], ra * t[1], ra * t[2]); this.u.lB.value.set(rb * tb[0], rb * tb[1], rb * tb[2]); if (this.L2) { this.L2.u.lA.value.copy(this.u.lA.value); this.L2.u.lB.value.copy(this.u.lB.value); }
    const E = this.o.emi || {}; for (const m of this.mats) { const e = E[m.name]; if (e) { const c = m.userData.eu.value; c.setRGB(e[0][0] * a + e[1][0] * b, e[0][1] * a + e[1][1] * b, e[0][2] * a + e[1][2] * b); } }
  }
  usePair(p, q) { // hub: choose which two times of day are mixed
    this.pair = [p, q]; for (const m of this.mats) m.lightMap = this.lms[p]; this.u.lmB.value = this.lms[q]; const lp = p.replace('hub', 'lawn'), lq = q.replace('hub', 'lawn'); this.root.traverse(o => { if (o.name === 'lawn' || (o.parent && o.parent.name === 'lawn')) if (o.isMesh) o.material.lightMap = this.lms[lp]; }); this.L2.A = this.lms[lp]; this.L2.u.lmB.value = this.lms[lq]; this.mix(this.a, this.b);
  }
  // ---- collision
  floor(x, z, y = 0) {
    if (this.o.ground) { const g = this.o.ground(x, z); let h = g; for (const r of this.ramp) if (x >= r[0] && x <= r[2] && z >= r[1] && z <= r[3] && r[4] <= y + .5) h = Math.max(h, r[4]); return h; }
    if (!this.ramp.length) return 0; let h = -1e9;
    for (const r of this.ramp) if (x >= r[0] - .001 && x <= r[2] + .001 && z >= r[1] - .001 && z <= r[3] + .001) { const t = r[6] === 'x' ? (x - r[0]) / (r[2] - r[0]) : (z - r[1]) / (r[3] - r[1]); const q = r[4] + (r[5] - r[4]) * Math.min(1, Math.max(0, t)); if (q <= y + .45 && q > h) h = q; } return h;
  }
  hit(p, rad, y) { // push a circle out of the boxes; returns true when touched
    let h = false; for (let k = 0; k < 2; k++) for (const c of this.col) {
      if (c.off || y + 1.2 < c[4] || y + .3 > c[5]) continue; const nx = Math.max(c[0], Math.min(p.x, c[2])), nz = Math.max(c[1], Math.min(p.z, c[3])); let dx = p.x - nx, dz = p.z - nz; const d = Math.hypot(dx, dz); if (d >= rad) continue; h = true;
      if (d > 1e-5) { p.x = nx + dx / d * rad; p.z = nz + dz / d * rad; } else { const e = [p.x - c[0], c[2] - p.x, p.z - c[1], c[3] - p.z], i = e.indexOf(Math.min(...e)); if (i === 0) p.x = c[0] - rad; else if (i === 1) p.x = c[2] + rad; else if (i === 2) p.z = c[1] - rad; else p.z = c[3] + rad; }
    } return h;
  }
  sight(a, b, y = 1.4) { // is the straight line between two points clear
    for (const c of this.col) { if (c.off || c[5] < y || c[4] > y) continue; let t0 = 0, t1 = 1; const dx = b.x - a.x, dz = b.z - a.z; let ok = true; for (const [s, d, lo, hi] of [[a.x, dx, c[0], c[2]], [a.z, dz, c[1], c[3]]]) { if (Math.abs(d) < 1e-6) { if (s < lo || s > hi) { ok = false; break; } } else { let u = (lo - s) / d, v = (hi - s) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; } } } if (ok) return false; } return true;
  }
  nav(y = 0, rad = .42) { // coarse grid for the seeker
    const xs = this.col.flatMap(c => [c[0], c[2]]), zs = this.col.flatMap(c => [c[1], c[3]]); const s = .4, x0 = Math.max(-40, Math.min(...xs)), z0 = Math.max(-70, Math.min(...zs)), w = Math.ceil((Math.min(40, Math.max(...xs)) - x0) / s), h = Math.ceil((Math.min(40, Math.max(...zs)) - z0) / s), g = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const p = { x: x0 + (i + .5) * s, z: z0 + (j + .5) * s }; const q = { ...p }; const f = this.floor(p.x, p.z, y + .1); if (Math.abs(f - y) > .5 || this.hit(q, rad, y)) g[j * w + i] = 1; }
    this.grid = { s, x0, z0, w, h, g }; return this.grid;
  }
  path(a, b) { // a goal outside the walls is no goal: never walk a straight line to it
    const { s, x0, z0, w, h, g } = this.grid; const cl = (v, m) => Math.max(0, Math.min(m - 1, v | 0)); const near = p => { let i = cl((p.x - x0) / s, w), j = cl((p.z - z0) / s, h); if (!g[j * w + i]) return j * w + i; for (let r = 1; r < 9; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const u = i + di, v = j + dj; if (u >= 0 && v >= 0 && u < w && v < h && !g[v * w + u]) return v * w + u; } return -1; };
    const S = near(a), E = near(b); if (E < 0) return []; if (S < 0) return [b]; const D = new Float32Array(w * h).fill(1e9), P = new Int32Array(w * h).fill(-1), open = [[0, S]]; D[S] = 0; const ex = E % w, ez = E / w | 0;
    while (open.length) { // binary heap
      const top = open[0], last = open.pop(); if (open.length) { open[0] = last; let i = 0; for (; ;) { let l = i * 2 + 1; if (l >= open.length) break; if (l + 1 < open.length && open[l + 1][0] < open[l][0]) l++; if (open[l][0] >= open[i][0]) break;[open[l], open[i]] = [open[i], open[l]]; i = l; } }
      const c = top[1]; if (c === E) break; const cx = c % w, cz = c / w | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { if (!di && !dj) continue; const u = cx + di, v = cz + dj; if (u < 0 || v < 0 || u >= w || v >= h || g[v * w + u] || (di && dj && (g[cz * w + u] || g[v * w + cx]))) continue; const n = v * w + u, d = D[c] + (di && dj ? 1.414 : 1); if (d < D[n]) { D[n] = d; P[n] = c; open.push([d + Math.hypot(u - ex, v - ez), n]); let i = open.length - 1; while (i) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break;[open[p], open[i]] = [open[i], open[p]]; i = p; } } }
    }
    if (P[E] < 0 && E !== S) return []; const r = []; for (let c = E; c >= 0; c = P[c]) r.push({ x: x0 + (c % w + .5) * s, z: z0 + ((c / w | 0) + .5) * s }); r.reverse(); const out = [r[0]]; const free = (p, q) => { const n = Math.ceil(Math.hypot(q.x - p.x, q.z - p.z) / (s * .5)); for (let i = 0; i <= n; i++) { const x = p.x + (q.x - p.x) * i / n, z = p.z + (q.z - p.z) * i / n; if (g[cl((z - z0) / s, h) * w + cl((x - x0) / s, w)]) return false; } return true; };
    for (let i = 0; i < r.length - 1;) { let k = r.length - 1; while (k > i + 1 && !free(r[i], r[k])) k--; out.push(r[k]); i = k; } return out.slice(1);
  }
}

// ---------- surroundings captured once per lighting state, for reflections and moving things
export function capture(r, scene, pos, hide = []) {
  const rt = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const c = new THREE.CubeCamera(.05, 300, rt); c.position.copy(pos); const v = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const ro = G.reflOn.value, wo = G.waterOn.value; G.reflOn.value = 0; const e = scene.environment; scene.environment = null;
  c.update(r, scene); hide.forEach((o, i) => o.visible = v[i]); G.reflOn.value = ro; G.waterOn.value = wo; scene.environment = e; const pm = new THREE.PMREMGenerator(r); const out = pm.fromCubemap(rt.texture); pm.dispose(); rt.dispose(); return out;
}

// ---------- mirror for wet tiles, vinyl and pool water
export class Mirror {
  constructor() { this.cam = new THREE.PerspectiveCamera(); this.y = 0; this.on = false; }
  render(view, hide = []) {
    if (!this.on || Q.refl <= 0) { G.reflOn.value = 0; return; } const r = view.r, w = Math.max(2, view.rw * Q.refl | 0), h = Math.max(2, view.rh * Q.refl | 0);
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) { this.rt && this.rt.dispose(); this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); }
    const c = view.camera, m = this.cam; c.updateMatrixWorld(); if (c.getWorldPosition(V3()).y < this.y + .02) { G.reflOn.value = 0; return; }
    const M = new THREE.Matrix4().set(1, 0, 0, 0, 0, -1, 0, 2 * this.y, 0, 0, 1, 0, 0, 0, 0, 1); m.matrixAutoUpdate = false; m.matrixWorldAutoUpdate = false; const flip = new THREE.Matrix4().makeScale(1, -1, 1);
    m.matrixWorld.copy(M).multiply(c.matrixWorld).multiply(flip); m.matrixWorldInverse.copy(m.matrixWorld).invert(); m.projectionMatrix.copy(c.projectionMatrix);
    // clip everything under the mirror plane (oblique near plane)
    const pl = new THREE.Plane(V3(0, 1, 0), -this.y - .004).applyMatrix4(m.matrixWorldInverse), P = m.projectionMatrix.elements; const cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const q = new THREE.Vector4((Math.sign(cp.x) + P[8]) / P[0], (Math.sign(cp.y) + P[9]) / P[5], -1, (1 + P[10]) / P[14]); cp.multiplyScalar(2 / cp.dot(q)); P[2] = cp.x; P[6] = cp.y; P[10] = cp.z + 1; P[14] = cp.w; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
    const vis = hide.map(o => o.visible); hide.forEach(o => o.visible = false); G.reflOn.value = 0; G.refl.value = null; r.setRenderTarget(this.rt); r.clear(); r.render(view.scene, m); hide.forEach((o, i) => o.visible = vis[i]); G.refl.value = this.rt.texture; G.reflOn.value = 1; G.res.value.set(view.rw, view.rh);
  }
}
export function waterMat() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...G, op: { value: 1 }, lit: { value: 1 }, env: { value: new THREE.Color(.8, .9, 1) } },
    vertexShader: 'varying vec3 vWP;void main(){vec4 w=modelMatrix*vec4(position,1.);vWP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `varying vec3 vWP;uniform float time,op,lit,reflOn;uniform sampler2D refl;uniform vec2 res;uniform vec3 env;
    vec2 g(vec2 p,vec2 d,float f,float s,float a){float q=dot(p,d)*f+time*s;return d*cos(q)*f*a;}
    void main(){vec2 p=vWP.xz;vec2 n=g(p,vec2(.8,.6),2.1,1.1,.011)+g(p,vec2(-.5,.87),3.7,1.6,.006)+g(p,vec2(.96,-.28),6.3,2.2,.0028)+g(p,vec2(.1,-.99),9.1,2.9,.0016)+g(p,vec2(-.77,-.64),14.,3.6,.0008);
      vec3 N=normalize(vec3(-n.x,1.,-n.y));vec3 V=normalize(cameraPosition-vWP);float under=step(cameraPosition.y,vWP.y);if(under>.5)N=-N;float c=max(dot(N,V),0.);float F=.03+.97*pow(1.-c,5.);
      float d=length(cameraPosition-vWP);vec2 ru=gl_FragCoord.xy/res+N.xz*vec2(.9,1.6)*.22/(1.+d*.06);vec3 R=reflOn>.5&&under<.5?textureLod(refl,ru,.6).rgb:env*lit;
      vec3 H=normalize(V+normalize(vec3(.3,1.,.2)));float sp=pow(max(dot(N,H),0.),420.)*1.6*lit;
      if(under>.5){float t=smoothstep(.62,.72,c);gl_FragColor=vec4(mix(vec3(.05,.3,.33)*lit,vec3(.75,1.,1.)*lit*1.2,t),.86*op);return;}
      gl_FragColor=vec4(R*F+sp+vec3(.012,.07,.075)*lit*.6*(1.-F),clamp(F+.13+sp,0.,1.)*op);}` });
}

// ---------- sky: rendered cloud panoramas, blended by time of day
export class Sky {
  async load() {
    const [d, k, n, p] = await Promise.all([tex('sky_day.webp', { repeatX: true, aniso: 8 }), tex('sky_dusk.webp', { repeatX: true, aniso: 8 }), tex('sky_night.webp', { repeatX: true, aniso: 8 }), tex('puffs.webp', { linear: true })]);
    this.t = { day: d, dusk: k, night: n }; this.k = { day: 1.6, dusk: 1.6, night: .4 }; this.puff = p; this.tm = 0;
    this.u = { a: { value: d }, b: { value: k }, ka: { value: 1.6 }, kb: { value: 1.6 }, m: { value: 0 }, time: G.time, night: { value: 0 }, gain: { value: 1 }, tint: { value: new THREE.Color(1, 1, 1) }, dark: { value: 0 } };
    const m = this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, uniforms: this.u, vertexShader: 'varying vec3 d;void main(){d=(modelMatrix*vec4(position,0.)).xyz;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 d;uniform sampler2D a,b;uniform float ka,kb,m,time,night,gain,dark;uniform vec3 tint;
      float h(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      void main(){vec3 v=normalize(d);vec2 u=vec2(atan(v.x,-v.z)/6.2831853,.5-asin(v.y)/3.14159265);vec2 gx=dFdx(u),gy=dFdy(u);gx.x-=floor(gx.x+.5);gy.x-=floor(gy.x+.5);u.x=fract(u.x+1.);
        vec3 A=textureGrad(a,u,gx,gy).rgb*ka,B=textureGrad(b,u,gx,gy).rgb*kb;vec3 c=mix(A,B,m);
        if(night>.01){vec3 q=v*170.;vec3 i=floor(q);float r=h(i);vec3 f=fract(q)-.5;float s=smoothstep(.22,.0,length(f))*step(.985,r);float tw=.6+.4*sin(time*(1.+r*3.)+r*90.);float cl=smoothstep(.16,.03,dot(c,vec3(.33)));c+=night*s*tw*cl*smoothstep(-.02,.25,v.y)*vec3(.8,.9,1.1)*1.6;}
        gl_FragColor=vec4(c*gain*tint*(1.-dark),1.);}` });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), m); this.dome.frustumCulled = false; this.dome.renderOrder = -10; return this;
  }
  set(a, b, m) { const u = this.u; u.a.value = this.t[a]; u.b.value = this.t[b]; u.ka.value = this.k[a]; u.kb.value = this.k[b]; u.m.value = m; u.night.value = (a === 'night' ? 1 - m : 0) + (b === 'night' ? m : 0); this.state = [a, b, m]; }
}
// a moon that is a sleeping eye; open = 0..1
export function moon(r) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(r * 5, r * 5), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { open: { value: 0 }, time: G.time, look: { value: new THREE.Vector2() }, k: { value: 1 } }, vertexShader: 'varying vec2 u;void main(){u=(uv-.5)*5.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 u;uniform float open,time,k;uniform vec2 look;float h(vec2 p){return fract(sin(dot(p,vec2(12.9,78.2)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
    void main(){vec2 e=u;float rd=length(e),o=open;float disc=smoothstep(1.,.985,rd);float base=-.24+.30*e.x*e.x;
      vec3 mc=vec3(1.30,1.16,.88)*(.80+.16*n(e*3.)+.10*n(e*9.))*(.72+.28*sqrt(max(0.,1.-rd*rd)));
      float up=mix(base,.40-.62*e.x*e.x,o),lo=mix(base,-.34+.36*e.x*e.x,o);float in_=smoothstep(-.012,.012,up-e.y)*smoothstep(-.012,.012,e.y-lo)*step(.02,o);
      vec2 c=e-look*.16;float ir=length(c);vec3 ey=vec3(1.05,.98,.94)*(.75+.25*smoothstep(-.4,.2,e.y)-.35*smoothstep(.16,.0,up-e.y));vec3 iris=mix(vec3(.10,.22,.50),vec3(.35,.62,1.),.5+.5*sin(atan(c.y,c.x)*22.)*.5)*(.6+ir*2.);ey=mix(ey,iris,smoothstep(.25,.235,ir));ey=mix(ey,vec3(.01),smoothstep(.105,.095,ir));ey+=smoothstep(.05,.03,length(c-vec2(.08,.09)))*.9;
      mc=mix(mc,ey,in_);float line=smoothstep(.034,.014,min(abs(e.y-up),abs(e.y-lo)*(1.+o)))*smoothstep(.80,.70,abs(e.x));float ls=0.;for(int i=-4;i<=4;i++){float x=float(i)*.165;float y=mix(-.24+.30*x*x,.40-.62*x*x,o);vec2 d=normalize(vec2(x*1.1,mix(-1.,1.,smoothstep(.25,.6,o))));vec2 w=e-vec2(x,y);float t=clamp(dot(w,d),0.,.16);ls=max(ls,smoothstep(.026,.010,length(w-d*t)));}
      mc=mix(mc,vec3(.09,.06,.11),max(line,ls));float g=exp(-max(rd-1.,0.)*2.6);float fall=smoothstep(2.5,1.4,rd);gl_FragColor=vec4((mc*disc+vec3(1.,.82,.5)*g*.35*(1.-disc))*k,max(disc,g*.55*fall));}` })); m.renderOrder = 1; return m;
}
export const LIGHT = { // sun and ambient used to shade cloud sprites and grass
  day: { s: [1.55, 1.42, 1.22], a: [.50, .66, .92], az: 128, el: 42 }, dusk: { s: [1.75, .80, .46], a: [.40, .34, .58], az: 128, el: 7 }, night: { s: [.16, .20, .36], a: [.035, .05, .11], az: 128, el: 34 },
};
export const sunDir = (az, el) => { const a = az * Math.PI / 180, e = el * Math.PI / 180; return V3(Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)); };

// billboard clouds around the island
export class Puffs {
  constructor(sky, list) {
    this.n = list.length; this.list = list; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4); this.q = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4); this.p.setUsage(THREE.DynamicDrawUsage); this.q.setUsage(THREE.DynamicDrawUsage); g.setAttribute('ip', this.p); g.setAttribute('iq', this.q); g.instanceCount = this.n;
    this.u = { t: { value: sky.puff }, sun: { value: new THREE.Color() }, amb: { value: new THREE.Color() }, haze: { value: new THREE.Color() }, sd: { value: V3(0, 1, 0) }, op: { value: 1 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `attribute vec4 ip,iq;varying vec2 u;varying float al,dd;varying vec4 q;uniform vec3 sd;void main(){q=iq;vec4 c=viewMatrix*vec4(ip.xyz,1.);float a=iq.y;vec2 p=position.xy;p=vec2(p.x*cos(a)-p.y*sin(a),p.x*sin(a)+p.y*cos(a));vec3 e=c.xyz+vec3(p*ip.w*vec2(1.,.82),0.);dd=-c.z;al=smoothstep(ip.w*.35,ip.w*1.25,dd);
        vec3 sv=(viewMatrix*vec4(sd,0.)).xyz;float fl=sv.x>0.?-1.:1.;vec2 s=vec2(position.x*fl,position.y)*.5+.5;float k=iq.x;u=(vec2(mod(k,4.),1.-floor(k/4.))+vec2(s.x,s.y)*.98+.01)/vec2(4.,2.);u.y=1.-u.y;gl_Position=projectionMatrix*vec4(e,1.);}`,
      fragmentShader: `varying vec2 u;varying float al,dd;varying vec4 q;uniform sampler2D t;uniform vec3 sun,amb,haze;uniform float op;void main(){vec4 s=texture2D(t,u);vec2 l=pow(s.rg,vec2(2.2));vec3 c=l.x*sun*q.w+l.y*amb;c=mix(c,haze,1.-exp(-dd*.006));gl_FragColor=vec4(c,s.a*al*q.z*op);}` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  light(sky) { const [a, b, m] = sky.state, A = LIGHT[a], B = LIGHT[b], mx = k => A[k].map((v, i) => v + (B[k][i] - v) * m); this.u.sun.value.setRGB(...mx('s')); this.u.amb.value.setRGB(...mx('a')); this.u.haze.value.setRGB(...mx('a')).multiplyScalar(.95); this.u.sd.value.copy(sunDir(A.az, A.el)); }
  update(t, cam) {
    const c = cam.matrixWorld.elements, cx = c[12], cy = c[13], cz = c[14], fx = -c[8], fy = -c[9], fz = -c[10]; for (const s of this.list) { s.cx = s.x + Math.sin(t * s.w + s.f) * s.m; s.cy = s.y + Math.sin(t * s.w * .7 + s.f * 2) * s.m * .3; s.cz = s.z + Math.cos(t * s.w * .8 + s.f) * s.m; if (s.v) { s.cx += ((t * s.v + s.f * 40) % 160) - 80; } s.d = (s.cx - cx) * fx + (s.cy - cy) * fy + (s.cz - cz) * fz; } this.list.sort((a, b) => b.d - a.d);
    const P = this.p.array, R = this.q.array; this.list.forEach((s, i) => { P[i * 4] = s.cx; P[i * 4 + 1] = s.cy; P[i * 4 + 2] = s.cz; P[i * 4 + 3] = s.s; R[i * 4] = s.k; R[i * 4 + 1] = s.r + Math.sin(t * .03 + s.f) * .12; R[i * 4 + 2] = s.a; R[i * 4 + 3] = s.b; }); this.p.needsUpdate = this.q.needsUpdate = true;
  }
}
// grass tufts that borrow their light from the baked lawn
export function grass(L, height, rim, skip, count) {
  const g = new THREE.InstancedBufferGeometry(), P = [], I = []; const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  for (let b = 0; b < 5; b++) { const a = rnd() * 6.28, r = .02 + rnd() * .07, x = Math.cos(a) * r, z = Math.sin(a) * r, d = rnd() * 6.28, w = .006 + rnd() * .004, h = .55 + rnd() * .45, l = .25 + rnd() * .4, o = P.length / 4; for (const [k, s] of [[0, -1], [0, 1], [.55, -.8], [.55, .8], [1, 0]]) P.push(x + Math.cos(d) * w * s + Math.sin(d) * l * k * k * .10, h * k, z + Math.sin(d) * w * s - Math.cos(d) * l * k * k * .10, k); I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P.flatMap((v, i) => i % 4 === 3 ? [] : [v])), 3)); g.setAttribute('k', new THREE.BufferAttribute(new Float32Array(P.filter((v, i) => i % 4 === 3)), 1)); g.setIndex(I);
  const A = []; let n = 0; for (let t = 0; t < count * 4 && n < count; t++) { const a = rnd() * 6.2832, R = rim(a), q = Math.sqrt(rnd()) * R * .985, x = Math.cos(a) * q, z = -Math.sin(a) * q; if (skip(x, z)) continue; A.push(x, height(x, z) - .01, z, .10 + rnd() * .13 + (rnd() < .05 ? .1 : 0)); n++; }
  g.setAttribute('ip', new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...L.L2.u, lmA: { value: L.L2.A }, ...G, dry: { value: 0 } }, vertexShader: `attribute vec4 ip;attribute float k;uniform float time,wind;varying float vk;varying vec2 lu;varying float rn;varying vec3 vWP;void main(){float a=fract(sin(dot(ip.xz,vec2(12.9,78.2)))*43758.5)*6.283;rn=fract(a*7.3);vec3 p=position;p.y*=ip.w;p.xz*=.8+ip.w*3.;p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;float w=sin(time*1.5+ip.x*.55+ip.z*.35)*.5+sin(time*2.7+ip.x*1.3-ip.z*.9)*.25+.3;p.xz+=vec2(.8,.35)*w*k*k*ip.w*.55*wind;vec3 q=p+ip.xyz;vWP=q;vk=k;lu=vec2(ip.x,-ip.z)/34.+.5;gl_Position=projectionMatrix*viewMatrix*vec4(q,1.);}`,
    fragmentShader: `varying float vk,rn;varying vec2 lu;varying vec3 vWP;uniform sampler2D lmA,lmB;uniform vec3 lA,lB,fogC;uniform float fogD,fogH;void main(){vec2 u=vec2(lu.x,1.-lu.y);vec3 l=texture2D(lmA,u).rgb*lA+texture2D(lmB,u).rgb*lB;vec3 c=mix(vec3(.028,.075,.018),mix(vec3(.17,.33,.055),vec3(.34,.40,.10),rn*rn),vk);float v=1.+.35*pow(max(0.,dot(normalize(vWP-cameraPosition),normalize(vec3(.6,.2,.6)))),4.)*vk;gl_FragColor=vec4(c*l*.42*v,1.);${FOG_F}}` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData.setLm = () => { m.uniforms.lmA.value = L.L2.A; }; return mesh;
}
export const blob = (() => { let t; return (r = .5, k = .5) => { if (!t) { const n = 64, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const x = (i % n) / 31.5 - 1, y = (i / n | 0) / 31.5 - 1, v = Math.max(0, 1 - Math.hypot(x, y)); d[i * 4 + 3] = 255 * v * v * (3 - 2 * v); } t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.needsUpdate = true; } const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: t, color: 0, transparent: true, opacity: k, depthWrite: false })); m.scale.setScalar(r); m.renderOrder = 1; return m; }; })();
