// 렌더링 엔진: 블렌더에서 구운 6채널 라이트맵 + 상자 투영 반사 + 손전등 그림자 + 후처리
import * as THREE from 'three';
export { THREE };
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
export const W = (x, y, h = 0) => new THREE.Vector3(x, h, -y); // 평면도 좌표(x,y) -> 월드

// ------------------------------------------------------------------ 재질표
const TEX = { // rough 배율, 금속, 노멀 강도, 때(grunge)
  maru: [1, 0, .9, .5], cherry: [1, 0, .7, .35], dark: [1, 0, .7, .3], pine: [1, 0, .8, .4], jangpan: [1, 0, .8, .45], wallA: [1, 0, .8, .75], wallB: [1, 0, .8, .75],
  ceiling: [1, 0, .8, .8], hanji: [1, 0, .8, .4], tileW: [1, 0, 1, .5], tileF: [1, 0, 1, .5], hemp: [1, 0, 1, .3], leather: [1, 0, 1, .3], brass: [1, 1, .6, .2], steel: [1, .75, .7, .3],
  enamel: [1, 0, .7, .5], concrete: [1, 0, 1, .7], quilt: [1, 0, .8, .3], jagae: [1, .15, .7, 0], screen: [1, 0, .7, .15], print: [.75, 0, 0, .15], skin: [1, 0, 1, .2] };
const FLAT = {
  black: ['#0d0d0d', .38, 0], rubber: ['#571012', .5, 0], white: ['#b3ada0', .3, 0], cloth: ['#4a453b', .95, 0], coat: ['#1f171a', .96, 0], apple: ['#701610', .28, 0], pear: ['#9c7838', .55, 0], jujube: ['#451009', .3, 0], chest: ['#331509', .35, 0], rice: ['#cfcabb', .55, 0], wax: ['#dccda8', .4, 0],
  onggi: ['#1f110a', .2, 0], snow: ['#c8d0dc', .8, 0], green: ['#1c2b17', .6, 0], mirror: ['#59605f', .06, 1], water: ['#0a0c0c', .04, 0], curtain: ['#594633', .95, 0], fish: ['#6e5937', .65, 0], shoe: ['#bdbdb6', .4, 0], shoeb: ['#0f0d0d', .35, 0], paper: ['#b5a680', .9, 0], soil: ['#211812', .97, 0], night: ['#05060a', 1, 0], red: ['#6b0c0a', .55, 0], tvglass: ['#0b0f0f', .08, 0] };
export const GROUPS = ['elecA', 'elecB', 'elecC', 'moon', 'candle', 'tv'];
const GAIN = { elecA: 4.2, elecB: 3.1, elecC: 3.6, moon: 2.6, candle: 4.2, tv: 3 };
const TINT = { elecA: [1, .74, .44], elecB: [1, .76, .47], elecC: [1, .83, .58], moon: [.40, .60, 1], candle: [1, .47, .15], tv: [.48, .72, 1] };

