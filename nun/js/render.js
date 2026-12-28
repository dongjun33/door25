// HDR renderer: scene -> bloom -> grade, plus the "eyes closed" view.
import * as THREE from 'three';
export const Q = { scale: 1, msaa: 4, grass: 1, refl: .5 };
const FSQ = new THREE.BufferGeometry();
FSQ.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam2 = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc2 = new THREE.Scene(), tri = new THREE.Mesh(FSQ);
tri.frustumCulled = false; sc2.add(tri);
const VS = 'varying vec2 vUv;void main(){vUv=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false });
const T = v => ({ value: v });

const NOISE = `
float h12(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;

export class View {
  constructor(canvas) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
    r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.autoClear = true; r.info.autoReset = true;
    this.camera = new THREE.PerspectiveCamera(70, 1, .05, 400);
    this.scene = new THREE.Scene();
    this.pulses = Array.from({ length: 4 }, () => new THREE.Vector4(0, 0, 0, -99)); this.pi = 0;
    this.inner = []; // objects that glow behind closed eyelids: {o,mat}
    this.build();
  }
  build() {
    const D = pass(`varying vec2 vUv;uniform sampler2D t;uniform vec2 px;uniform float first;
      vec3 s(vec2 o){vec3 c=texture2D(t,vUv+o*px).rgb;c=min(c,vec3(24.));return first>.5?c/(1.+max(c.r,max(c.g,c.b))*.25):c;}
      void main(){vec3 a=s(vec2(0))*.125+(s(vec2(-2,-2))+s(vec2(2,-2))+s(vec2(-2,2))+s(vec2(2,2)))*.03125+(s(vec2(0,-2))+s(vec2(-2,0))+s(vec2(2,0))+s(vec2(0,2)))*.0625+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.125;
      gl_FragColor=vec4(max(a,0.),1.);}`, { t: T(null), px: T(new THREE.Vector2()), first: T(0) });
    const U = pass(`varying vec2 vUv;uniform sampler2D t,b;uniform vec2 px;uniform float k;
      vec3 s(vec2 o){return texture2D(t,vUv+o*px).rgb;}
      void main(){vec3 a=s(vec2(0))*.25+(s(vec2(-1,0))+s(vec2(1,0))+s(vec2(0,-1))+s(vec2(0,1)))*.125+(s(vec2(-1,-1))+s(vec2(1,-1))+s(vec2(-1,1))+s(vec2(1,1)))*.0625;
      gl_FragColor=vec4(texture2D(b,vUv).rgb+a*k,1.);}`, { t: T(null), b: T(null), px: T(new THREE.Vector2()), k: T(1) });
    // what is left of the world when the eyes are shut: depth edges, lit by footsteps and heartbeat
    const E = pass(`varying vec2 vUv;uniform sampler2D tDepth,tPrev,tInner;uniform vec2 px,mpx;uniform float near,far,time,dt,amt,base;uniform mat4 iVP;uniform vec3 eye;uniform vec4 pul[4];uniform vec3 tint;${NOISE}
      float lz(vec2 u){float d=texture2D(tDepth,u).r;return near*far/(far-d*(far-near));}
      vec3 wp(vec2 u){float d=texture2D(tDepth,u).r;vec4 p=iVP*vec4(vec3(u,d)*2.-1.,1.);return p.xyz/p.w;}
      void main(){
        vec2 w=vec2(vn(vUv*7.+time*.23),vn(vUv*7.-time*.19+9.))-.5; vec2 u=(floor((vUv+w*.010)/mpx)+.5)*mpx;
        float z=lz(u); vec2 e=mpx*max(1.,floor(1./(mpx.y*560.)+.5));
        float a=lz(u+vec2(e.x,0.)),b=lz(u-vec2(e.x,0.)),c=lz(u+vec2(0.,e.y)),d=lz(u-vec2(0.,e.y));
        float lap=abs(1./a+1./b-2./z)+abs(1./c+1./d-2./z); float ed=smoothstep(.0016,.012,lap*sqrt(z)*.8);
        vec3 P=wp(u); float dist=length(P-eye); float r=0.;
        for(int i=0;i<4;i++){float t=time-pul[i].w;if(t<0.||t>3.2)continue;float q=length(P-pul[i].xyz);float R=t*7.5;r+=exp(-abs(q-R)*(q<R?1.1:4.))*exp(-t*1.25)*1.5;}
        float vis=base*exp(-dist*.16)+r*exp(-dist*.05);
        float gr=.55+.65*vn(u/px*.33+time*13.); float speck=step(.9955,h12(floor(u/px*.5)+floor(time*18.)))*.22;
        vec3 hue=mix(vec3(.52,.62,1.),vec3(.95,.62,.98),vn(u*3.+time*.1)); hue=mix(hue,tint,.45);
        vec3 col=hue*ed*vis*gr*1.6; if(z>far*.9)col*=0.;
        // slow phosphene clouds
        float ph=fbm(vUv*3.2+vec2(time*.05,-time*.03)+w); float ph2=fbm(vUv*2.1-vec2(time*.04,time*.02)+4.);
        col+=(vec3(.22,.10,.34)*pow(ph,3.)+vec3(.05,.20,.24)*pow(ph2,3.2))*.30; col+=hue*speck*vis;
        vec3 inn=texture2D(tInner,vUv+w*.006).rgb; col+=inn;
        vec2 cu=vUv-.5; vec3 pr=texture2D(tPrev,.5+cu*(1.-.35*dt)+w*.0022).rgb;
        gl_FragColor=vec4(max(col*amt,pr*exp(-dt*4.2)),1.);}`,
      { tDepth: T(null), tPrev: T(null), tInner: T(null), px: T(new THREE.Vector2()), mpx: T(new THREE.Vector2()), near: T(.05), far: T(400), time: T(0), dt: T(.016), amt: T(1), base: T(.5), iVP: T(new THREE.Matrix4()), eye: T(new THREE.Vector3()), pul: T(this.pulses), tint: T(new THREE.Color(.7, .75, 1)) });
    const C = pass(`varying vec2 vUv;uniform sampler2D tS,tB,tL,tE;uniform float time,lid,close_,bloom,soft,expo,grain,vig,ca,sat,con,asp,fade,under,warm,sleepy,flash,shake,vhs;uniform vec3 lift,gain,fadeC,flashC;uniform vec2 px;${NOISE}
      vec3 agx(vec3 v){const mat3 M=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104);
        v=max(M*v,1e-10);v=clamp((log2(v)+12.47393)/(4.026069+12.47393),0.,1.);vec3 x2=v*v,x4=x2*x2;
        return 15.5*x4*x2-40.14*x4*v+31.96*x4-6.868*x2*v+.4298*x2+.1191*v-.00232;}
      vec3 agxE(vec3 v){const mat3 M=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116);return M*v;}
      vec3 scn(vec2 u){return texture2D(tS,u).rgb;}
      void main(){
        vec2 u=vUv,c=u-.5; float r2=dot(c*vec2(asp,1.),c*vec2(asp,1.))/(.25*(asp*asp+1.));
        u=.5+c*(1.-.035*(1.-r2)); // gentle barrel
        u+=under*vec2(sin(u.y*13.+time*1.7),cos(u.x*11.+time*1.3))*.006;
        u.x+=vhs*(h12(vec2(floor(u.y*240.),floor(time*24.)))-.5)*.006+vhs*.012*smoothstep(.02,.0,abs(u.y-fract(time*.23)));
        vec2 d=(u-.5)*r2*ca; vec3 s=vec3(scn(u-d).r,scn(u).g,scn(u+d).b);
        vec3 b=texture2D(tB,u).rgb; float sf=soft*smoothstep(.18,1.1,r2)+soft*.06;
        s=mix(s,b*.5,clamp(sf,0.,.85)); s+=b*bloom;
        s=mix(s,vec3(.02,.20,.24)*(.4+dot(b,vec3(.5)))+s*vec3(.18,.62,.7),under*.85);
        s*=expo*gain; s+=lift*.02; s=max(s,0.);
        vec3 k=agxE(agx(s)); float l=dot(k,vec3(.2126,.7152,.0722)); k=mix(vec3(l),k,sat); k=(k-.5)*con+.5; k=clamp(k,0.,1.);
        k*=1.-vig*smoothstep(.25,1.25,r2);
        // eyelids
        float lx=(vUv.x-.5)*2.; float op=1.-lid; float crv=(1.-lx*lx*.55);
        float ny=(vUv.y-.5)*2.; float wob=.006*sin(vUv.x*37.)+.004*sin(vUv.x*91.+2.);
        float up=mix(-.06,1.55,op)*crv+wob, dn=-mix(.10,1.35,op)*crv+wob; float bl=.05+.16*lid;
        float m=smoothstep(up+bl,up-bl,ny)*smoothstep(dn-bl,dn+bl,ny); m=op>.985?1.:(op<.01?0.:m);
        k=mix(k,k*vec3(.75,.45,.42),(1.-m)*(1.-close_)*.5);
        vec3 amb=texture2D(tL,.5+c*.35).rgb*expo; float lum=dot(amb,vec3(.33));
        vec3 dark=vec3(.16,.022,.014)*(1.-exp(-lum*.45))*(.75+.35*fbm(vUv*2.6+time*.04))*(1.-.45*r2)+vec3(.006,.005,.011);
        vec3 inr=dark+texture2D(tE,vUv).rgb*(1.-.35*r2);
        inr=1.-exp(-inr*1.45); inr=pow(inr,vec3(.4545));
        k=mix(mix(pow(dark,vec3(.4545))*.55,inr,close_),k,m);
        k*=1.-sleepy*.55*smoothstep(.0,1.,r2+.25*sin(time*1.1));
        float g=h12(gl_FragCoord.xy+fract(time*7.13)*vec2(311.,173.))-.5, g2=h12(floor(gl_FragCoord.xy*.5)+fract(time*3.7)*vec2(91.,57.))-.5;
        k+=(g*.65+g2*.5)*grain*(1.1-dot(k,vec3(.33))*.75);
        k=mix(k,flashC,flash); k=mix(k,fadeC,fade); gl_FragColor=vec4(k,1.);}`,
      { tS: T(null), tB: T(null), tL: T(null), tE: T(null), time: T(0), lid: T(0), close_: T(0), bloom: T(.09), soft: T(.3), expo: T(1), grain: T(.045), vig: T(.42), ca: T(.010), sat: T(1.08), con: T(1.06), asp: T(1), fade: T(1), under: T(0), warm: T(0), sleepy: T(0), flash: T(0), shake: T(0), vhs: T(0), lift: T(new THREE.Vector3()), gain: T(new THREE.Vector3(1, 1, 1)), fadeC: T(new THREE.Color(0, 0, 0)), flashC: T(new THREE.Color(1, 1, 1)), px: T(new THREE.Vector2()) });
    this.D = D; this.U = U; this.E = E; this.C = C; this.u = C.uniforms;
    this.glow = col => new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color(col) }, k: { value: 1 }, t: { value: 0 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN,vV;varying float vy;void main(){vec3 objectNormal=normal;
#include <skinbase_vertex>
#include <skinnormal_vertex>
vec3 transformed=position;
#include <skinning_vertex>
vec4 mv=modelViewMatrix*vec4(transformed,1.);vN=normalize(normalMatrix*objectNormal);vV=-mv.xyz;vy=(modelMatrix*vec4(transformed,1.)).y;gl_Position=projectionMatrix*mv;}`,
      fragmentShader: `uniform vec3 c;uniform float k,t;varying vec3 vN,vV;varying float vy;void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));float d=length(vV);
        float s=.75+.25*sin(vy*70.+t*5.);gl_FragColor=vec4(c*(pow(f,2.2)*.9+.045)*s*k*exp(-d*.045),1.);}` });
  }
  size(w, h) {
    this.W = w; this.H = h; const pr = Math.min(devicePixelRatio || 1, 1.75) * Q.scale; const W = Math.max(2, w * pr | 0), H = Math.max(2, h * pr | 0);
    if (this.rw === W && this.rh === H && this.ms === Q.msaa) return; this.rw = W; this.rh = H; this.ms = Q.msaa;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    for (const t of this.rts || []) t.dispose(); this.rts = [];
    const mk = (a, b, o = {}) => { const t = new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, ...o }); this.rts.push(t); return t; };
    const dt = new THREE.DepthTexture(W, H); dt.type = THREE.UnsignedIntType;
    this.main = mk(W, H, { depthBuffer: true, samples: Q.msaa, depthTexture: dt });
    this.mips = []; let a = W, b = H; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips.push([mk(a, b), mk(a, b)]); }
    const ew = Math.max(2, W * .6 | 0), eh = Math.max(2, H * .6 | 0); this.eA = mk(ew, eh); this.eB = mk(ew, eh); this.inn = mk(ew, eh);
    this.u.asp.value = w / h; this.u.px.value.set(1 / W, 1 / H); this.E.uniforms.px.value.set(1 / ew, 1 / eh); this.E.uniforms.mpx.value.set(1 / W, 1 / H);
  }
  fs(mat, rt) { tri.material = mat; this.r.setRenderTarget(rt); this.r.render(sc2, cam2); }
  pulse(p, back = 0) { this.pulses[this.pi = (this.pi + 1) % 4].set(p.x, p.y, p.z, this.time - back); }
  render(time, dt) {
    const { r, scene, camera, u, D, U, E } = this; this.time = time; const closed = u.close_.value;
    r.setRenderTarget(this.main); r.clear(); r.render(scene, camera); this.calls = r.info.render.calls; this.tris = r.info.render.triangles;
    if (u.lid.value > .02) {
      r.setRenderTarget(this.inn); r.setClearColor(0, 1); r.clear();
      if (closed > .01 && this.inner.length) {
        const sv = [], bg = scene.background; scene.background = null; for (const c of scene.children) { sv.push(c.visible); }
        const on = this.inner.filter(i => i.on); if (on.length) {
          const vis = []; scene.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) { vis.push([o, o.visible, o.material]); o.visible = false; } });
          for (const i of on) { let p = i.o.parent; const up = []; while (p && p !== scene) { up.push(p); p = p.parent; } i._up = up.map(q => [q, q.visible]); up.forEach(q => q.visible = true); i._v = i.o.visible; i.o.visible = true; i.mat.uniforms.t.value = time; i.o.traverse(o => { if (o.isMesh && !o.userData.noInner) { o.visible = true; o.material = i.mat; } }); }
          r.render(scene, camera);
          for (const i of on) { i._up.forEach(([q, v]) => q.visible = v); i.o.visible = i._v; }
          for (const [o, v, m] of vis) { o.visible = v; o.material = m; }
        } scene.background = bg;
      }
      const e = E.uniforms; e.tDepth.value = this.main.depthTexture; e.tPrev.value = this.eA.texture; e.tInner.value = this.inn.texture; e.time.value = time; e.dt.value = Math.min(dt, .1); e.near.value = camera.near; e.far.value = camera.far; e.amt.value = closed; e.eye.value.setFromMatrixPosition(camera.matrixWorld); e.iVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
      this.fs(E, this.eB);[this.eA, this.eB] = [this.eB, this.eA];
    }
    let src = this.main.texture, w = this.rw, h = this.rh; const n = this.mips.length;
    for (let i = 0; i < n; i++) { D.uniforms.t.value = src; D.uniforms.px.value.set(1 / w, 1 / h); D.uniforms.first.value = i ? 0 : 1; this.fs(D, this.mips[i][0]); src = this.mips[i][0].texture; w = this.mips[i][0].width; h = this.mips[i][0].height; }
    for (let i = n - 2; i >= 0; i--) { const m = this.mips[i]; U.uniforms.t.value = src; U.uniforms.b.value = m[0].texture; U.uniforms.px.value.set(1 / this.mips[i + 1][0].width, 1 / this.mips[i + 1][0].height); U.uniforms.k.value = .92; this.fs(U, m[1]); src = m[1].texture; }
    // normalise the summed pyramid
    u.tS.value = this.main.texture; u.tB.value = src; u.tL.value = this.mips[n - 1][0].texture; u.tE.value = this.eA.texture; u.time.value = time % 1000; this.fs(this.C, null);
  }
}
