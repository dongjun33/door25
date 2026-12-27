// GLB 읽기. 이름 → 조각(형태, 재질 이름). 좌표는 펼쳐서 굽는다.
import * as T from 'three';
import { GLTFLoader } from '../../lib/GLTFLoader.js';
import { MeshoptDecoder } from '../../lib/meshopt_decoder.js';
const B = new URL('../../assets/glb/', import.meta.url).href, ld = new GLTFLoader(); ld.setMeshoptDecoder(MeshoptDecoder); export const prog = { n: 0, d: 0 };
export const raw = n => { prog.n++; return ld.loadAsync(B + n + '.glb').then(g => { prog.d++; return g; }); };
const f32 = a => { const o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.getComponent(i, k); return new T.BufferAttribute(o, a.itemSize); };
export async function parts(n) { const g = await raw(n), out = {}; g.scene.updateMatrixWorld(true);
  g.scene.traverse(o => { if (!o.isMesh) return; const s = o.geometry, d = new T.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'uv1', 'color']) if (s.attributes[k]) d.setAttribute(k, f32(s.attributes[k])); if (d.attributes.color && d.attributes.color.itemSize === 4) { const c = d.attributes.color, a = new Float32Array(c.count * 3); for (let i = 0; i < c.count; i++) { a[i * 3] = c.getX(i); a[i * 3 + 1] = c.getY(i); a[i * 3 + 2] = c.getZ(i); } d.setAttribute('color', new T.BufferAttribute(a, 3)); } if (!d.attributes.color) { const n = s.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a[i * 3] = 1; d.setAttribute('color', new T.BufferAttribute(a, 3)); } if (s.index) d.setIndex(s.index); d.applyMatrix4(o.matrixWorld); let p = o; while (p.parent && p.parent !== g.scene && p.parent.type !== 'Scene') p = p.parent; const nm = p.name; (out[nm] ||= []).push({ geo: d, mat: o.material.name }); });
  return out; }
export const flat = (P, n, mk) => { const g = new T.Group(); for (const p of P[n]) { const m = new T.Mesh(p.geo, mk(p.mat)); g.add(m); } g.name = n; return g; };
