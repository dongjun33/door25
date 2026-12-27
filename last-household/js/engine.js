// 렌더 엔진: 라이트맵(Cycles GI) + 평면 반사 + 손전등 + 후처리
import * as T from '../lib/three.module.min.js';
export { T };
export const LN = 14;
const V3 = T.Vector3;

/* ---------- 전역 유니폼 (모든 재질이 같은 객체를 공유) ---------- */
export const G = {
  uTime: { value: 0 }, uCam: { value: new V3() }, uMode: { value: 0 },            // uMode 0 일반 / 1 깊이 / 2 반사
  uFPos: { value: new V3() }, uFDir: { value: new V3(0, 0, -1) }, uFOn: { value: 0 }, uFMat: { value: new T.Matrix4() }, uFSh: { value: null }, uFShOn: { value: 0 },
  uRefl: { value: null }, uReflOn: { value: 0 }, uReflMat: { value: new T.Matrix4() }, uReflP: { value: new T.Vector4(0, 1, 0, 0) }, uReflL: { value: 6 },
  uMacro: { value: null }, uClip: { value: new T.Vector4(0, 0, 0, 1) },
  uPt: { value: [new T.Vector4(0, -99, 0, 0), new T.Vector4(0, -99, 0, 0)] }, uPtC: { value: [new V3(), new V3()] },
};
/* ---------- 존 유니폼 ---------- */
export function zoneU() {
  return {
    uL: { value: Array.from({ length: LN }, () => new T.Vector4()) }, uLN: { value: 0 }, uAll: { value: 1 },
    uLmA: { value: null }, uLmB: { value: null }, uKA: { value: 1 }, uKB: { value: 0 }, uTA: { value: new V3(1, 1, 1) }, uTB: { value: new V3(1, 1, 1) },
    uEnv: { value: null }, uEnvK: { value: 1 }, uEnvA: { value: new V3(-1e4, -1e4, -1e4) }, uEnvB: { value: new V3(1e4, 1e4, 1e4) }, uEnvP: { value: new V3() },
    uFogC: { value: new T.Color(0x05070a) }, uFogD: { value: 0.02 }, uWet: { value: 0 },
    uPool: { value: [new T.Vector4(), new T.Vector4(), new T.Vector4()] }, uPoolY: { value: new V3(-99, -99, -99) },
    uDynI: { value: 1 }, uDynA: { value: new V3(.02, .025, .035) },
  };
}
const COMMON = /* glsl */`
precision highp float; precision highp int; precision highp sampler2DShadow;
uniform float uTime; uniform vec3 uCam; uniform int uMode; uniform vec4 uClip;
uniform vec4 uL[${LN}]; uniform int uLN; uniform float uAll;
uniform vec3 uFPos,uFDir; uniform float uFOn,uFShOn; uniform mat4 uFMat; uniform sampler2DShadow uFSh;
uniform vec4 uPt[2]; uniform vec3 uPtC[2];
uniform vec3 uFogC; uniform float uFogD;
float lampPow(vec3 w){ if(uLN==0) return uAll; float a=0.,b=0.; for(int i=0;i<${LN};i++){ if(i>=uLN)break; vec3 d=w-uL[i].xyz; float q=dot(d,d); float k=1./(q*q*.25+q+.2); a+=k*uL[i].w; b+=k; } return a/max(b,1e-5)*uAll; }
float nearPow(vec3 w){ if(uLN==0) return uAll; float m=1e9,p=0.; for(int i=0;i<${LN};i++){ if(i>=uLN)break; vec3 d=w-uL[i].xyz; float q=dot(d,d); if(q<m){m=q;p=uL[i].w;} } return p*uAll; }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float ggx(float nh,float r){ float a=r*r; a*=a; float d=nh*nh*(a-1.)+1.; return a/(3.1416*d*d+1e-4); }
vec3 flash(vec3 w,vec3 N,vec3 V,vec3 alb,float rough,float f0){   // 휴대폰 손전등
  if(uFOn<.01) return vec3(0.);
  vec3 L=uFPos-w; float d2=dot(L,L),d=sqrt(d2); L/=d; float c=dot(-L,uFDir); float cone=smoothstep(.62,.93,c); if(cone<=0.) return vec3(0.);
  float ring=1.+.18*sin(acos(clamp(c,0.,1.))*34.)*smoothstep(.75,.95,c); float nl=max(dot(N,L),0.); float sh=1.;
  if(uFShOn>.5){ vec4 q=uFMat*vec4(w+N*.012,1.); vec3 s=q.xyz/q.w*.5+.5; s.z-=.0006; if(q.w>0.&&all(greaterThan(s.xy,vec2(0.)))&&all(lessThan(s.xy,vec2(1.)))){ sh=0.; for(int i=0;i<4;i++){ vec2 o=vec2(float(i&1)-.5,float(i>>1)-.5)*.0022; sh+=texture(uFSh,vec3(s.xy+o,s.z)); } sh*=.25; } }
  vec3 H=normalize(L+V); float sp=ggx(max(dot(N,H),0.),max(rough,.12))*(f0+(1.-f0)*pow(1.-max(dot(H,V),0.),5.))*.25;
  return (alb*nl+sp*nl)*vec3(1.,.965,.9)*uFOn*cone*ring*sh*(2.7/(d2+.35));
}
vec3 points(vec3 w,vec3 N){ vec3 s=vec3(0.); for(int i=0;i<2;i++){ if(uPt[i].w<=0.) continue; vec3 L=uPt[i].xyz-w; float d2=dot(L,L); s+=uPtC[i]*max(dot(N,L)/sqrt(d2)*.85+.15,0.)*uPt[i].w/(d2+.25); } return s; }
vec3 fogged(vec3 c,vec3 w){ float d=length(w-uCam); float f=1.-exp(-d*uFogD); return mix(c,uFogC,f); }
`;
const VS = /* glsl */`
attribute vec2 aLm; attribute vec3 aCol; varying vec2 vUv,vLm; varying vec3 vCol,vW,vN;
void main(){ vUv=uv; vLm=aLm; vCol=aCol; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); gl_Position=projectionMatrix*viewMatrix*w; }`;
const FS = /* glsl */`
${COMMON}
varying vec2 vUv,vLm; varying vec3 vCol,vW,vN;
uniform sampler2D uMap,uNrm,uMacro,uLmA,uLmB,uRefl; uniform samplerCube uEnv;
uniform float uKA,uKB,uEnvK,uWet; uniform vec3 uTA,uTB,uEnvA,uEnvB,uEnvP;
uniform vec3 uTint,uEmi; uniform float uF0,uRMul,uAlpha,uGrime,uLodK,uNK,uEmiPow,uFlat;
uniform float uReflOn,uReflL; uniform mat4 uReflMat; uniform vec4 uReflP;
uniform vec4 uPool[3]; uniform vec3 uPoolY; uniform float uDynI; uniform vec3 uDynA;
#ifdef WIN
uniform vec4 uWinC; uniform float uWinS,uWinO;
#endif
vec3 dec(sampler2D t,vec2 u){ vec3 c=texture2D(t,u).rgb; return c*c*c; }
vec3 pnorm(vec3 N,vec3 m){ vec3 dp1=dFdx(vW),dp2=dFdy(vW); vec2 du1=dFdx(vUv),du2=dFdy(vUv); vec3 a=cross(dp2,N),b=cross(N,dp1); vec3 tt=a*du1.x+b*du2.x, bb=a*du1.y+b*du2.y; float k=inversesqrt(max(max(dot(tt,tt),dot(bb,bb)),1e-12)); return normalize(tt*k*m.x+bb*k*m.y+N*m.z); }
vec3 env(vec3 R,float lod){ R+=vec3(1.3e-5); vec3 a=(uEnvB-vW)/R,b=(uEnvA-vW)/R; vec3 m=max(a,b); float t=min(min(m.x,m.y),m.z); if(uEnvB.x<9e3) R=vW+R*t-uEnvP; return textureLod(uEnv,R,lod).rgb; }
void main(){
  if(dot(uClip,vec4(vW,1.))<0.) discard;
  vec4 tx=texture2D(uMap,vUv);
#ifdef CUT
  if(tx.a<.5) discard;
#endif
  if(uMode==1){ gl_FragColor=vec4(1.); return; }
  if(uFlat>0.) tx.rgb=mix(tx.rgb,textureLod(uMap,vUv,8.).rgb,uFlat);
  vec3 N=normalize(vN); vec3 V=normalize(uCam-vW);
#ifdef TWO
  if(!gl_FrontFacing) N=-N;
#endif
  vec3 nt=texture2D(uNrm,vUv).xyz; vec3 m=vec3((nt.xy*2.-1.)*uNK,0.); m.z=sqrt(max(1.-dot(m.xy,m.xy),.05)); float rough=clamp(nt.z*uRMul,.04,1.);
  vec3 Nm=pnorm(N,m);
  vec3 alb=tx.rgb*vCol*uTint; float pw=lampPow(vW);
  // 얼룩/때: 월드 좌표 매크로
  vec3 an=abs(N); vec2 mu=an.y>.7?vW.xz:(an.x>an.z?vW.zy:vW.xy); vec3 mc=texture2D(uMacro,mu*.13).rgb; float gr=(an.y>.7?mc.r:mix(mc.r,mc.g,.6));
  float low=an.y>.7?0.:smoothstep(.55,.0,vW.y)*.6; alb*=1.-uGrime*(gr*.42+low*(.35+.65*mc.g)*.55); alb=mix(alb,alb*vec3(.72,.62,.46),uGrime*mc.b*.5); rough=clamp(rough+uGrime*(gr-.45)*.16,.04,1.);
#ifdef DYN
  vec3 irr=uDynA*(1.+.4*N.y); for(int i=0;i<${LN};i++){ if(i>=uLN)break; vec3 L=uL[i].xyz-vW; float d2=dot(L,L); irr+=uL[i].w*uDynI*max(dot(Nm,L)/sqrt(d2)*.75+.25,0.)/(d2+.9); }
#else
  vec3 la=dec(uLmA,vLm)*uKA*uTA*pw, lb=dec(uLmB,vLm)*uKB*uTB; vec3 up=an.y>.7?vec3(.35,1.,.2):vec3(0.,1.,0.); vec3 Ld=normalize(up+N*.9);
  float rel=clamp(1.+(dot(Nm,Ld)-dot(N,Ld))*2.2,.25,2.); vec3 irr=(la+lb)*rel;
#endif
  irr+=points(vW,Nm);
  // 물속: 흡수 + 코스틱
  for(int i=0;i<3;i++){ vec4 p=uPool[i]; float dy=uPoolY[i]-vW.y; if(dy>0.&&vW.x>p.x-.02&&vW.x<p.z+.02&&vW.z>p.y-.02&&vW.z<p.w+.02){ vec2 q=(vW.xz+vW.y*.3)*2.6; float c=0.; vec2 z=q; for(int k=0;k<3;k++){ z+=vec2(sin(z.y*1.3+uTime*.9),cos(z.x*1.2-uTime*.7))*.7; c+=1./(length(sin(z)+.02)*5.+.25); } alb*=exp(-dy*vec3(1.1,.28,.22)); irr*=.75+.32*pow(c*.6,2.); } }
  if(uWet>0.&&an.y>.7){ float w=uWet*smoothstep(.38,.62,texture2D(uMacro,vW.xz*.09+.37).r+.12); rough=mix(rough,.05,w*.8); alb*=1.-.28*w; Nm=normalize(mix(Nm,N,w*.7)); }
  vec3 col=alb*irr; float nv=max(dot(N,V),0.); float F=uF0+(1.-uF0)*pow(1.-nv,5.)*(1.-rough*.75);
  if(uMode==0||uF0>.3){
    vec3 rc=vec3(0.); float hd=dot(uReflP,vec4(vW,1.));
    if(uReflOn>.5&&uMode==0&&abs(hd)<.045&&dot(N,uReflP.xyz)>.9){ vec4 q=uReflMat*vec4(vW,1.); vec2 u=q.xy/q.w*.5+.5; u+=(Nm-N).xz*.05; float l=rough*uReflL; vec2 e=exp2(l)/vec2(textureSize(uRefl,0))*.75; rc=(textureLod(uRefl,u,l).rgb*2.+textureLod(uRefl,u+e,l).rgb+textureLod(uRefl,u-e,l).rgb+textureLod(uRefl,u+vec2(e.x,-e.y),l).rgb+textureLod(uRefl,u-vec2(e.x,-e.y),l).rgb)/6.; }
    else rc=env(reflect(-V,Nm),rough*uLodK)*uEnvK*(.04+.96*pw);
#ifdef METAL
    col=mix(col*.35,rc*alb*1.9,.72); F=.0;
#endif
    col+=rc*F;
  }
  col+=flash(vW,Nm,V,alb,rough,uF0);
#ifdef EMI
  col+=(uEmiPow>.5?nearPow(vW):1.)*uEmi*tx.rgb*vCol;
#endif
#ifdef WIN
  { float s=0.; vec2 p=vec2(vUv.x-uWinO-uWinC.w,vW.y); s=smoothstep(.05,-.05,abs(p.x)-.40*pow(clamp((1.73-p.y)*.95,0.,1.),.5))*smoothstep(1.76,1.69,p.y); col+=uWinC.rgb*(1.-.85*s*uWinS)*(.8+.4*tx.r)*(.75+.25*sin(vUv.y*90.)*.2); }
#endif
  float al=uAlpha;
#ifdef BLEND
  al*=tx.a;
#endif
#ifdef GLASS
  { vec3 rc=env(reflect(-V,N),1.)*uEnvK*(.1+.9*pw); float fr=.05+.95*pow(1.-nv,5.); col=rc*fr+alb*irr*.05+flash(vW,N,V,vec3(.02),.2,.04); al=clamp(fr+.08,0.,.9); }
#endif
  gl_FragColor=vec4(fogged(col,vW),al);
}`;
const MIRROR_FS = /* glsl */`
${COMMON}
varying vec2 vUv,vLm; varying vec3 vCol,vW,vN; uniform sampler2D uRefl,uMacro,uMap; uniform mat4 uReflMat; uniform float uReflOn; uniform samplerCube uEnv; uniform float uDirt;
void main(){ if(uMode==1){gl_FragColor=vec4(1.);return;} vec3 N=normalize(vN),V=normalize(uCam-vW); float g=texture2D(uMacro,vW.xy*.5).g*.6+texture2D(uMacro,vW.xy*1.7).r*.4; vec3 c;
 if(uReflOn>1.5&&uMode==0){ vec4 q=uReflMat*vec4(vW,1.); vec2 u=q.xy/q.w*.5+.5; c=mix(textureLod(uRefl,u,.1+g*.9).rgb,textureLod(uRefl,u,3.2).rgb,.14+.26*g); } else c=textureLod(uEnv,reflect(-V,N),1.).rgb*uAll;
 c=c*vec3(.86,.9,.87)*(1.-.35*g*g)+vec3(.012,.013,.012)*g*uAll; c+=flash(vW,N,V,vec3(.03)*g,.35,.04); gl_FragColor=vec4(c,1.); }`;
