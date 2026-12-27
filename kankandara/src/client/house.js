// 할머니 집. 구운 빛을 입힌다.
import * as T from 'three'; import { surf, named, tex, U } from './gfx.js';
const LM = {};
export class House {
  constructor(H, P) { this.H = H; const g = this.g = new T.Group(); const lm = this.lm = tex('house_lm', false, true); lm.colorSpace = T.NoColorSpace; const mk = n => { if (LM[n]) return LM[n]; const x = { lmap: lm, lk: 4.2, nofog: 1, dry: 1 }; if (n === 'shoji') Object.assign(x, { em: [.62, .50, .26], glow: 1 }); if (n === 'glassd') Object.assign(x, { em: [.5, .42, .22], glow: 1 }); if (n.startsWith('P_')) return LM[n] = surf({ map: tex('ph_' + n.slice(2)), nmap: tex('ph_' + n.slice(2) + '_n', false), nrb: 1, vc: 1, rough: .9, ...x }); return LM[n] = named(n, x); };
    for (const p of P.house) { const m = new T.Mesh(p.geo, mk(p.mat)); m.name = p.mat; if (['shoji', 'glassd'].includes(p.mat)) m.userData.noCast = 1; g.add(m); } // 문간의 천: 늘 고른 빛을 받게 한 칸짜리 빛 그림을 쓰고, 눈높이를 가리지 않게 문틀 위로 올려 건다
    const one = new T.DataTexture(new Uint8Array([74, 58, 38, 255]), 1, 1); one.needsUpdate = true; this.noren = new T.Group(); for (const p of P.noren) { const o = { lmap: one, lk: 4.2, nofog: 1, dry: 1, double: 1 }; this.noren.add(new T.Mesh(p.geo, p.mat === 'noren' ? surf({ col: [.024, .030, .040], rough: .95, vc: 1, ...o }) : named(p.mat, o))); } this.noren.position.y = .20; g.add(this.noren);
    for (const p of P.yard) { const m = new T.Mesh(p.geo, surf({ map: tex('yard'), em: [2.6, 2.1, 1.15], nofog: 1, dry: 1, double: 1, spec: 0 })); m.userData.noCast = 1; g.add(m); } this.P = P; }
}
