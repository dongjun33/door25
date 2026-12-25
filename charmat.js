import * as THREE from 'three';
// fur shells: vertex color r = height
export function furMaterial(color=0xcfc8ba){
  const m=new THREE.MeshStandardMaterial({color,roughness:1,side:THREE.FrontSide,vertexColors:true});
  m.onBeforeCompile=s=>{
    s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vFu;varying float vFh;').replace('#include <color_vertex>','vFh=color.r;vFu=uv;');
    s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec2 vFu;varying float vFh;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`)
    .replace('#include <color_fragment>',`
vec2 q=vFu*62.;vec2 c=floor(q);float r=h21(c);vec2 o=fract(q)-.5-(vec2(h21(c+7.),h21(c+3.))-.5)*.5;
float dirt=vn(vFu*3.)*.6+vn(vFu*9.)*.4;
if(vFh>.02){ if(r<vFh*.92||length(o)>.56*(1.-vFh*.72))discard; }
diffuseColor.rgb*=mix(.22,1.12,vFh)*mix(vec3(.30,.24,.20),vec3(1.),smoothstep(.28,.62,dirt))*(.8+.4*r);`);
  };
  m.defines={USE_UV:''};
  return m;
}
export function dressCharacter(root,tex){
  root.traverse(o=>{if(!o.isMesh)return;o.frustumCulled=false;o.castShadow=true;const n=o.material.name;
    if(n==='fur'){o.material=furMaterial();o.castShadow=false}
    else if(n==='strand'){o.material.transparent=false;o.material.alphaTest=.32;o.material.depthWrite=true;o.material.color.setRGB(.60,.64,.66);o.material.alphaToCoverage=false;o.material.side=THREE.DoubleSide;o.material.vertexColors=false;o.castShadow=false}
    else if(n==='robe'){o.material.side=THREE.DoubleSide}
    else if(n==='s_op'||/opacity/.test(n)){o.material.transparent=false;o.material.alphaTest=.4;o.material.depthWrite=true;o.material.side=THREE.DoubleSide}
    if(o.material.vertexColors&&n!=='fur')o.material.vertexColors=false;
  });
}