const WATER_FS = /* glsl */`
${COMMON}
varying vec2 vUv,vLm; varying vec3 vCol,vW,vN; uniform sampler2D uRefl,uMacro; uniform mat4 uReflMat; uniform float uReflOn,uTurb,uEnvK; uniform samplerCube uEnv; uniform vec3 uWc;
vec2 grad(vec2 p){ vec2 g=vec2(0.); float a=1.; for(int i=0;i<5;i++){ float an=float(i)*2.4+.4; vec2 d=vec2(cos(an),sin(an)); float f=2.6+float(i)*2.3; g+=d*cos(dot(p,d)*f+uTime*(1.+.45*float(i))+sin(p.y*1.7+float(i)))*a; a*=.72; } return g; }
void main(){ if(uMode==1) discard; vec3 V=normalize(uCam-vW); vec2 g=grad(vW.xz)*(.012+.05*uTurb); vec3 N=normalize(vec3(-g.x,1.,-g.y)); float nv=max(dot(N,V),0.); float F=.03+.97*pow(1.-nv,5.); vec3 c; float pw=lampPow(vW);
 if(uReflOn>.5&&uReflOn<1.5&&uMode==0){ vec4 q=uReflMat*vec4(vW.x,0.,vW.z,1.); vec2 u=q.xy/q.w*.5+.5+N.xz*.35; c=textureLod(uRefl,u,1.2).rgb; } else c=textureLod(uEnv,reflect(-V,N),1.).rgb*uEnvK*pw;
 vec3 body=uWc*(.03+.42*pw); vec3 L=uFPos-vW; c=c*F*1.15+body*(1.-F)*.35; c+=flash(vW,N,V,vec3(.01),.13,.04); gl_FragColor=vec4(fogged(c,vW),clamp(F+.36,0.,1.)); }`;

