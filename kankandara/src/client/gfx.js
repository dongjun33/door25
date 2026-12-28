// 그리기 장치: 공용 빛, 재질 셰이더, 그림자, 빛줄기, 후처리.
import * as T from 'three';
const TEX = new URL('../../assets/tex/', import.meta.url).href;
export const Q = [ // 화질 3단계
  { name: '낮음', px: .72, max: 1.0, msaa: 0, near: 9, far: 46, cover: 11, dens: .42, flSh: 0, sunSh: 1024, vol: .25, steps: 7, nm: 14, bloom: 1 },
  { name: '보통', px: 1, max: 1.35, msaa: 2, near: 14, far: 62, cover: 17, dens: .75, flSh: 512, sunSh: 1536, vol: .34, steps: 11, nm: 30, bloom: 1 },
  { name: '높음', px: 1, max: 2, msaa: 4, near: 21, far: 78, cover: 24, dens: 1, flSh: 1024, sunSh: 2048, vol: .5, steps: 18, nm: 60, bloom: 1 }];
const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), C3 = (r, g, b) => new T.Color(r, g, b);
export const U = { // 모든 재질이 함께 쓰는 값
  uTime: { value: 0 }, uSky: { value: C3(.1, .1, .1) }, uGnd: { value: C3(.05, .05, .05) }, uSkyK: { value: C3(.1, .1, .1) }, uGndK: { value: C3(.05, .05, .05) }, uSunD: { value: V3(0, 1, 0) }, uSunC: { value: C3(0, 0, 0) }, uShM: { value: new T.Matrix4() }, uShT: { value: null }, uShOn: { value: 0 },
  uFogC: { value: C3(.02, .03, .05) }, uFogS: { value: C3(.05, .06, .08) }, uFog: { value: new T.Vector4(.02, .06, 0, 0) }, uWet: { value: .5 }, uWind: { value: .6 },
  uFlP: { value: [V3(), V3(), V3()] }, uFlD: { value: [V3(0, 0, -1), V3(0, 0, -1), V3(0, 0, -1)] }, uFlC: { value: [C3(0, 0, 0), C3(0, 0, 0), C3(0, 0, 0)] }, uFlM: { value: new T.Matrix4() }, uFlT: { value: null }, uFlOn: { value: 0 },
  uPtP: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4(), new T.Vector4()] }, uPtC: { value: [C3(0, 0, 0), C3(0, 0, 0), C3(0, 0, 0), C3(0, 0, 0)] },
  uHgt: { value: null }, uHgtR: { value: new T.Vector4(-128, -160, 256, 368) }, uHgtM: { value: new T.Vector2(0, 1) }, uFlash: { value: 0 }, uFar: { value: 80 }, uShk: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4(), new T.Vector4()] }
};
const LIGHT = /* glsl */`
uniform float uTime, uShOn, uFlOn, uWet, uFlash; uniform vec3 uSky, uGnd, uSunD, uSunC, uFogC, uFogS; uniform vec4 uFog;
uniform mat4 uShM, uFlM; uniform highp sampler2DShadow uShT, uFlT;
uniform vec3 uFlP[3], uFlD[3], uFlC[3]; uniform vec4 uPtP[4]; uniform vec3 uPtC[4];
float cone(float c){ // 옛 손전등: 가운데가 밝고 테두리에 고리가 하나
  float a = acos(clamp(c,-1.,1.)); float core = exp(-a*a*34.), ring = exp(-pow((a-.27)/.05,2.))*.16, spill = smoothstep(.52,.12,a)*.20; return core + ring + spill; }
float sunSh(vec3 w){ if(uShOn<.5) return 1.; vec3 p=(uShM*vec4(w,1.)).xyz; if(any(lessThan(p,vec3(0.)))||any(greaterThan(p,vec3(1.)))) return .55; vec2 s=1./vec2(textureSize(uShT,0)); float r=0.;
  r+=texture(uShT,p+vec3(-.6,-.6,0)*vec3(s,0.))+texture(uShT,p+vec3(.6,-.6,0)*vec3(s,0.))+texture(uShT,p+vec3(-.6,.6,0)*vec3(s,0.))+texture(uShT,p+vec3(.6,.6,0)*vec3(s,0.)); r*=.25; vec2 e=min(p.xy,1.-p.xy); return mix(.55,r,smoothstep(0.,.06,min(e.x,e.y))); }
float flSh(vec3 w){ if(uFlOn<.5) return 1.; vec4 q=uFlM*vec4(w,1.); if(q.w<=.05) return 1.; vec3 p=q.xyz/q.w; if(any(lessThan(p.xy,vec2(0.)))||any(greaterThan(p.xy,vec2(1.)))) return 1.; p.z-=.0006; vec2 s=1.2/vec2(textureSize(uFlT,0));
  return .25*(texture(uFlT,p+vec3(-s.x,-s.y,0.))+texture(uFlT,p+vec3(s.x,-s.y,0.))+texture(uFlT,p+vec3(-s.x,s.y,0.))+texture(uFlT,p+vec3(s.x,s.y,0.))); }
`;
const VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec3 vW, vN; varying vec2 vUv; varying vec4 vC;
uniform float uTime, uWind; uniform vec4 uRep;
#if defined(BELL)||defined(SHAKE)
uniform vec4 uShk[4]; float shk(vec3 p){ float a=0.; for(int i=0;i<4;i++){ vec3 d=p-uShk[i].xyz; a+=uShk[i].w*exp(-dot(d,d)*.02); } return min(a,1.2); }
#endif
#ifdef LMAP
attribute vec2 uv1; varying vec2 vL;
#endif
#ifdef BEND
uniform vec4 uBend; // 줄이 흔들릴 때
#endif
void main(){
  vUv = uv*uRep.xy + uRep.zw; vC = vec4(1.,0.,0.,1.);
  #ifdef LMAP
  vL = uv1;
  #endif
  #if defined(USE_COLOR_ALPHA) || defined(USE_COLOR)
  vC.rgb = color.rgb;
  #endif
  vec3 objectNormal = normal; vec3 transformed = position;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <skinning_vertex>
  #if defined(BELL) && defined(USE_INSTANCING)
  { vec3 o=(modelMatrix*instanceMatrix[3]).xyz; float q=dot(o,vec3(3.1,1.7,2.3)), sa=.03*uWind+shk(o)*.8, ax=sa*sin(uTime*(10.+fract(q)*7.)+q*5.), az=sa*cos(uTime*(9.+fract(q*1.7)*6.)+q*3.); mat3 R=mat3(cos(az),sin(az),0.,-sin(az),cos(az),0.,0.,0.,1.)*mat3(1.,0.,0.,0.,cos(ax),sin(ax),0.,-sin(ax),cos(ax)); transformed=R*transformed; objectNormal=R*objectNormal; }
  #endif
  vec4 w = vec4(transformed,1.); vec3 n = objectNormal;
  #ifdef USE_INSTANCING
  w = instanceMatrix*w; mat3 im = mat3(instanceMatrix); n = im*(n/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2])));
  #ifdef USE_INSTANCING_COLOR
  vC.a = instanceColor.r;
  #endif
  #endif
  w = modelMatrix*w; n = mat3(modelMatrix)*n;
  #ifdef WIND
  float s = vC.b*uWind; float ph = dot(w.xz,vec2(.13,.17)); w.x += s*(sin(uTime*.9+ph)*.10+sin(uTime*2.3+ph*3.1+w.y)*.035); w.z += s*(cos(uTime*.75+ph*1.3)*.08+sin(uTime*2.9+ph*4.+w.y*1.3)*.03);
  #endif
  #ifdef SHAKE
  { float k=shk(w.xyz); w.xyz+=k*vec3(sin(uTime*23.+w.x*1.7+w.y*4.),.5*sin(uTime*31.+w.z*2.),cos(uTime*19.+w.z*1.3+w.y*3.))*.035*smoothstep(0.,1.5,w.y-modelMatrix[3].y+1.); }
  #endif
  vW = w.xyz; vN = n; gl_Position = projectionMatrix*viewMatrix*w;
}`;
const FS = /* glsl */`
precision highp float; precision highp sampler2DShadow;
#include <common>
varying vec3 vW, vN; varying vec2 vUv; varying vec4 vC;
${LIGHT}
uniform sampler2D map, nmap; uniform vec3 uCol, uEm; uniform vec3 uLow; uniform vec4 uP; // uP: 거칠기, 이끼, 투과, 반사 세기
uniform float uNm, uFade;
#ifdef LMAP
varying vec2 vL; uniform sampler2D lmap; uniform float uLm;
#endif
#ifdef SPLAT
uniform sampler2D map2, map3, nmap2, nmap3, mask; uniform vec4 uMaskR;
#endif
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vno(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
vec3 bump(vec3 N, vec2 t, float k){ vec3 q0=dFdx(vW),q1=dFdy(vW); vec2 a=dFdx(vUv),b=dFdy(vUv); vec3 q1p=cross(q1,N),q0p=cross(N,q0); vec3 Tt=q1p*a.x+q0p*b.x, B=q1p*a.y+q0p*b.y; float d=max(dot(Tt,Tt),dot(B,B)); if(d<=0.) return N; float s=inversesqrt(d); t*=k; float z=sqrt(max(.05,1.-dot(t,t))); return normalize(Tt*(t.x*s)+B*(t.y*s)+N*z); }
void main(){
  float dist = distance(cameraPosition, vW); vec3 Vd = (cameraPosition-vW)/dist; vec3 N = normalize(vN); float ro = uP.x; vec4 a;
  #ifdef SPLAT
  vec3 mk = texture2D(mask,(vW.xz-uMaskR.xy)/uMaskR.zw).rgb; vec2 u1=vW.xz*.34, u2=vW.xz*.41+vec2(.3,.7); float nz=vno(vW.xz*.9)*.6+vno(vW.xz*3.7)*.4;
  vec4 a1=texture2D(map,u1), a1b=texture2D(map,u1.yx*.37+.21), a2=texture2D(map2,u2), a3=texture2D(map3,vW.xz*.3); a1.rgb=mix(a1.rgb,a1b.rgb,.35);
  float path=smoothstep(.32,.75,mk.r+(nz-.5)*.75), rk=smoothstep(.55,.85,(1.-N.y)*2.4+(nz-.5)*.6+mk.b);
  a=mix(a1,a2,path); a=mix(a,a3,rk); vec3 n1=texture2D(nmap,u1).rgb, n2=texture2D(nmap2,u2).rgb, n3=texture2D(nmap3,vW.xz*.3).rgb; vec3 nn=mix(mix(n1,n2,path),n3,rk); ro=nn.b; vec2 t=(nn.xy*2.-1.)*uNm; N=normalize(N+vec3(t.x,0.,-t.y)*.9);
  float mo=smoothstep(.5,.85,vno(vW.xz*.55+7.)*.6+vno(vW.xz*2.1)*.4)*(1.-path); a.rgb=mix(a.rgb,vec3(.045,.075,.018)*(.6+nz),mo*.55); a.rgb*=.72+.5*nz; float ao=1.-mk.g*.62;
  float pud=smoothstep(.62,.78,vno(vW.xz*.8+3.)*.7+mk.r*.32)*path*uWet; ro=mix(ro,.12,pud); N=normalize(mix(N,vec3(0.,1.,0.),pud*.85)); a.rgb*=1.-.45*pud; a.a=1.;
  #else
  a = texture2D(map,vUv);
  #ifdef ALPHA
  float cut=.42; 
  #ifdef A2C
  a.a = clamp((a.a-cut)/max(fwidth(a.a),1e-3)+.5,0.,1.); if(a.a<.04) discard;
  #else
  if(a.a<cut) discard;
  #endif
  #endif
  a.rgb *= uCol; float ao = vC.r;
  if(!gl_FrontFacing) {
  #ifndef LEAF
    N=-N;
  #endif
  }
  #ifdef NMAP
  { vec3 nn=texture2D(nmap,vUv).rgb; 
  #ifdef NRB
  ro*=nn.b*1.6;
  #endif
  N=bump(N,nn.xy*2.-1.,uNm); }
  #endif
  #ifdef MOSS
  { float k=vC.g*uP.y, m=smoothstep(.25,.8,k*(.55+.9*vno(vW.xz*7.+vW.y*5.))+max(0.,N.y)*k*.35); a.rgb=mix(a.rgb,vec3(.055,.095,.022)*(.55+.9*vno(vW.xz*31.+vW.y*19.)),m*.85); ro=mix(ro,.95,m); }
  #endif
  #ifdef VAR
  a.rgb*=mix(1.,vC.a,.8);
  #endif
  #endif
  float wet=uWet*(.5+.5*max(0.,N.y)); 
  #ifndef DRY
  ro=mix(ro,ro*.52,wet); a.rgb*=1.-.28*wet;
  #endif
  ro=clamp(ro,.09,1.); float sp=2./(ro*ro*ro*ro)-2., spN=(sp+2.)*.125*uP.w; sp=max(sp,1.);
  float fr=.04+.35*pow(1.-max(0.,dot(N,Vd)),5.)*(1.-ro); vec3 alb=a.rgb;
  vec3 am=mix(uGnd,uSky,N.y*.5+.5)*ao; vec3 col=alb*am; col+=am*fr*(1.-ro)*uP.w*1.4;
  #ifdef LMAP
  vec3 lm=texture2D(lmap,vL).rgb; lm=pow(lm,vec3(2.2))*uLm; col=alb*lm; col+=lm*fr*(1.-ro)*1.2;
  #endif
  // 달, 해
  { float nl=dot(N,uSunD); 
  #ifdef LEAF
  float d=mix(max(nl,0.),abs(nl),.5)*.75+.25*uP.z; 
  #else
  float d=max(nl,0.);
  #endif
  if(d>0.&&uSunC.r+uSunC.b>0.){ float s=sunSh(vW+N*.05); vec3 H=normalize(uSunD+Vd); col+=uSunC*s*ao*(alb*d+fr*pow(max(dot(N,H),0.),sp)*spN*max(nl,0.)); 
  #ifdef LEAF
  col+=uSunC*s*alb*vec3(.9,1.15,.35)*uP.z*pow(max(dot(-Vd,uSunD),0.),3.)*1.6;
  #endif
  } }
  // 손전등
  for(int i=0;i<3;i++){ if(uFlC[i].r<=0.) continue; vec3 L=uFlP[i]-vW; float d2=dot(L,L); vec3 l=L*inversesqrt(d2); float c=dot(-l,uFlD[i]); if(c<.82) continue; float nl=dot(N,l); 
  #ifdef LEAF
  float d=mix(max(nl,0.),1.,.42);
  #else
  float d=max(nl,0.);
  #endif
  float k=cone(c)*smoothstep(-.3,3.4,sqrt(d2))/(1.4+d2*.036)/(1.+1.9*dot(alb,vec3(.333))); if(i==0) k*=flSh(vW+N*.02); vec3 H=normalize(l+Vd); col+=uFlC[i]*k*(alb*d+fr*pow(max(dot(N,H),0.),sp)*spN*max(nl,0.)); }
  // 등불
  for(int i=0;i<4;i++){ if(uPtP[i].w<=0.) continue; vec3 L=uPtP[i].xyz-vW; float d2=dot(L,L), r=uPtP[i].w; if(d2>r*r) continue; vec3 l=L*inversesqrt(d2+1e-4); float w=1.-d2/(r*r), nl=dot(N,l)*.8+.2; vec3 H=normalize(l+Vd); col+=uPtC[i]*w*w/(.35+d2)*(alb*max(nl,0.)+fr*pow(max(dot(N,H),0.),sp)*spN*max(nl,0.)); }
  col+=uEm*alb;
  #ifdef LOWDK
  col*=mix(1.,smoothstep(uLow.x,uLow.y,vW.y),uLow.z);
  #endif
  #ifdef GLOW
  col+=uEm;
  #endif
  // 안개
  #ifndef NOFOG
  float hf=exp(-max(0.,vW.y-uFog.z)*uFog.y), f=1.-exp(-pow(dist*uFog.x,1.35)*(.35+.65*hf)); vec3 fc=mix(uFogC,uFogS,pow(max(dot(-Vd,uSunD),0.),5.)); col=mix(col,fc,f);
  #endif
  gl_FragColor=vec4(min(col,vec3(40.)),
  #ifdef A2C
  a.a
  #else
  uFade
  #endif
  );
}`;
const DVS = VS, DFS = /* glsl */`precision highp float; varying vec2 vUv; varying vec3 vW,vN; varying vec4 vC;
#ifdef ALPHA
uniform sampler2D map;
#endif
void main(){
#ifdef ALPHA
if(texture2D(map,vUv).a<.42) discard;
#endif
gl_FragColor=vec4(1.); }`;
// ── 재질 ──
const loader = new T.TextureLoader(), cache = new Map(); export const stat = { n: 0, d: 0, bad: [] };
let aniso = 4; export function tex(name, srgb = true, clampUV = false) {
  const k = name + srgb; if (cache.has(k)) return cache.get(k); stat.n++; const t = loader.load(TEX + name + '.webp', () => { stat.d++; }, undefined, () => { stat.d++; stat.bad.push(name); });
  t.wrapS = t.wrapT = clampUV ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = aniso; t.flipY = false; cache.set(k, t); return t; }
const px = (r, g, b, a = 255) => { const t = new T.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t; };
export const WHITE = px(255, 255, 255), FLATN = px(128, 128, 200), NOSH = (() => { const t = new T.DepthTexture(1, 1); t.compareFunction = T.LessEqualCompare; t.needsUpdate = true; return t; })();
export const G = { q: 1, msaa: 2, mats: [] };
export function surf(o = {}) { // 재질 하나로 전부 만든다. o: map,nmap,rough,moss,trans,spec,alpha,leaf,wind,col,em,lm,...
  const d = {}; if (o.nmap) d.NMAP = 1; if (o.nrb) d.NRB = 1; if (o.alpha) d.ALPHA = 1; if (o.leaf) d.LEAF = 1; if (o.wind) d.WIND = 1; if (o.moss) d.MOSS = 1; if (o.vary) d.VAR = 1; if (o.dry) d.DRY = 1; if (o.lmap) d.LMAP = 1; if (o.glow) d.GLOW = 1; if (o.nofog) d.NOFOG = 1; if (o.splat) d.SPLAT = 1; if (o.bell) d.BELL = 1; if (o.shake) d.SHAKE = 1;
  const un = { ...U, map: { value: o.map || WHITE }, nmap: { value: o.nmap || FLATN }, uCol: { value: new T.Color(...(o.col || [1, 1, 1])) }, uEm: { value: new T.Color(...(o.em || [0, 0, 0])) }, uP: { value: new T.Vector4(o.rough ?? .9, o.moss || 0, o.trans ?? .5, o.spec ?? 1) }, uNm: { value: o.nk ?? 1 }, uFade: { value: 1 }, uRep: { value: new T.Vector4(...(o.rep || [1, 1, 0, 0])) }, ...(o.lmap ? { lmap: { value: o.lmap }, uLm: { value: o.lk ?? 4 } } : {}), ...(o.un || {}) };
  const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: un, defines: d, vertexColors: !!o.vc, side: o.double || o.leaf ? T.DoubleSide : T.FrontSide, transparent: !!o.transparent, depthWrite: o.depthWrite ?? true });
  m.userData.o = o; if (o.alpha) G.mats.push(m); setA2C(m); return m; }
function setA2C(m) { if (!m.userData.o.alpha || m.userData.o.transparent) return; const on = G.msaa > 0; m.alphaToCoverage = on; if (on) m.defines.A2C = 1; else delete m.defines.A2C; m.needsUpdate = true; }
const dcache = new Map(); export function depthMat(m) { const o = m.userData.o || {}, a = o.alpha ? (o.map?.uuid || '') : '', k = a + (o.wind ? 'w' : '') + (o.vc ? 'c' : '') + (o.bell ? 'b' : '') + (o.shake ? 's' : ''); if (dcache.has(k)) return dcache.get(k); const d = {}; if (o.alpha) d.ALPHA = 1; if (o.wind) d.WIND = 1; if (o.bell) d.BELL = 1; if (o.shake) d.SHAKE = 1; const r = new T.ShaderMaterial({ vertexShader: DVS, fragmentShader: DFS, defines: d, vertexColors: !!o.vc, side: T.DoubleSide, uniforms: { map: { value: o.map || WHITE }, uTime: U.uTime, uWind: U.uWind, uShk: U.uShk, uRep: m.uniforms?.uRep || { value: new T.Vector4(1, 1, 0, 0) } } }); dcache.set(k, r); return r; }
// 이름으로 만드는 재질
const FL = { dark: [.012, .012, .013, .8], redtip: [.30, .018, .012, .6], glaze: [.20, .17, .12, .25], bib: [.33, .035, .025, .9], charcoal: [.012, .011, .010, .95], paintg: [.10, .17, .15, .42], tarp: [.105, .100, .070, .92], straw: [.23, .175, .095, .95], paintw: [.42, .42, .38, .5], glass: [.05, .06, .06, .12], headlight: [.8, .74, .6, .2], taillight: [.4, .02, .01, .3], tire: [.012, .012, .012, .85], steel: [.17, .17, .165, .30], lens: [.9, .85, .7, .2], bulb: [.9, .8, .6, .3], lampshade: [.55, .57, .52, .4],
  heri: [.018, .026, .018, .9], laq: [.012, .009, .008, .22], laqr: [.16, .012, .008, .25], shoji: [.80, .74, .60, .9], fusuma: [.52, .47, .36, .9], glassd: [.70, .72, .62, .3], zabu: [.10, .035, .045, .95], speaker: [.06, .045, .03, .9], dial: [.5, .45, .33, .5], tansu: [.055, .021, .009, .38], iron: [.022, .021, .021, .5], gold: [.45, .28, .07, .32], celadon: [.30, .40, .33, .25], futon: [.52, .50, .46, .95], futonb: [.10, .14, .22, .95], glassl: [.5, .5, .4, .15], phone: [.010, .010, .011, .22], noren: [.03, .045, .10, .95], paperbox: [.42, .33, .20, .9], strawc: [.33, .24, .10, .95] };
const SPEC = { bark_s: { moss: 1, rough: .95 }, bark_p: { moss: .8 }, bark_f: { moss: 1 }, rock: { moss: 1.1 }, stone: { moss: 1 }, log: { moss: 1.1 }, stump: { moss: 1 }, root: { moss: 1 }, root2: { moss: 1 }, beam: { moss: .35 }, wood: { moss: .3 }, cedar: { moss: .5 }, brass: { spec: 2.4, rough: .55 }, rust: { spec: 1.4 }, paper: { trans: .8, leafy: 1 }, rope: {}, dirt: {}, cloth: {} };
const mcache = new Map();
export function named(n, x = {}) { const k = n + JSON.stringify(x); if (mcache.has(k)) return mcache.get(k); let m;
  if (['leaf', 'fern', 'grass'].includes(n)) m = surf({ map: tex(n), nmap: tex(n + '_n', false), nrb: 1, alpha: 1, leaf: 1, wind: 1, vc: 1, vary: 1, rough: .75, trans: .75, spec: .8, nk: .7, ...x });
  else if (n === 'print') m = surf({ map: tex(n), alpha: 1, vc: 1, rough: .9, double: 1, ...x });
  else if (FL[n]) { const f = FL[n]; m = surf({ col: f.slice(0, 3), rough: f[3], vc: 1, spec: f[3] < .4 ? 2 : 1, ...x }); }
  else { const s = SPEC[n] || {}; m = surf({ map: tex(n), nmap: tex(n + '_n', false), nrb: 1, vc: 1, rough: s.rough ?? .9, moss: s.moss || 0, spec: s.spec ?? 1, ...x }); }
  mcache.set(k, m); return m; }
// ── 장면 장치 ──
const quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; const qs = new T.Scene(); qs.add(quad); const qc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const QV = `varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }`;
const pass = (f, un) => new T.ShaderMaterial({ vertexShader: QV, fragmentShader: 'precision highp float; precision highp sampler2DShadow; varying vec2 v;\n' + f, uniforms: un, depthTest: false, depthWrite: false });
export class View {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); r.outputColorSpace = T.LinearSRGBColorSpace; r.toneMapping = T.NoToneMapping; r.autoClear = true; r.info.autoReset = false; aniso = Math.min(8, r.capabilities.getMaxAnisotropy()); this.cam = new T.PerspectiveCamera(68, 1, .06, 160); this.scene = new T.Scene(); this.casters = []; this.sunC = new T.Vector3(1e9, 0, 0); this.sunR = 26; this.sunCam = new T.OrthographicCamera(-26, 26, 26, -26, 1, 110); this.flCam = new T.PerspectiveCamera(56, 1, .16, 30); this.scale = 1; this.auto = 1;
    this.P = { exp: 1, tint: C3(1, 1, 1), lift: C3(0, 0, 0), sat: 1, con: 1, grain: .06, vig: .5, ca: .0012, cold: 0, blur: 0, eyes: 0, fade: 1, flash: 0, bright: 1, bloom: .5, warm: 0, dim: 0, red: 0 };
    this.buildPost(); this.setQ(1); }
  setQ(i) { this.qi = i; const q = this.q = Q[i]; G.q = i; if (G.msaa !== q.msaa) { G.msaa = q.msaa; G.mats.forEach(setA2C); } U.uFar.value = q.far;
    this.sunRT?.dispose(); this.flRT?.dispose(); const mk = n => { const t = new T.WebGLRenderTarget(n, n, { depthBuffer: true, format: T.RedFormat }); const d = t.depthTexture = new T.DepthTexture(n, n, T.UnsignedIntType); d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; return t; };
    this.sunRT = mk(q.sunSh); this.flRT = q.flSh ? mk(q.flSh) : null; for (const t of [this.sunRT, this.flRT]) if (t) { this.r.setRenderTarget(t); this.r.clear(); } this.r.setRenderTarget(null); U.uShT.value = this.sunRT.depthTexture; U.uFlT.value = this.flRT ? this.flRT.depthTexture : NOSH; this.sunC.set(1e9, 0, 0); this.resize(); }
  resize(w = innerWidth, h = innerHeight) { const q = this.q, dpr = Math.min(q.max, (window.devicePixelRatio || 1)) * q.px; this.r.setPixelRatio(1); const W = Math.max(2, Math.round(w * dpr * this.auto)), H = Math.max(2, Math.round(h * dpr * this.auto)); this.r.setSize(W, H, false); this.w = W; this.h = H; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.rt?.dispose(); this.rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, samples: q.msaa, depthBuffer: true }); this.rt.depthTexture = new T.DepthTexture(W, H, T.UnsignedIntType); const v = q.vol, L = { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; this.vol?.dispose(); this.vol = new T.WebGLRenderTarget(Math.ceil(W * v), Math.ceil(H * v), L); this.vol2?.dispose(); this.vol2 = this.vol.clone(); this.bl?.forEach(b => b.dispose()); this.bl = [2, 4, 8, 16, 32].map(k => new T.WebGLRenderTarget(Math.max(2, W / k / 1.3 | 0), Math.max(2, H / k / 1.3 | 0), L)); }
  buildPost() {
    const un = { tD: { value: null }, uInv: { value: new T.Matrix4() }, uCam: { value: V3() }, uN: { value: 12 }, uVol: { value: new T.Vector4(.05, .0, 0, 0) }, uMist: { value: C3(.1, .1, .1) }, uJ: { value: 0 }, uInd: { value: 0 } };
    this.volM = pass(LIGHT + `uniform sampler2D tD, uHgt; uniform mat4 uInv; uniform vec3 uCam, uMist; uniform float uN, uJ, uInd; uniform vec4 uVol, uHgtR; uniform vec2 uHgtM;
    float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); } float n3(vec3 p){ vec3 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
    void main(){ float d=texture2D(tD,v).r; vec4 p=uInv*vec4(v*2.-1.,d*2.-1.,1.); p/=p.w; vec3 rd=p.xyz-uCam; float L=min(length(rd),mix(38.,7.,uInd)); rd=normalize(rd); float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))+uJ*.618); vec3 S=vec3(0.); float Tr=1.; int n=int(uN); float pv=0.;
      for(int i=0;i<n;i++){ float t=pow((float(i)+j)/uN,1.7)*L, dt=max(t-pv,.0); pv=t; vec3 w=uCam+rd*t; float g=0.; if(uInd<.5) g=texture2D(uHgt,(w.xz-uHgtR.xy)/uHgtR.zw).r*uHgtM.y+uHgtM.x; float hy=max(0.,w.y-g); float ns=n3(w*vec3(.35,.7,.35)+vec3(uTime*.09,-uTime*.02,uTime*.05))*.65+n3(w*vec3(1.1,1.6,1.1)-vec3(uTime*.12,0.,0.))*.35; float mist=uVol.y*exp(-hy*uVol.z)*smoothstep(.28,.85,ns)*1.6, den=uVol.x*(.55+.9*ns)+mist;
        vec3 l=uMist*(.55+.45*exp(-hy*.3)); if(uSunC.r+uSunC.b>0.) l+=uSunC*sunSh(w)*uVol.w*(.35+.65*pow(max(dot(rd,uSunD),0.),4.));
        for(int k=0;k<3;k++){ if(uFlC[k].r<=0.) continue; vec3 q=uFlP[k]-w; float d2=dot(q,q); vec3 lq=q*inversesqrt(d2); float c=dot(-lq,uFlD[k]); if(c<.84) continue; float s=k==0?flSh(w):1.; l+=uFlC[k]*cone(c)*s/(1.6+d2*.12)*(.35+.8*pow(max(dot(rd,-lq),0.),8.))*.040*smoothstep(.5,16.,d2); }
        for(int k=0;k<4;k++){ if(uPtP[k].w<=0.) continue; vec3 q=uPtP[k].xyz-w; float d2=dot(q,q); l+=uPtC[k]*.10/(.5+d2)*max(0.,1.-d2/(uPtP[k].w*uPtP[k].w)); }
        float a=1.-exp(-den*dt); S+=Tr*a*l; Tr*=1.-a; }
      gl_FragColor=vec4(S,Tr); }`, { ...U, ...un });
    this.blurM = pass(`uniform sampler2D t; uniform vec2 s; void main(){ vec4 c=texture2D(t,v)*.28; c+=(texture2D(t,v+s*vec2(1.2,.4))+texture2D(t,v+s*vec2(-1.2,-.4))+texture2D(t,v+s*vec2(-.4,1.2))+texture2D(t,v+s*vec2(.4,-1.2)))*.18; gl_FragColor=c; }`, { t: { value: null }, s: { value: new T.Vector2() } });
    this.dnM = pass(`uniform sampler2D t; uniform vec2 s; uniform float k; void main(){ vec3 c=texture2D(t,v).rgb*4.+texture2D(t,v+s).rgb+texture2D(t,v-s).rgb+texture2D(t,v+s*vec2(1,-1)).rgb+texture2D(t,v-s*vec2(1,-1)).rgb; c/=8.; if(k>0.){ c=min(c,vec3(12.)); float l=max(c.r,max(c.g,c.b)); c*=max(0.,l-k)/max(l,1e-4); } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, s: { value: new T.Vector2() }, k: { value: 0 } });
    this.upM = pass(`uniform sampler2D t; uniform vec2 s; void main(){ vec3 c=(texture2D(t,v+s).rgb+texture2D(t,v-s).rgb+texture2D(t,v+s*vec2(1,-1)).rgb+texture2D(t,v-s*vec2(1,-1)).rgb)*.25; gl_FragColor=vec4(c,1.); }`, { t: { value: null }, s: { value: new T.Vector2() } }); this.upM.blending = T.AdditiveBlending; this.upM.transparent = true;
    this.finM = pass(`uniform sampler2D t, tV, tB, tB2; uniform vec3 tint, lift; uniform float exp1, sat, con, grain, vig, ca, cold, blurA, eyes, fade, flashA, bright, bloom, time, asp, dim, red; 
    float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
    vec3 sc(vec2 u){ vec4 q=texture2D(tV,u); vec3 c=texture2D(t,u).rgb; if(blurA>0.){ c=mix(c,texture2D(tB2,u).rgb,clamp(blurA*1.6,0.,1.-eyes*.30)); } return c*q.a+q.rgb; }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
    void main(){ vec2 u=v, c=u-.5; float r2=dot(c*vec2(asp,1.),c*vec2(asp,1.)); 
      if(eyes>0.){ u=.5+c*(1.-eyes*.22*(.5-r2))+eyes*.004*vec2(sin(time*1.7+c.y*9.),cos(time*1.3+c.x*7.)); }
      if(cold>0.) u+=cold*.0035*vec2(sin(time*3.+u.y*22.),0.);
      vec2 o=c*(ca+cold*.006+eyes*.004)*(1.+r2*3.); vec3 x=vec3(sc(u+o).r,sc(u).g,sc(u-o).b); x+=texture2D(tB,u).rgb*bloom; x*=exp1; 
      x=aces(x*bright); x=pow(x,vec3(1./2.2)); float l=dot(x,vec3(.3,.59,.11)); x=mix(vec3(l),x,sat*(1.-cold*.75)*(1.-eyes*.7)); x=(x-.5)*con+.5; x=x*tint+lift*(1.-x); x=mix(x,x*vec3(.62,.82,1.12)+vec3(.0,.012,.035),cold); if(eyes>0.){ float e1=smoothstep(.05,.56,l); e1=e1*(.45+.55*e1); x=mix(x,mix(vec3(.030,.006,.006),vec3(1.12,.60,.46),e1),eyes*.92); }
      
      float vg=smoothstep(1.15,.25,length(c*vec2(1.15,1.))*(1.+vig*.55)+cold*.18); x*=mix(1.,vg,clamp(vig,0.,1.)); if(eyes>0.){ float e=length(c*vec2(asp*.62,1.15)); x*=mix(1.,smoothstep(.62,.18,e+.015*sin(time*2.+atan(c.y,c.x)*5.)),eyes); }
      if(red>0.) x=mix(x,vec3(l*.6,.0,.0),red*smoothstep(.1,.75,length(c)*1.3)); 
      float fr=floor(time*18.), g=h(gl_FragCoord.xy+fr*vec2(17.3,9.1))-.5, g2=h(floor(gl_FragCoord.xy/2.)+fr*7.7)-.5; x+=(g*.65+g2*.5)*grain*(1.1-.7*l); x*=1.+.012*sin(fr*1.7)*grain*10.; float sl=h(vec2(floor(v.x*420.),floor(time*3.))); if(sl>.9985) x+=.05*grain*10.*(.5-abs(fract(v.y*3.+time)-.5));
      x=mix(x,vec3(1.,.98,.95),flashA); gl_FragColor=vec4(clamp(x,0.,1.)*fade*(1.-dim),1.); }`,
      { t: { value: null }, tV: { value: null }, tB: { value: null }, tB2: { value: null }, tint: { value: this.P?.tint }, lift: { value: this.P?.lift }, exp1: { value: 1 }, sat: { value: 1 }, con: { value: 1 }, grain: { value: .05 }, vig: { value: .5 }, ca: { value: .001 }, cold: { value: 0 }, blurA: { value: 0 }, eyes: { value: 0 }, fade: { value: 1 }, flashA: { value: 0 }, bright: { value: 1 }, bloom: { value: .5 }, time: { value: 0 }, asp: { value: 1 }, dim: { value: 0 }, red: { value: 0 } }); }
  fs(m, rt) { quad.material = m; this.r.setRenderTarget(rt); this.r.render(qs, qc); }
  // 그림자 그리기: 등록된 물체만 깊이 재질로 바꿔 그린다
  shadow(cam, rt, list) { const sw = [], hid = []; for (const o of this.scene.children) if (o.visible && !list.includes(o)) { o.visible = false; hid.push(o); } for (const g of list) g.traverse(o => { if (o.isMesh) { if (o.userData.noCast) { if (o.visible) { o.visible = false; hid.push(o); } return; } if (o.userData.sw) return; o.userData.sw = 1; sw.push(o, o.material); o.material = depthMat(o.material); } }); const r = this.r; r.setRenderTarget(rt); r.clear(); r.render(this.scene, cam); for (let i = 0; i < sw.length; i += 2) { sw[i].material = sw[i + 1]; sw[i].userData.sw = 0; } hid.forEach(o => o.visible = true); r.setRenderTarget(null); }
  sun(center, list, before, force) { // 달빛·햇빛 그림자는 많이 움직였을 때만 다시 그린다
    if (U.uSunC.value.r + U.uSunC.value.b <= 0 || !list.length) { U.uShOn.value = 0; return; } U.uShOn.value = 1; if (!force && this.sunC.distanceTo(center) < 5) return; this.sunC.copy(center); before?.(center); const c = this.sunCam, d = U.uSunD.value; c.position.copy(center).addScaledVector(d, 55); c.up.set(0, 0, 1); c.lookAt(center); c.updateMatrixWorld(); c.updateProjectionMatrix(); const o = U.uShT.value; U.uShT.value = NOSH; this.shadow(c, this.sunRT, list); U.uShT.value = o; bias(U.uShM.value, c, .0009); }
  flash(list) { if (!this.flRT || U.uFlC.value[0].r <= 0 || !list.length) { U.uFlOn.value = 0; return; } const c = this.flCam, p = U.uFlP.value[0], d = U.uFlD.value[0]; c.position.copy(p); c.up.set(0, 1, 0); c.lookAt(p.x + d.x, p.y + d.y, p.z + d.z); c.updateMatrixWorld(); U.uFlT.value = NOSH; this.shadow(c, this.flRT, list); U.uFlT.value = this.flRT.depthTexture; bias(U.uFlM.value, c, .0004); U.uFlOn.value = 1; }
  render(t) {
    const r = this.r, P = this.P, c = this.cam; r.info.reset(); U.uTime.value = t; r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, c); this.tris = r.info.render.triangles; this.calls = r.info.render.calls;
    const V = this.volM.uniforms; c.updateMatrixWorld(); V.uInv.value.copy(c.matrixWorld).multiply(c.projectionMatrixInverse); V.uCam.value.copy(c.position); c.getWorldPosition(V.uCam.value); V.tD.value = this.rt.depthTexture; V.uN.value = this.q.steps; V.uJ.value = Math.floor(t * 60) % 32; this.fs(this.volM, this.vol); const B = this.blurM.uniforms; B.t.value = this.vol.texture; B.s.value.set(1.4 / this.vol.width, 1.4 / this.vol.height); this.fs(this.blurM, this.vol2);
    const D = this.dnM.uniforms; let src = this.rt; this.bl.forEach((b, i) => { D.t.value = src.texture; D.s.value.set(.75 / src.width, .75 / src.height); D.k.value = 0; if (i === 1) D.k.value = P.blur > 0 || P.eyes > 0 ? 0 : .55; this.fs(this.dnM, b); src = b; }); r.autoClear = false; for (let i = this.bl.length - 1; i > 1; i--) { this.upM.uniforms.t.value = this.bl[i].texture; this.upM.uniforms.s.value.set(1 / this.bl[i].width, 1 / this.bl[i].height); this.fs(this.upM, this.bl[i - 1]); } r.autoClear = true;
    const F = this.finM.uniforms; F.t.value = this.rt.texture; F.tV.value = this.vol2.texture; F.tB.value = this.bl[1].texture; F.tB2.value = this.bl[P.eyes > 0 ? 1 : 0].texture; F.tint.value = P.tint; F.lift.value = P.lift; F.exp1.value = P.exp; for (const k of ['sat', 'con', 'grain', 'vig', 'ca', 'cold', 'eyes', 'fade', 'bright', 'bloom', 'dim', 'red']) F[k].value = P[k]; if (P.eyes > 0) F.bloom.value = .0; F.blurA.value = Math.max(P.blur, P.eyes); F.flashA.value = P.flash; F.time.value = t; F.asp.value = c.aspect; this.fs(this.finM, null); }
}
function bias(m, c, b) { m.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5 - b, 0, 0, 0, 1); m.multiply(c.projectionMatrix).multiply(c.matrixWorldInverse); }