export class Engine {
  constructor(canvas) {
    this.canvas = canvas; this.mobile = matchMedia('(pointer:coarse)').matches; this.lights = { elecA: 1, elecB: 1, elecC: 1, moon: 0, candle: 1, tv: 0 };
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.LinearSRGBColorSpace; r.toneMapping = THREE.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0, 1); r.info.autoReset = false;
    this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(66, 1, .04, 60); this.scene.add(this.cam); this.cam.rotation.order = 'YXZ';
    this.scale = this.mobile ? .85 : 1; this.maxDpr = this.mobile ? 1.6 : 1.5; this.time = 0;
    this.U = { uL: { value: GROUPS.map(() => new THREE.Vector3()) }, uTime: { value: 0 }, grunge: { value: null } };
    this.rooms = {}; this.groupObj = {}; this.dyn = {}; this.dynMats = []; this.envs = {}; this.envQueue = [];
    this.fx = { fade: 1, ca: .6, vig: 1, grain: 1, red: 0, warp: 0, exposure: 1, desat: 0, white: 0 };
  }
  // ---------------------------------------------------------------- 불러오기
  async load(base, onProgress) {
    const B = base; let done = 0, total = 1; const tick = () => onProgress(++done / total);
    const [man, lmMax, bin] = await Promise.all([fetch(B + 'house.json').then(r => r.json()), fetch(B + 'lm.json').then(r => r.json()), fetch(B + 'mesh.json').then(r => { if (!r.ok) throw new Error('mesh.json ' + r.status); return r.json(); }).then(j => { const t = atob(j.d), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; })]);
    this.man = man; this.lmMax = lmMax; const TL = new THREE.TextureLoader(), an = Math.min(this.mobile ? 4 : 8, this.r.capabilities.getMaxAnisotropy());
    const files = []; for (const k in TEX) { files.push(k + '_c'); if (k !== 'print') files.push(k + '_n'); }
    files.push('grunge', 'hair'); const lms = ['lm_arch0', 'lm_arch1', 'lm_prop0', 'lm_prop1']; total = files.length + lms.length + 2; tick(); this.T = {};
    const one = (n, url, srgb, lm) => TL.loadAsync(url).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (lm) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } else { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = an; } this.T[n] = t; tick(); });
    await Promise.all([...files.map(n => one(n, B + 'tex/' + n + '.jpg', n.endsWith('_c'))), ...lms.map(n => one(n, B + n + '.jpg', false, true)), new THREE.TextureLoader().loadAsync(B + 'tex/marks.png').then(t => { t.colorSpace = THREE.SRGBColorSpace; this.T.marks = t; })]);
    this.U.grunge.value = this.T.grunge; this.build(man, bin); this.buildGhost(man.ghost, bin); this.buildFx(); tick();
  }
  geom(m, bin) {
    const g = new THREE.BufferGeometry(), q = new Uint16Array(bin, m.p[0], m.p[1]), P = new Float32Array(m.nv * 3), n8 = new Int8Array(bin, m.no[0], m.no[1]), N = new Int8Array(m.nv * 4);
    for (let i = 0; i < m.nv; i++) { for (let k = 0; k < 3; k++) P[i * 3 + k] = m.lo[k] + q[i * 4 + k] / 65535 * m.sc[k]; } N.set(n8);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(N, 4), 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(bin, m.uv[0], m.uv[1]), 2));
    if (m.lm) g.setAttribute('lmuv', new THREE.BufferAttribute(new Uint16Array(bin, m.lm[0], m.lm[1]), 2, true));
    if (m.si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bin, m.si[0], m.si[1]), 4)); const w = new Uint8Array(bin, m.sw[0], m.sw[1]), wf = new Float32Array(w.length); for (let i = 0; i < w.length; i += 4) { const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3] || 1; for (let k = 0; k < 4; k++) wf[i + k] = w[i + k] / s; } g.setAttribute('skinWeight', new THREE.BufferAttribute(wf, 4)); g.setAttribute('vcol', new THREE.BufferAttribute(new Uint8Array(bin, m.c[0], m.c[1]), 4, true)); if (m.mo) g.setAttribute('mo', new THREE.BufferAttribute(new Float32Array(bin, m.mo[0], m.mo[1]), 3)); }
    g.setIndex(new THREE.BufferAttribute(m.i32 ? new Uint32Array(bin, m.i[0], m.i[1]) : new Uint16Array(bin, m.i[0], m.i[1]), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  mat(name, { lm = -1, room = null, probe = null, ghost = false } = {}) {
    const t = TEX[name], f = FLAT[name], p = {}; let gr = .25;
    if (t) { p.map = this.T[name + '_c']; p.metalness = t[1]; gr = t[3]; if (name !== 'print') { p.normalMap = p.roughnessMap = this.T[name + '_n']; p.normalScale = new THREE.Vector2(t[2], t[2]); p.roughness = t[0]; } else p.roughness = .7; }
    else { const c = f || ['#888', .6, 0]; p.color = new THREE.Color(c[0]); p.roughness = c[1]; p.metalness = c[2]; }
    const M = new THREE.MeshStandardMaterial(p); if (name === 'hemp' && ghost) M.color.set('#cfc6b0'); if (['curtain', 'print', 'coat', 'screen'].includes(name) || ghost) M.side = THREE.DoubleSide;
    const box = room && this.man.rooms[room], ue = { value: 1 }; M.userData.ue = ue; if (room) M.envMap = this.env(room).texture;
    const own = { uProbe: probe || { value: new THREE.Vector3() }, uInh: { value: 0 }, bMin: { value: new THREE.Vector3(0, -9, 0) }, bMax: { value: new THREE.Vector3(1, 9, 1) }, bC: { value: new THREE.Vector3() }, uE: ue }; M.userData.own = own;
    if (box) { own.bMin.value.set(box[0], room === 'entr' ? -.18 : 0, -box[3]); own.bMax.value.set(box[2], 2.42, -box[1]); own.bC.value.copy(this.env(room).center); }
    const key = [lm >= 0, !!box, ghost, gr > 0].join(); M.customProgramCacheKey = () => key;
    M.onBeforeCompile = s => {
      Object.assign(s.uniforms, this.U, own, lm >= 0 ? { lm0: { value: this.T[lm ? 'lm_prop0' : 'lm_arch0'] }, lm1: { value: this.T[lm ? 'lm_prop1' : 'lm_arch1'] } } : {}, { uGr: { value: gr } });
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${lm >= 0 ? 'attribute vec2 lmuv; varying vec2 vLm;' : ''} ${ghost ? 'attribute vec4 vcol; varying vec3 vC; attribute vec3 mo; uniform float uInh;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${lm >= 0 ? 'vLm=lmuv;' : ''} ${ghost ? 'vC=vcol.rgb*1.1; transformed+=mo*uInh;' : ''}`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz;`);
      let fs = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; uniform vec3 uL[6]; uniform float uTime,uGr,uE; uniform sampler2D grunge; uniform vec3 uProbe,bMin,bMax,bC; ${lm >= 0 ? 'uniform sampler2D lm0,lm1; varying vec2 vLm;' : ''} ${ghost ? 'varying vec3 vC;' : ''} vec3 nmT=vec3(0.,0.,1.);`)
        .replace('#include <map_fragment>', `#include <map_fragment>\n ${ghost ? 'diffuseColor.rgb*=vC*vC;' : `{ vec3 g1=texture2D(grunge,vWP.xz*.17+vWP.y*vec2(.21,.13)).rgb; float dr=texture2D(grunge,vec2((vWP.x+vWP.z)*.35,vWP.y*.22)).b; diffuseColor.rgb*=mix(1.,.42+.95*g1.r-.35*smoothstep(.45,.8,dr)*step(.02,vWP.y),uGr); }`}`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness;\n#ifdef USE_ROUGHNESSMAP\n roughnessFactor*=texture2D(roughnessMap,vRoughnessMapUv).b;\n#endif`)
        .replace('#include <normal_fragment_maps>', `#ifdef USE_NORMALMAP_TANGENTSPACE\n vec3 mapN; mapN.xy=texture2D(normalMap,vNormalMapUv).xy*2.-1.; mapN.xy*=normalScale; mapN.z=sqrt(max(.05,1.-dot(mapN.xy,mapN.xy))); nmT=mapN; normal=normalize(tbn*mapN);\n#endif`)
        .replace('#include <lights_fragment_maps>', `
          vec3 irr; ${lm >= 0 ? `vec3 la=texture2D(lm0,vLm).rgb, lb=texture2D(lm1,vLm).rgb; la*=la; lb*=lb; irr=la.r*uL[0]+la.g*uL[1]+la.b*uL[2]+lb.r*uL[3]+lb.g*uL[4]+lb.b*uL[5];` : `irr=uProbe*(.72+.38*inverseTransformDirection(normal,viewMatrix).y);`}
          irr*=clamp(1.+dot(nmT.xy,vec2(.55,.8))*.85,.35,1.7); irradiance+=irr;
          #if defined(USE_ENVMAP)
          { vec3 rv=reflect(-geometryViewDir,normal); rv=normalize(mix(rv,normal,material.roughness*material.roughness)); rv=inverseTransformDirection(rv,viewMatrix);
            vec3 t1=(bMax-vWP)/rv,t2=(bMin-vWP)/rv; vec3 tm=max(t1,t2); float d=min(min(tm.x,tm.y),tm.z); vec3 pr=vWP+rv*max(d,0.)-bC;
            float occ=clamp(dot(irr,vec3(.6))*2.5+.15,0.,1.); radiance+=textureCubeUV(envMap,pr,material.roughness).rgb*uE*occ; }
          #endif`);
      if (ghost) fs = fs.replace('#include <dithering_fragment>', `{ float rim=pow(1.-saturate(dot(normalize(vViewPosition),normal)),3.); gl_FragColor.rgb+=uProbe*diffuseColor.rgb*rim*1.1; }`);
      s.fragmentShader = fs;
    };
    return M;
  }
  env(room) {
    if (!this.envs[room]) {
      const b = this.man.rooms[room] || [0, 0, 5, 5]; if (!this.pmrem) { this.pmrem = new THREE.PMREMGenerator(this.r); this.cubeRT = new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cubeCam = new THREE.CubeCamera(.05, 30, this.cubeRT); const s = new THREE.Scene(); this.blank = s; }
      const rt = this.pmrem.fromCubemap(this.cubeRT.texture); this.envs[room] = { rt, texture: rt.texture, center: W((b[0] + b[2]) / 2, (b[1] + b[3]) / 2, room === 'corr' ? 1.3 : 1.25) };
      if (room === 'anbang') this.envs[room].center.copy(W(6.4, 2.6, 1.2));
    }
    return this.envs[room];
  }
  refreshEnv() { this.envQueue = Object.keys(this.envs).filter(k => k !== 'yard'); }
  stepEnv(all) {
    if (!this.envQueue.length) return;
    do {
      const k = this.envQueue.shift(), e = this.envs[k], vis = new Map(); const spot = this.flash.visible; this.flash.visible = false;
      for (const g in this.groupObj) { vis.set(g, this.groupObj[g].visible); this.groupObj[g].visible = g === k || (k === 'maru' && g === 'corr') || (k === 'corr' && g === 'maru') || (k === 'entr' && g === 'maru'); }
      const hide = [this.ghost, this.dust, this.snow, this.shafts].filter(Boolean).map(o => [o, o.visible]); hide.forEach(([o]) => o.visible = false);
      const envOff = []; for (const g in this.groupObj) this.groupObj[g].traverse(o => { if (o.material?.userData.ue) { envOff.push([o.material, o.material.userData.ue.value]); o.material.userData.ue.value = 0; } });
      this.cubeCam.position.copy(e.center); this.cubeCam.update(this.r, this.scene); this.pmrem.fromCubemap(this.cubeRT.texture, e.rt);
      envOff.forEach(([m]) => m.userData.ue.value = 1); hide.forEach(([o, v]) => o.visible = v); vis.forEach((v, g) => this.groupObj[g].visible = v); this.flash.visible = spot;
    } while (all && this.envQueue.length);
    this.r.setRenderTarget(null);
  }
  build(man, bin) {
    const cache = {}, G = n => this.groupObj[n] ||= this.scene.add(new THREE.Group()).children.at(-1);
    for (const m of man.meshes) {
      const pane = m.g.startsWith('P_'), g = pane ? m.g.slice(2) : m.g; let M;
      if (pane) M = this.paneMat(m.m, g); else if (m.m === 'lampw') { M = cache['lamp' + g] ||= new THREE.MeshBasicMaterial({ color: '#443c30' }); (this.lampMats ||= {})[g] = M; }
      else M = cache[g + m.m] ||= this.mat(m.m, { lm: m.a, room: g === 'yard' ? null : g });
      const o = new THREE.Mesh(this.geom(m, bin), M); o.name = m.n; o.castShadow = !pane && !['ceiling', 'lampw', 'snow'].includes(m.m); o.receiveShadow = !pane; o.matrixAutoUpdate = false; G(g).add(o);
    }
    for (const n in man.dyn) {
      const d = man.dyn[n], o = new THREE.Group(), probe = { value: new THREE.Vector3() }; o.position.set(...d.p); o.rotation.y = d.r; o.userData.base = { p: o.position.clone(), r: d.r };
      for (const m of d.m) { const M = m.m.endsWith('pane') ? this.paneMat(m.m, n) : this.mat(m.m, { room: 'maru', probe }); if (M.userData.ue) M.userData.ue.value = .8; const e = new THREE.Mesh(this.geom(m, bin), M); e.castShadow = !m.m.endsWith('pane') && !n.startsWith('it_'); e.receiveShadow = true; o.add(e); }
      o.userData.probe = probe; this.dyn[n] = o; this.scene.add(o);
    }
    this.probes = man.probes;
  }
  paneMat(kind, id) {
    const gl = kind === 'glasspane', u = { uCol: { value: new THREE.Color() }, uTime: this.U.uTime, map: { value: this.T.hanji_c }, sil: { value: null }, uS: { value: new THREE.Vector4(0, 0, .3, 0) }, uFl: { value: new THREE.Vector4(0, 0, 0, 0) }, uFd: { value: new THREE.Vector3() }, uFc: { value: 0 } };
    const M = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexShader: `varying vec2 vUv;varying vec3 vP,vV,vN;void main(){vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;vV=cameraPosition-w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader: `varying vec2 vUv;varying vec3 vP,vV,vN;uniform vec3 uCol,uFd;uniform vec4 uS,uFl;uniform float uTime,uFc;uniform sampler2D map,sil;
        float h(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        void main(){ vec3 t=${gl ? 'vec3(.55+.35*n(vP.xy*vec2(1.)+vP.z*3.+vP.y*4.)+.22*n(vec2(vP.x+vP.z,vP.y)*38.))' : 'texture2D(map,vUv).rgb*1.35'}; vec3 c=uCol*t;
          float ax=${/slide|frontdoor/.test(id) ? '1.' : '1.'}; vec2 q=vec2(((abs(vN.x)>.5?vP.z:vP.x)-uS.x)/uS.z+.5,(vP.y-uS.y)/2.7); float s=0.; if(uS.w>0.&&q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ s=textureLod(sil,q,${gl ? '3.2' : '2.'}).r; } c*=1.-s*uS.w*.94;
          ${gl ? 'float fr=smoothstep(.62,.95,n(vec2(vP.x+vP.z,vP.y)*3.)+ (1.-smoothstep(.0,.35,vP.y-.75))*.35); c=mix(c,uCol*1.25,fr*.5);' : ''}
          vec3 L=uFl.xyz-vP; float d=length(L); L/=d; float sp=smoothstep(.80,.97,dot(-L,uFd)); c+=t*vec3(1.,.93,.80)*sp*uFc*${gl ? '.07' : '.07'}/(1.+d*d); gl_FragColor=vec4(c,1.); }` });
    M.userData.kind = kind; M.userData.id = id; (this.panes ||= []).push(M); return M;
  }
  // ---------------------------------------------------------------- 그것
  buildGhost(G, bin) {
    const root = this.ghost = new THREE.Group(), B = this.bones = {}, list = [], pos = {}; for (const [n, p, x] of G.bones) { const b = new THREE.Bone(); b.name = n; pos[n] = x; if (p) { b.position.set(x[0] - pos[p][0], x[1] - pos[p][1], x[2] - pos[p][2]); B[p].add(b); } else { b.position.set(...x); root.add(b); } b.userData.rest = b.position.clone(); B[n] = b; list.push(b); }
    root.updateMatrixWorld(true); const sk = new THREE.Skeleton(list), probe = this.ghostProbe = { value: new THREE.Vector3(.1, .1, .1) }; this.ghostMats = [];
    for (const m of G.m) {
      let M; if (m.m === 'hair') M = this.hairMat(probe); else { M = this.mat(m.m, { room: 'corr', probe, ghost: true }); M.userData.ue.value = .25; } this.ghostMats.push(M);
      const g = this.geom(m, bin); if (!g.attributes.mo) g.setAttribute('mo', new THREE.BufferAttribute(new Float32Array(m.nv * 3), 3)); const o = new THREE.SkinnedMesh(g, M); o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true; o.bind(sk, new THREE.Matrix4()); root.add(o);
    }
    root.visible = false; this.scene.add(root);
  }
  hairMat(probe) {
    const M = new THREE.MeshStandardMaterial({ color: '#0b0908', roughness: .42, alphaMap: this.T.hair, alphaTest: .32, side: THREE.DoubleSide }); M.userData.own = { uInh: { value: 0 } }; this.T.hair.wrapT = THREE.ClampToEdgeWrapping;
    M.onBeforeCompile = s => { s.uniforms.uProbe = probe; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 vcol; attribute vec3 mo;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uProbe;').replace('#include <alphamap_fragment>', 'diffuseColor.a*=texture2D(alphaMap,vec2(vAlphaMapUv.x,1.-vAlphaMapUv.y*.96)).g*1.5;').replace('#include <lights_fragment_maps>', 'irradiance+=uProbe;'); }; return M;
  }
  silhouette() { // 창호지에 비칠 그림자를 실제 모델에서 뽑는다
    const rt = new THREE.WebGLRenderTarget(256, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), c = new THREE.OrthographicCamera(-.75, .75, 2.7, 0, .1, 10), s = new THREE.Scene(), g = this.ghost, par = g.parent, v = g.visible, p = g.position.clone(), r = g.rotation.y;
    c.position.set(0, 0, 5); s.background = new THREE.Color(0); g.position.set(0, 0, 0); g.rotation.y = -.5; g.visible = true; s.add(g); const keep = []; g.traverse(o => { if (o.isMesh) { keep.push([o, o.material]); o.material = new THREE.MeshBasicMaterial({ color: '#fff', side: 2 }); } });
    s.updateMatrixWorld(true); this.r.setRenderTarget(rt); this.r.render(s, c); this.r.setRenderTarget(null); keep.forEach(([o, m]) => { o.material.dispose(); o.material = m; }); par.add(g); g.position.copy(p); g.rotation.y = r; g.visible = v; this.sil = rt.texture; this.panes.forEach(m => m.uniforms.sil.value = rt.texture);
  }
  probeAt(x, y, out) { // 가까운 프로브 4개 보간
    let best = this._pb ||= [[], [], [], []], n = 0; const z = -y, L = this.U.uL.value; for (const b of best) b[0] = 1e9;
    for (const p of this.probes) { const d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best[3][0]) { let i = 3; const e = best[3]; while (i > 0 && best[i - 1][0] > d) { best[i] = best[i - 1]; i--; } e[0] = d; e[1] = p; best[i] = e; } }
    out.set(0, 0, 0); let w = 0; for (const [d, p] of best) { const k = 1 / (d + .05); w += k; for (let i = 0; i < 6; i++) out.addScaledVector(L[i], p[2 + i] / this.lmMax[i] * k); } return out.multiplyScalar(1 / w);
  }
  // ---------------------------------------------------------------- 빛과 효과
  buildFx() {
    const f = this.flash = new THREE.SpotLight('#ffe9c4', 0, 14, .60, .8, 1.6); f.castShadow = true; f.shadow.mapSize.set(this.mobile ? 768 : 1024, this.mobile ? 768 : 1024); f.shadow.camera.near = .12; f.shadow.camera.far = 14; f.shadow.bias = -.0012; f.shadow.normalBias = .012; f.shadow.radius = 3; f.target = new THREE.Object3D();
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const x = cv.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256); let g = x.createRadialGradient(128, 128, 4, 128, 128, 124); g.addColorStop(0, '#fff'); g.addColorStop(.22, '#e9e4da'); g.addColorStop(.34, '#a9a297'); g.addColorStop(.62, '#6d675e'); g.addColorStop(.88, '#3a362f'); g.addColorStop(1, '#000'); x.fillStyle = g; x.beginPath(); x.arc(128, 128, 124, 0, 7); x.fill(); x.globalAlpha = .13; x.lineWidth = 3; for (const r of [36, 52, 71, 96]) { x.strokeStyle = r % 2 ? '#fff' : '#000'; x.beginPath(); x.arc(126, 130, r, 0, 7); x.stroke(); }
    f.map = new THREE.CanvasTexture(cv); f.visible = false; this.scene.add(f, f.target); this.flashOn = 0;
    this.key = new THREE.PointLight('#ff9b4a', 0, 5, 2); this.scene.add(this.key); // 연출용 보조광
    // 촛불
    this.flames = []; const fm = this.flameMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.U.uTime, k: { value: 1 } }, vertexShader: `varying vec2 v;uniform float uTime,k;void main(){v=uv;vec4 c=modelViewMatrix*vec4(0,0,0,1);float s=length(vec3(modelMatrix[0]));vec2 p=position.xy;p.x+=sin(uTime*7.+modelMatrix[3].z*9.)*.0035*max(0.,uv.y-.2);c.xy+=p*s;gl_Position=projectionMatrix*c;}`, fragmentShader: `varying vec2 v;uniform float uTime,k;void main(){vec2 p=(v-vec2(.5,.36))*vec2(1.,1.);float y=(v.y-.30)/.42;float w=.050*sqrt(max(0.,y))*pow(max(0.,1.-y),.65)*2.6;float f=smoothstep(w,w*.25,abs(v.x-.5))*step(0.,y)*step(y,1.);vec3 c=mix(vec3(1.,.42,.08),vec3(1.,.86,.50),smoothstep(.75,.15,y))*f*5.;c+=vec3(1.,.42,.12)*exp(-dot(p,p)*26.)*.42;c+=vec3(.1,.25,1.)*f*smoothstep(.18,0.,y);gl_FragColor=vec4(c*k,1.);}` });
    for (const y of [1.72, 3.28]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), fm); o.position.copy(W(8.38, y, .46 + .432 + .035)); this.scene.add(o); this.flames.push(o); }
    // 향 연기
    const sm = this.smokeMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { uTime: this.U.uTime, k: { value: 0 }, c: { value: new THREE.Color() } }, vertexShader: `varying vec2 v;uniform float uTime;void main(){v=uv;vec4 w=modelMatrix*vec4(0,0,0,1);vec3 r=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0]));float y=uv.y;float a=sin(y*9.-uTime*1.3)*.05*y+sin(y*21.-uTime*2.1)*.022*y;w.xyz+=r*(position.x*(.12+y*1.4)+a);w.y+=y*1.25;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: `varying vec2 v;uniform float uTime,k;uniform vec3 c;void main(){float x=abs(v.x-.5)*2.;float a=(1.-smoothstep(.0,1.,x))*(.5+.5*sin(v.y*30.-uTime*3.+x*4.))*smoothstep(1.,.35,v.y)*smoothstep(0.,.03,v.y);gl_FragColor=vec4(c,a*.30*k);}` });
    this.smoke = new THREE.Mesh(new THREE.PlaneGeometry(.10, 1, 6, 40), sm); this.smoke.position.copy(W(7.37, 2.5, .40)); this.smoke.frustumCulled = false; this.scene.add(this.smoke);
    // 달빛 줄기
    this.shafts = new THREE.Group(); this.shaftMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { uTime: this.U.uTime, c: { value: new THREE.Color() } }, vertexShader: `attribute float t;varying float vt;varying vec3 vP;void main(){vt=t;vec4 w=modelMatrix*vec4(position,1.);vP=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}`, fragmentShader: `varying float vt;varying vec3 vP;uniform vec3 c;uniform float uTime;float h(vec3 p){return fract(sin(dot(p,vec3(12.98,78.23,37.7)))*43758.5);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}void main(){float a=(1.-vt);a*=a*(.45+.8*n(vP*2.6+vec3(uTime*.09,uTime*.05,0.)));gl_FragColor=vec4(c*a,1.);}` });
    const dir = new THREE.Vector3(.80, -.62, -.42);
    for (const [ax, c, face, a0, a1, z0, z1, kind] of this.man.win) {
      if (kind !== 'glass') continue; if (ax === 'x' ? face < 0 : face < 0) continue; const n = 2, V = [], T = [], I = [];
      for (let i = 0; i < n; i++) { const p0 = a0 + (a1 - a0) * (i + .05) / n, p1 = a0 + (a1 - a0) * (i + .95) / n, q = [[p0, z0], [p1, z0], [p1, z1], [p0, z1]].map(([a, z]) => ax === 'x' ? W(c, a, z) : W(a, c, z)), b = V.length / 3; for (const [t, m] of [[0, 0], [1, 2.9]]) for (const v of q) { const k = Math.min(m, (v.y - 0) / .62); V.push(v.x + dir.x * k, v.y + dir.y * k, v.z + dir.z * k); T.push(t); } for (let e = 0; e < 4; e++) { const f0 = (e + 1) % 4; I.push(b + e, b + f0, b + 4 + f0, b + e, b + 4 + f0, b + 4 + e); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setAttribute('t', new THREE.Float32BufferAttribute(T, 1)); g.setIndex(I); this.shafts.add(new THREE.Mesh(g, this.shaftMat));
    } this.scene.add(this.shafts);
    // 먼지 (손전등 빛 속에서만 보인다)
    const N = this.mobile ? 420 : 800, dp = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) dp[i] = Math.random(); const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    this.dustMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: this.U.uTime, cam: { value: new THREE.Vector3() }, fp: { value: new THREE.Vector3() }, fd: { value: new THREE.Vector3() }, k: { value: 0 }, amb: { value: new THREE.Vector3() }, px: { value: 800 } }, vertexShader: `uniform vec3 cam,fp,fd,amb;uniform float uTime,k,px;varying vec3 c;void main(){vec3 s=vec3(5.,2.6,5.);vec3 p=position*s+vec3(sin(uTime*.21+position.y*40.)*.25,-uTime*.018,cos(uTime*.17+position.x*50.)*.25);p=mod(p-cam+s*.5,s)-s*.5+cam;vec3 L=p-fp;float d=length(L);float sp=smoothstep(.84,.97,dot(L/d,fd));c=vec3(1.,.9,.72)*sp*k*.075/(.35+d*d*.5)+amb*.05;vec4 v=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;float z=max(.12,-v.z);gl_PointSize=clamp(px*.0042/z*(.5+position.z),1.,9.);c*=smoothstep(.12,.45,z);}`, fragmentShader: `varying vec3 c;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(c*smoothstep(.5,.05,r),1.);}` });
    this.dust = new THREE.Points(dg, this.dustMat); this.dust.frustumCulled = false; this.scene.add(this.dust);
    // 눈
    const sg = new THREE.BufferGeometry(), sp = new Float32Array(1500 * 3); for (let i = 0; i < sp.length; i++) sp[i] = Math.random(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    this.snowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: this.U.uTime, px: { value: 800 }, k: { value: 1 } }, vertexShader: `uniform float uTime,px;varying float a;void main(){vec3 s=vec3(11.,5.5,6.2);vec3 q=position*s;q.y=mod(q.y-uTime*(.55+position.x*.5),s.y);q.x=mod(q.x+uTime*.35+sin(uTime*.7+position.z*30.)*.35,s.x);vec4 v=viewMatrix*vec4(vec3(-3.,-.35,2.15)+q,1.);gl_Position=projectionMatrix*v;gl_PointSize=clamp(px*.013/-v.z*(.5+position.y),1.5,14.);a=.35+.5*position.z;}`, fragmentShader: `varying float a;uniform float k;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(vec3(.42,.52,.70)*k,a*smoothstep(.5,.1,r));}` });
    this.snow = new THREE.Points(sg, this.snowMat); this.snow.frustumCulled = false; this.snow.visible = false; this.scene.add(this.snow);
    // 키 눈금 (대문 바깥 기둥)
    const cvm = document.createElement('canvas'), cx = cvm.getContext('2d'), tmp = document.createElement('canvas'); cvm.width = tmp.width = 128; cvm.height = tmp.height = 1024; cx.filter = 'none'; cx.drawImage(this.T.pine_c.image, 0, 0, 200, 512, 0, 0, 128, 1024); cx.fillStyle = 'rgba(20,12,8,.45)'; cx.fillRect(0, 0, 128, 1024);
    const tc = tmp.getContext('2d'), ink = (c, dy) => { tc.globalCompositeOperation = 'source-over'; tc.clearRect(0, 0, 128, 1024); tc.drawImage(this.T.marks.image, 0, 0); tc.globalCompositeOperation = 'source-in'; tc.fillStyle = c; tc.fillRect(0, 0, 128, 1024); cx.drawImage(tmp, 0, dy); }; ink('#0a0604', 3); ink('#f1dcb4', 0); // 새로 깎인 나무 속살
    const mt = new THREE.CanvasTexture(cvm); mt.colorSpace = THREE.SRGBColorSpace; mt.anisotropy = 4; const mk = new THREE.Mesh(new THREE.PlaneGeometry(.25, 2.55), new THREE.MeshBasicMaterial({ map: mt, color: '#8d9cc0' })), post = new THREE.Mesh(new THREE.BoxGeometry(.25, 2.6, .05), new THREE.MeshBasicMaterial({ color: '#07080c' })); mk.position.copy(W(3.05, -1.972, 1.02)); post.position.copy(W(3.05, -1.945, 1.02)); this.groupObj.yard.add(post, mk);
    this.sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 14), new THREE.ShaderMaterial({ vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 v;void main(){gl_FragColor=vec4(mix(vec3(.030,.040,.062),vec3(.006,.009,.018),smoothstep(.1,.7,v.y)),1.);}' })); this.sky.position.copy(W(2.5, -13, 5)); this.sky.rotation.y = Math.PI; this.groupObj.yard.add(this.sky); this.groupObj.yard.visible = false;
    // 후처리
    const quad = this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; this.ps = new THREE.Scene(); this.ps.add(quad); this.pc = new THREE.Camera();
    const V = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', S = (u, f) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: V, fragmentShader: 'varying vec2 v;' + f, depthTest: false, depthWrite: false });
    this.mDown = S({ t: { value: null }, px: { value: new THREE.Vector2() }, th: { value: 0 } }, `uniform sampler2D t;uniform vec2 px;uniform float th;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.);vec3 s=min(texture2D(t,v+o*px).rgb,vec3(12.));c+=s;}c*=.25;if(th>0.){float l=max(c.r,max(c.g,c.b));c*=smoothstep(th,th*3.,l);}gl_FragColor=vec4(c,1.);}`);
    this.mUp = S({ t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .7 } }, `uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=vec3(0.);for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++){float w=(x==0?2.:1.)*(y==0?2.:1.);c+=texture2D(t,v+vec2(x,y)*px).rgb*w;}gl_FragColor=vec4(c/16.*k+texture2D(b,v).rgb,1.);}`);
    this.mOut = S({ t: { value: null }, b: { value: null }, time: { value: 0 }, fade: { value: 0 }, ca: { value: 1 }, vig: { value: 1 }, grain: { value: 1 }, red: { value: 0 }, warp: { value: 0 }, expo: { value: 1 }, des: { value: 0 }, white: { value: 0 }, asp: { value: 1 }, haze: { value: 0 }, res: { value: new THREE.Vector2(1, 1) } }, `uniform sampler2D t,b;uniform float time,fade,ca,vig,grain,red,warp,expo,des,white,asp,haze;uniform vec2 res;
      float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
      vec3 tm(vec3 x){ x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x; vec3 a=x*(x+.0245786)-.000090537,c=x*(.983729*x+.4329510)+.238081; x=a/c; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.); }
      void main(){ vec2 c=v-.5; float r2=dot(c,c); vec2 u=.5+c*(1.-.035*r2); u+=warp*vec2(sin(v.y*23.+time*11.),cos(v.x*19.+time*9.))*.012; vec2 o=c*r2*.0125*ca*(1.+warp*7.);
        vec3 k=vec3(texture2D(t,u-o).r,texture2D(t,u).g,texture2D(t,u+o).b); k+=texture2D(b,u).rgb*.55; vec2 hz=vec2(c.x*asp,c.y); k+=vec3(1.,.88,.66)*haze*exp(-dot(hz,hz)*9.)*.0011;
        k*=expo; k*=1.-vig*smoothstep(.12,.95,length(c*vec2(1.,1.12))*1.25)*.86; k=tm(k*1.25); float l=dot(k,vec3(.3,.59,.11)); k=mix(k,k*mix(vec3(.80,.98,1.16),vec3(1.08,1.,.88),smoothstep(.0,.45,l)),.55); k=mix(k,vec3(l),des); k=pow(max(k,0.),vec3(1./2.2));
        k=mix(k,k*k*(3.-2.*k),.32); k=mix(k,vec3(l*1.6+.1,0.,0.),red*smoothstep(.15,.7,length(c))); float g=h(floor(v*res)+floor(time*24.)*17.)-.5; k+=g*.062*grain*(1.-.6*l); k=mix(k,vec3(.93,.95,1.),white); gl_FragColor=vec4(k*fade,1.); }`);
    this.resize();
  }
  resize() {
    const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.maxDpr), pw = Math.max(2, Math.round(w * d)), ph = Math.max(2, Math.round(h * d)); this.r.setPixelRatio(1); this.r.setSize(pw, ph, false); this.cam.aspect = w / h; this.pw = pw; this.ph = ph;
    const rw = Math.max(2, Math.round(pw * this.scale)), rh = Math.max(2, Math.round(ph * this.scale)); this.rts?.forEach(t => t.dispose()); const o = { type: THREE.HalfFloatType, depthBuffer: false };
    this.rt = new THREE.WebGLRenderTarget(rw, rh, { type: THREE.HalfFloatType, samples: this.mobile ? 2 : 4 }); this.bl = []; let a = rw, b = rh; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.bl.push(new THREE.WebGLRenderTarget(a, b, o)); } this.bu = this.bl.slice(0, 4).map(t => new THREE.WebGLRenderTarget(t.width, t.height, o)); this.rts = [this.rt, ...this.bl, ...this.bu]; this.rw = rw; this.rh = rh; this.dustMat.uniforms.px.value = this.snowMat.uniforms.px.value = rh; this.fov();
  }
  fov(z = 0) { const a = this.cam.aspect; this.cam.fov = (a < 1 ? lerp(84, 66, clamp((a - .45) / .55)) : a > 1.9 ? 60 : 66) - z; this.cam.updateProjectionMatrix(); }
  updateLights(dt) {
    const L = this.lights, t = this.time, U = this.U.uL.value, C = L.candle * (.84 + .10 * Math.sin(t * 9.1) * Math.sin(t * 3.7) + .08 * Math.sin(t * 17.3 + Math.sin(t * 5))), tv = L.tv * (.65 + .35 * Math.sin(t * 31) * Math.sin(t * 13.7)), K = { ...L, candle: C, tv };
    GROUPS.forEach((g, i) => { const c = TINT[g], k = K[g] * this.lmMax[i] * Math.PI * GAIN[g]; U[i].set(c[0] * k, c[1] * k, c[2] * k); });
    this.flameMat.uniforms.k.value = clamp(L.candle * 2) * (.85 + .15 * Math.sin(t * 13)); const mo = L.moon; this.shaftMat.uniforms.c.value.setRGB(.013 * mo, .020 * mo, .034 * mo); this.shafts.visible = mo > .05; this.snowMat.uniforms.k.value = .25 + mo * .9;
    const lm = this.lampMats, set = (n, k, c) => lm[n]?.color.setRGB(c[0] * (.03 + k * 2.6), c[1] * (.03 + k * 2.6), c[2] * (.03 + k * 2.6)); set('maru', L.elecA, TINT.elecA); set('entr', L.elecA, TINT.elecA); set('corr', L.elecA, TINT.elecA); set('anbang', L.elecB, TINT.elecB); for (const n of ['kitchen', 'halmoni', 'bath', 'storage']) set(n, L.elecC, TINT.elecC);
    const f = this.flash, on = f.visible, fp = f.position, fd = this._fd ||= new THREE.Vector3(); fd.copy(f.target.position).sub(fp).normalize(); const k = on ? f.intensity : 0;
    for (const p of this.panes) { const u = p.uniforms, id = p.userData.id; u.uFl.value.set(fp.x, fp.y, fp.z, 0); u.uFd.value.copy(fd); u.uFc.value = k * .5; const night = .035 + mo * .34; if (id === 'slide0' || id === 'slide1') u.uCol.value.setRGB(.10 * C + .20 * L.elecB + .09 * L.elecA + .10 * tv + .012 * mo, .055 * C + .15 * L.elecB + .068 * L.elecA + .16 * tv + .018 * mo, .022 * C + .09 * L.elecB + .04 * L.elecA + .24 * tv + .03 * mo); else if (p.userData.kind === 'hanjipane') u.uCol.value.setRGB(night * .30, night * .42, night * .66); else u.uCol.value.setRGB(night * .36, night * .52, night * .85); }
    const du = this.dustMat.uniforms; du.cam.value.copy(this.cam.position); du.fp.value.copy(fp); du.fd.value.copy(fd); du.k.value = k * .12; this.probeAt(this.cam.position.x, -this.cam.position.z, du.amb.value).multiplyScalar(.12); this.smokeMat.uniforms.c.value.setRGB(.12 + .5 * L.elecB + .35 * C, .10 + .42 * L.elecB + .20 * C, .10 + .33 * L.elecB + .12 * C);
    for (const n in this.dyn) { const o = this.dyn[n]; if (!o.visible) continue; const p = o.getWorldPosition(this._v ||= new THREE.Vector3()); this.probeAt(p.x, -p.z, o.userData.probe.value); }
    if (this.ghost.visible) this.probeAt(this.ghost.position.x, -this.ghost.position.z, this.ghostProbe.value).multiplyScalar(1.15);
  }
  pass(m, rt) { this.quad.material = m; this.r.setRenderTarget(rt); this.r.render(this.ps, this.pc); }
  render(dt) {
    this.time += dt; this.U.uTime.value = this.time; this.updateLights(dt); this.stepEnv(); const r = this.r, F = this.fx, o = this.mOut.uniforms; r.info.reset();
    r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    let src = this.rt.texture; const D = this.mDown.uniforms; this.bl.forEach((t, i) => { D.t.value = src; D.th.value = i ? 0 : .55; D.px.value.set(.5 / t.width, .5 / t.height); this.pass(this.mDown, t); src = t.texture; });
    const Q = this.mUp.uniforms; for (let i = 3; i >= 0; i--) { Q.t.value = src; Q.b.value = this.bl[i].texture; const p = i === 3 ? this.bl[4] : this.bu[i + 1]; Q.px.value.set(1 / p.width, 1 / p.height); this.pass(this.mUp, this.bu[i]); src = this.bu[i].texture; }
    o.t.value = this.rt.texture; o.b.value = src; o.time.value = this.time; o.fade.value = F.fade; o.ca.value = F.ca; o.vig.value = F.vig; o.grain.value = F.grain; o.red.value = F.red; o.warp.value = F.warp; o.expo.value = F.exposure; o.des.value = F.desat; o.white.value = F.white; o.asp.value = this.cam.aspect; o.haze.value = this.flash.visible ? this.flash.intensity : 0; o.res.value.set(this.pw, this.ph); this.pass(this.mOut, null);
  }
}