/* ---------- 이불(미이주 세대) : 천 시뮬레이션 VAT ---------- */
const CLOTH_VS = /* glsl */`
precision highp sampler2DArray; uniform sampler2DArray uVat; uniform vec3 uVlo,uVsp; uniform float uFr,uN,uSway,uTime,uSeed,uHead,uFlatten; attribute vec2 aG; varying vec2 vUv; varying vec3 vW,vN; varying float vH;
vec3 at(vec2 g){ ivec2 c=ivec2(clamp(g,vec2(0.),vec2(uN-1.))); float f=floor(uFr); vec3 a=texelFetch(uVat,ivec3(c,int(f)),0).xyz,b=texelFetch(uVat,ivec3(c,int(f)+1),0).xyz; vec3 p=uVlo+uVsp*mix(a,b,uFr-f);
  float h=smoothstep(.0,1.6,p.y); float hem=1.-smoothstep(.0,.9,p.y); float t=uTime+uSeed*7.; p.xz*=1.+.010*sin(t*1.5)*h*uSway; p.x+=sin(t*.6+p.z*2.)*.006*h*uSway; p.xz+=vec2(sin(t*1.7+p.z*5.+uSeed),cos(t*1.3+p.x*5.))*.011*hem*uSway; 
  if(uHead!=0.){ float k=smoothstep(1.2,1.5,p.y)*uHead; float c2=cos(k),s2=sin(k); p.xz=mat2(c2,-s2,s2,c2)*p.xz; } p.y*=uFlatten; return p; }
void main(){ vec3 p=at(aG); vec3 dx=at(aG+vec2(1.,0.))-at(aG-vec2(1.,0.)),dy=at(aG+vec2(0.,1.))-at(aG-vec2(0.,1.)); vec3 n=normalize(cross(dy,dx)); vUv=aG/(uN-1.); vH=p.y; vec4 w=modelMatrix*vec4(p,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`;
const CLOTH_FS = /* glsl */`
${COMMON}
varying vec2 vUv; varying vec3 vW,vN; varying float vH; uniform sampler2D uMap,uNrm; uniform float uDynI,uWetC,uDim,uClipY,uFade,uAoK; uniform vec3 uDynA;
void main(){ if(dot(uClip,vec4(vW,1.))<0.||vW.y<uClipY) discard; if(uFade<1.&&hash(gl_FragCoord.xy)>uFade) discard; if(uMode==1){gl_FragColor=vec4(1.);return;}
 vec3 N=normalize(vN); float side=gl_FrontFacing?1.:-1.; N*=side; vec3 V=normalize(uCam-vW); vec3 t=texture2D(uMap,vUv).rgb; vec3 nt=texture2D(uNrm,vUv*1.).xyz*2.-1.; vec3 dp1=dFdx(vW),dp2=dFdy(vW); vec2 du1=dFdx(vUv),du2=dFdy(vUv); vec3 a=cross(dp2,N),b=cross(N,dp1); vec3 tt=a*du1.x+b*du2.x,bb=a*du1.y+b*du2.y; float k=inversesqrt(max(max(dot(tt,tt),dot(bb,bb)),1e-12)); vec3 Nm=normalize(N+(tt*nt.x+bb*nt.y)*k*.55);
 vec3 alb=side>0.?t:t*.35+vec3(.16,.13,.11); alb*=mix(1.,.34,uWetC); float nv=max(dot(Nm,V),0.); vec3 irr=uDynA*(1.+.5*Nm.y); float rimS=0.;
 for(int i=0;i<${LN};i++){ if(i>=uLN)break; vec3 L=uL[i].xyz-vW; float d2=dot(L,L); L/=sqrt(d2); float at=uL[i].w*uAll*uDynI/(d2+.9); irr+=at*max(dot(Nm,L)*.72+.28,0.)*vec3(1.); rimS+=at*pow(max(dot(-V,L),0.)*.5+.5,2.); }
 irr+=points(vW,Nm); float ao=mix(.42,1.,smoothstep(.0,.5,vH+uAoK))*(side>0.?1.:.35); vec3 c=alb*irr*ao; float sh=pow(1.-nv,3.2); c+=(alb*.7+.1)*sh*(irr*.8+rimS*.25)*(1.-uWetC*.6); 
 if(uWetC>0.){ vec3 H=normalize(vec3(0.,1.,0.)+V); c+=pow(max(dot(Nm,H),0.),60.)*irr*uWetC*.7; }
 c+=flash(vW,Nm,V,alb*ao+alb*sh*.8,mix(.9,.35,uWetC),.04); gl_FragColor=vec4(fogged(c*uDim,vW),1.); }`;

/* ---------- 재질 공장 ---------- */
// [텍스처, 옵션]  f0 반사율, r 거칠기배율, g 때, metal
const M = {
  paint: { g: .75, r: 1, flat: .42 }, floorpaint: { f0: .045, r: .8, g: .7 }, terrazzo: { f0: .055, r: .62, g: .5, flat: .3 }, concrete: { g: .8 }, ceiltex: { g: .5 }, steel: { f0: .5, metal: 1, g: .35, r: 1.3, nk: .45 }, metalpaint: { f0: .05, g: .7 },
  tilew: { f0: .055, g: .55 }, tileb: { f0: .055, g: .3 }, tilef: { f0: .05, g: .6 }, tiler: { f0: .045, g: .8 }, wood: { f0: .045, g: .5 }, jangpan: { f0: .045, g: .35 }, wallpaper: { g: .8 }, mat: { g: .4 }, fabric: { g: .5, two: 1 },
  cardboard: { g: .5, two: 1 }, plain: { f0: .045, g: .25 }, signA: { tex: 'signA', nt: 'plain', g: .3, nk: .3 }, signB: { tex: 'signB', nt: 'plain', g: .3, nk: .3 }, decalA: { tex: 'signA', nt: 'plain', g: .2, blend: 1, nk: .3 }, decalB: { tex: 'signB', nt: 'plain', g: .2, blend: 1, nk: .3 },
  glass: { tex: 'plain', glass: 1 }, frost: { tex: 'plain', win: 1, f0: .06, r: 1.1, tint: [.32, .36, .35], g: .5 }, mirrorB: { tex: 'steel', f0: .6, metal: 1, r: .25, tint: [1.5, 1.55, 1.5], g: .5 },
  lamp: { tex: 'plain', emi: [7, 7.4, 6.8], ep: 1, g: 0 }, warm: { tex: 'plain', emi: [6, 3.6, 1.5], g: 0 }, btn: { tex: 'plain', emi: [1.6, .6, .1], g: 0 }, redl: { tex: 'plain', emi: [2.4, .12, .06], g: 0 }, fridge: { tex: 'plain', emi: [.55, .68, .72], g: 0 }, sauna: { tex: 'plain', emi: [1.6, .3, .06], g: 0 },
  nwin: { tex: 'plain', emi: [.012, .018, .034], tint: [.1, .1, .1], f0: .06, r: .3, g: .4, own: 1 }, 'signA:exit': { tex: 'signA', nt: 'plain', emi: [1.5, 1.6, 1.5], g: 0 }, 'signB:tv': { tex: 'signB', nt: 'plain', emi: [1.3, 1.35, 1.5], g: 0, own: 1 },
  'signB:crtV': { tex: 'signB', nt: 'plain', emi: [1.2, 1.25, 1.5], g: 0 }, 'signB:crtC0': { tex: 'signB', nt: 'plain', emi: [.9, .95, 1.2], g: 0 }, 'signB:crtC1': { tex: 'signB', nt: 'plain', emi: [.9, .95, 1.2], g: 0 }, 'signB:crtC2': { tex: 'signB', nt: 'plain', emi: [0, 0, 0], tint: [.06, .06, .07], g: 0 }, 'signB:crtL': { tex: 'signB', nt: 'plain', emi: [.5, .6, .9], g: 0, own: 1 },
};
export class Engine {
  constructor(canvas) {
    const r = this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, alpha: false });
    r.outputColorSpace = T.LinearSRGBColorSpace; r.autoClear = false; r.info.autoReset = false; r.sortObjects = true;
    this.scene = new T.Scene(); this.cam = new T.PerspectiveCamera(72, 1, .05, 220); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam);
    this.tex = {}; this.mats = []; this.black = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); this.black.needsUpdate = true; this.white = new T.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); this.white.needsUpdate = true;
    G.uMacro.value = this.white; G.uRefl.value = this.black;
    this.post = { exp: 1, expT: 1, blanket: 0, fade: 1, fadeC: new T.Color(0), grade: new V3(1, 1, 1), lift: new V3(0, 0, 0), sat: 1, vig: 1, ca: 1, grain: 1, bright: 1, shake: 0, gain: 1 };
    this.q = { dpr: 1, msaa: 4, refl: .5, shadow: 1024, env: 128, bloom: 1 }; this.scale = 1; this.mirror = null; this.reflY = 0; this.reflOn = true;
    this.fcam = new T.PerspectiveCamera(74, 1, .12, 26); this.scene.add(this.fcam); this.rcam = new T.PerspectiveCamera(); this.rcam.matrixAutoUpdate = false;
    this._tri = new T.BufferGeometry(); this._tri.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); this._oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); this._qs = new T.Scene(); this._qm = new T.Mesh(this._tri); this._qm.frustumCulled = false; this._qs.add(this._qm);
    this.initPost(); this.onlyMirror = []; this.noRefl = [];
  }
  setQuality(k) {
    const d = Math.min(window.devicePixelRatio || 1, 2);
    this.q = { low: { dpr: Math.min(d, 1) * .72, msaa: 0, refl: 0, shadow: 0, env: 64, bloom: 1 }, mid: { dpr: Math.min(d, 1.25) * .9, msaa: 2, refl: .4, shadow: 512, env: 128, bloom: 1 }, high: { dpr: Math.min(d, 1.5), msaa: 4, refl: .6, shadow: 1024, env: 128, bloom: 1 }, ultra: { dpr: d, msaa: 4, refl: 1, shadow: 2048, env: 256, bloom: 1 } }[k] || this.q; this.qname = k; this.scale = 1; this.alloc();
  }
  resize(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.alloc(); }
  alloc() {
    if (!this.w) return; const s = this.q.dpr * this.scale, W = Math.max(2, Math.round(this.w * s)), H = Math.max(2, Math.round(this.h * s)); this.W = W; this.H = H;
    this.r.setPixelRatio(1); this.r.setSize(W, H, false); for (const k of ['rt', 'rrt', 'srt']) if (this[k]) { this[k].depthTexture?.dispose(); this[k].dispose(); this[k] = null; } this.blo?.forEach(b => b.dispose());
    const o = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, generateMipmaps: false }; this.rt = new T.WebGLRenderTarget(W, H, { ...o, samples: this.q.msaa });
    if (this.q.refl) { const m = v => Math.max(64, Math.round(v * this.q.refl)); this.rrt = new T.WebGLRenderTarget(m(W), m(H), { ...o, minFilter: T.LinearMipmapLinearFilter, generateMipmaps: true }); G.uRefl.value = this.rrt.texture; G.uReflL.value = 6.2 + Math.log2(m(H) / 540); } else G.uRefl.value = this.black;
    const mkS = n => { const x = new T.WebGLRenderTarget(n, n, { depthTexture: new T.DepthTexture(n, n, T.UnsignedIntType) }), d = x.depthTexture; d.compareFunction = T.LessEqualCompare; d.minFilter = d.magFilter = T.LinearFilter; this.r.setRenderTarget(x); this.r.clear(); this.r.setRenderTarget(null); return x; };
    this._ds ||= mkS(4); G.uFSh.value = this._ds.depthTexture; if (this.q.shadow) { this.srt = mkS(this.q.shadow); G.uFSh.value = this.srt.depthTexture; }
    this.blo = []; let bw = W >> 1, bh = H >> 1; for (let i = 0; i < 6 && bw > 3 && bh > 3; i++) { this.blo.push(new T.WebGLRenderTarget(bw, bh, { ...o, depthBuffer: false })); this.blo.push(new T.WebGLRenderTarget(bw, bh, { ...o, depthBuffer: false })); bw >>= 1; bh >>= 1; }
  }
  /* ---- 텍스처 ---- */
  addTex(name, img, srgb, clamp) { const t = new T.Texture(img); t.wrapS = t.wrapT = clamp ? T.ClampToEdgeWrapping : T.RepeatWrapping; t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.minFilter = T.LinearMipmapLinearFilter; t.anisotropy = Math.min(8, this.r.capabilities.getMaxAnisotropy()); t.needsUpdate = true; this.tex[name] = t; return t; }
  lmTex(img) { const t = new T.Texture(img); t.colorSpace = T.NoColorSpace; t.minFilter = T.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; }
  mat(name, ZU, ex = {}) {
    if (name === 'mirror') { const u = { ...G, ...ZU, uDirt: { value: 1 }, uMap: { value: this.white } }; return new T.ShaderMaterial({ vertexShader: VS, fragmentShader: MIRROR_FS, uniforms: u }); }
    const o = { ...(M[name] || M.plain), ...ex }, tn = o.tex || name, nn = o.nt || tn; const df = {}; if (o.metal) df.METAL = 1; if (o.emi) df.EMI = 1; if (o.blend) df.BLEND = 1; if (o.glass) df.GLASS = 1; if (o.win) df.WIN = 1; if (o.two) df.TWO = 1; if (o.dyn) df.DYN = 1;
    const u = { ...G, ...ZU, uMap: { value: this.tex[tn + (tn.startsWith('sign') ? '' : '_a')] || this.white }, uNrm: { value: this.tex[nn + '_n'] }, uTint: { value: new V3(...(o.tint || [1, 1, 1])) }, uEmi: { value: new V3(...(o.emi || [0, 0, 0])) }, uEmiPow: { value: o.ep || 0 }, uF0: { value: o.f0 ?? .035 }, uRMul: { value: o.r ?? 1 }, uAlpha: { value: 1 }, uGrime: { value: o.g ?? .4 }, uLodK: { value: 5.5 }, uNK: { value: o.nk ?? 1 }, uFlat: { value: o.flat || 0 } };
    if (o.win) { u.uWinC = { value: new T.Vector4(0, 0, 0, 0) }; u.uWinS = { value: 0 }; u.uWinO = { value: 0 }; }
    const m = new T.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: u, defines: df, transparent: !!(o.blend || o.glass), depthWrite: !(o.blend || o.glass), side: o.two ? T.DoubleSide : T.FrontSide }); if (o.blend) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; } return m;
  }
  water(ZU, wc) { return new T.ShaderMaterial({ vertexShader: VS, fragmentShader: WATER_FS, uniforms: { ...G, ...ZU, uTurb: { value: .15 }, uWc: { value: new V3(...wc) } }, transparent: true, depthWrite: false }); }
  clothMat(ZU, tex, vat) { return new T.ShaderMaterial({ vertexShader: CLOTH_VS, fragmentShader: CLOTH_FS, side: T.DoubleSide, uniforms: { ...G, ...ZU, uMap: { value: this.tex[tex + '_a'] }, uNrm: { value: this.tex[tex + '_n'] }, uVat: { value: vat.tex }, uVlo: { value: new V3(...vat.lo) }, uVsp: { value: new V3(...vat.sp) }, uN: { value: vat.n }, uFr: { value: 0 }, uSway: { value: 1 }, uSeed: { value: Math.random() * 9 }, uHead: { value: 0 }, uFlatten: { value: 1 }, uWetC: { value: 0 }, uDim: { value: 1 }, uClipY: { value: -99 }, uFade: { value: 1 }, uAoK: { value: 0 } } }); }
  /* ---- 지오메트리 디코드 ---- */
  static geo(m) {
    const b = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer; const p = new Uint16Array(b(m.p)), P = new Float32Array(p.length); for (let i = 0; i < p.length; i++) P[i] = m.lo[i % 3] + p[i] / 65535 * m.sp[i % 3];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(new Int8Array(b(m.N)), 3, true)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(b(m.u)), 2)); g.setAttribute('aLm', new T.BufferAttribute(new Uint16Array(b(m.l)), 2, true)); g.setAttribute('aCol', new T.BufferAttribute(new Uint8Array(b(m.c)), 3, true)); g.setIndex(new T.BufferAttribute(m.I === 4 ? new Uint32Array(b(m.i)) : new Uint16Array(b(m.i)), 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
  static plainAttr(g) { const n = g.attributes.position.count; if (!g.attributes.aLm) g.setAttribute('aLm', new T.BufferAttribute(new Float32Array(n * 2), 2)); if (!g.attributes.aCol) g.setAttribute('aCol', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); return g; }
  /* ---- 환경 큐브 캡처 ---- */
  capture(pos, old) {
    const n = this.q.env, rt = old || new T.WebGLCubeRenderTarget(n, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); const c = new T.CubeCamera(.05, 80, rt); c.position.copy(pos); c.updateMatrixWorld(true); const on = G.uReflOn.value, f = G.uFOn.value, cm = G.uCam.value.clone(); G.uReflOn.value = 0; G.uFOn.value = 0; G.uMode.value = 2; G.uCam.value.copy(pos); const vis = this.onlyMirror.map(o => [o, o.visible]); vis.forEach(([o]) => o.visible = false); this.scene.updateMatrixWorld(true); c.update(this.r, this.scene); vis.forEach(([o, v]) => o.visible = v); G.uReflOn.value = on; G.uFOn.value = f; G.uMode.value = 0; G.uCam.value.copy(cm); this.r.setRenderTarget(null); return rt;
  }
  /* ---- 후처리 ---- */
  initPost() {
    const vs = 'varying vec2 u; void main(){ u=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }', mk = (fs, un) => new T.ShaderMaterial({ vertexShader: vs, fragmentShader: 'precision highp float; varying vec2 u;' + fs, uniforms: un, depthTest: false, depthWrite: false });
    this.pDown = mk(`uniform sampler2D t; uniform vec2 e; uniform float first; vec3 s(vec2 o){ return min(texture2D(t,u+o*e).rgb,vec3(24.)); } void main(){ vec3 a=s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)); vec3 b=s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)); vec3 c=s(vec2(0.))*.25+a*.125+b*.0625; if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.45,2.2,l)*.9+.05; } gl_FragColor=vec4(c,1.); }`, { t: { value: null }, e: { value: new T.Vector2() }, first: { value: 0 } });
    this.pUp = mk(`uniform sampler2D t,b; uniform vec2 e; uniform float k; void main(){ vec3 c=texture2D(t,u).rgb*4.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.); c+=texture2D(t,u+o*e).rgb*1.; } for(int i=0;i<4;i++){ vec2 o=i==0?vec2(1.,0.):i==1?vec2(-1.,0.):i==2?vec2(0.,1.):vec2(0.,-1.); c+=texture2D(t,u+o*e).rgb*2.; } gl_FragColor=vec4(texture2D(b,u).rgb+c/16.*k,1.); }`, { t: { value: null }, b: { value: null }, e: { value: new T.Vector2() }, k: { value: .9 } });
    this.pOut = mk(/* glsl */`uniform sampler2D t,bl,mk; uniform float time,ex,fade,blk,sat,vig,ca,grain,asp,bright,bk; uniform vec3 fc,grade,lift;
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      vec3 tm(vec3 x){ x*=.82; return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 c=u-.5; float r2=dot(c*vec2(asp,1.),c*vec2(asp,1.)); vec2 d=c*r2*.0034*ca; vec3 x=vec3(texture2D(t,u-d).r,texture2D(t,u).g,texture2D(t,u+d).b); x+=texture2D(bl,u).rgb*bk; x*=ex;
        if(blk>0.){ vec2 p=(u-.5)*vec2(asp,1.)*.62+.5; p+=vec2(sin(p.y*9.+time*1.3),cos(p.x*8.-time))*.012; vec3 m=texture2D(mk,p).rgb; m*=m; float w=length(c*vec2(asp*.8,1.)); float e=smoothstep(1.05-blk*1.35,1.35-blk*1.35,w+.06*sin(atan(c.y,c.x)*7.+time*.7)+.04*sin(atan(c.y,c.x)*13.-time)); float glow=.32*exp(-w*w*5.)*(.8+.2*sin(time*2.1))+.03; vec3 b=m*glow*vec3(1.6,.8,.7)+vec3(.02,.003,.005); x=mix(x,b,e); }
        x=tm(x*grade); float l=dot(x,vec3(.2126,.7152,.0722)); x=mix(vec3(l),x,sat); x+=lift*(1.-l)*(1.-l); x*=1.-vig*smoothstep(.12,.95,r2)*.62; x=pow(max(x,0.),vec3(1./2.2)); x=pow(x,vec3(1./bright));
        float g=h(gl_FragCoord.xy+fract(time*7.13)*917.)+h(gl_FragCoord.xy*1.7+fract(time*3.7)*511.)-1.; x+=g*(.030*grain*(1.-l*.6)+.004); x=mix(x,fc,fade); gl_FragColor=vec4(x,1.); }`,
      { t: { value: null }, bl: { value: null }, mk: { value: null }, time: { value: 0 }, ex: { value: 1 }, fade: { value: 0 }, blk: { value: 0 }, sat: { value: 1 }, vig: { value: 1 }, ca: { value: 1 }, grain: { value: 1 }, asp: { value: 1 }, bright: { value: 1 }, bk: { value: .16 }, fc: { value: new T.Color(0) }, grade: { value: new V3(1, 1, 1) }, lift: { value: new V3() } });
  }
  pass(m, rt) { this._qm.material = m; this.r.setRenderTarget(rt); this.r.render(this._qs, this._oc); }
  reflect(plane) {
    const c = this.cam, n = new V3(plane.x, plane.y, plane.z), d = plane.w; if (n.dot(c.getWorldPosition(this._v ||= new V3())) + d < .01) return false; const R = new T.Matrix4().set(1 - 2 * n.x * n.x, -2 * n.x * n.y, -2 * n.x * n.z, -2 * n.x * d, -2 * n.x * n.y, 1 - 2 * n.y * n.y, -2 * n.y * n.z, -2 * n.y * d, -2 * n.x * n.z, -2 * n.y * n.z, 1 - 2 * n.z * n.z, -2 * n.z * d, 0, 0, 0, 1), rc = this.rcam;
    rc.matrixWorld.multiplyMatrices(R, c.matrixWorld); const flip = new T.Matrix4().makeScale(-1, 1, 1); rc.matrixWorld.multiply(flip); rc.matrixWorldInverse.copy(rc.matrixWorld).invert(); rc.projectionMatrix.copy(c.projectionMatrix); rc.projectionMatrixInverse.copy(c.projectionMatrixInverse); rc.matrix.copy(rc.matrixWorld); rc.matrixWorldAutoUpdate = false; rc.far = c.far; rc.near = c.near;
    // 조회 행렬: 화면 x 가 뒤집힌 채 렌더되므로 되돌림
    G.uReflMat.value.copy(new T.Matrix4().multiplyMatrices(rc.projectionMatrix, rc.matrixWorldInverse)); G.uClip.value.set(n.x, n.y, n.z, d + .004); return true;
  }
  render(dt) {
    const r = this.r, c = this.cam, P = this.post; r.info.reset(); G.uTime.value += dt; this.scene.updateMatrixWorld(); c.getWorldPosition(G.uCam.value); const cw = G.uCam.value.clone();
    // 손전등 그림자
    G.uFShOn.value = 0; if (this.q.shadow && G.uFOn.value > .01) { const f = this.fcam; f.position.copy(G.uFPos.value); f.lookAt(this._t2 ||= new V3().copy(f.position).add(G.uFDir.value)); this._t2.copy(f.position).add(G.uFDir.value); f.lookAt(this._t2); f.updateMatrixWorld(); G.uFMat.value.multiplyMatrices(f.projectionMatrix, f.matrixWorldInverse.copy(f.matrixWorld).invert()); G.uMode.value = 1; G.uFSh.value = this._ds.depthTexture; r.setRenderTarget(this.srt); r.clear(); this.hide(this.noShadow); r.render(this.scene, f); this.show(); G.uFSh.value = this.srt.depthTexture; G.uFShOn.value = 1; G.uMode.value = 0; }
    // 평면 반사
    G.uReflOn.value = 0; const mir = this.mirror; if (this.q.refl && (mir || this.reflOn)) { const pl = mir ? mir.plane : new T.Vector4(0, 1, 0, -this.reflY); if (this.reflect(pl)) { this.hide(mir ? mir.hide : this.noRefl); if (mir) mir.show.forEach(o => o.visible = true); G.uMode.value = 2; G.uCam.value.setFromMatrixPosition(this.rcam.matrixWorld); G.uRefl.value = this.black; r.setRenderTarget(this.rrt); r.setClearColor(this.clear || 0, 1); r.clear(); r.render(this.scene, this.rcam); G.uRefl.value = this.rrt.texture; G.uMode.value = 0; if (mir) mir.show.forEach(o => o.visible = false); this.show(); G.uReflP.value.copy(pl); G.uReflOn.value = mir ? 2 : 1; } G.uClip.value.set(0, 0, 0, 1); }
    G.uCam.value.copy(cw); r.setRenderTarget(this.rt); r.setClearColor(this.clear || 0, 1); r.clear(); r.render(this.scene, c);
    // 블룸
    let src = this.rt.texture, n = this.blo.length / 2; for (let i = 0; i < n; i++) { const u = this.pDown.uniforms, b = this.blo[i * 2]; u.t.value = src; u.e.value.set(1 / (b.width * 2), 1 / (b.height * 2)); u.first.value = i ? 0 : 1; this.pass(this.pDown, b); src = b.texture; }
    for (let i = n - 2; i >= 0; i--) { const u = this.pUp.uniforms, b = this.blo[i * 2 + 1]; u.t.value = src; u.b.value = this.blo[i * 2].texture; u.e.value.set(1 / this.blo[i * 2 + 2].width, 1 / this.blo[i * 2 + 2].height); this.pass(this.pUp, b); src = b.texture; }
    P.exp += (P.expT - P.exp) * (1 - Math.exp(-dt * (P.expT > P.exp ? .55 : 2.2))); const o = this.pOut.uniforms; o.t.value = this.rt.texture; o.bl.value = src; o.mk.value = this.tex.mink1_a || this.black; o.time.value = G.uTime.value % 100; o.ex.value = P.exp * P.gain; o.fade.value = P.fade; o.fc.value.copy(P.fadeC); o.blk.value = P.blanket; o.sat.value = P.sat; o.vig.value = P.vig; o.ca.value = P.ca; o.grain.value = P.grain; o.asp.value = this.w / this.h; o.bright.value = P.bright; o.grade.value.copy(P.grade); o.lift.value.copy(P.lift); this.pass(this.pOut, null);
  }
  hide(l) { this._h = (l || []).filter(o => o.visible); this._h.forEach(o => o.visible = false); }
  show() { this._h.forEach(o => o.visible = true); }
}
