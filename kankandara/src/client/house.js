// 할머니 집. 구운 빛을 입힌다.
import * as T from 'three'; import { surf, named, tex, U } from './gfx.js';
const LM = {};
export class House {
  constructor(H, P) { this.H = H; const g = this.g = new T.Group(); const lm = this.lm = tex('house_lm', false, true); lm.colorSpace = T.NoColorSpace; const mk = n => { if (LM[n]) return LM[n]; const x = { lmap: lm, lk: 4.2, nofog: 1, dry: 1 }; if (n === 'shoji') Object.assign(x, { em: [.62, .50, .26], glow: 1 }); if (n === 'glassd') Object.assign(x, { em: [.5, .42, .22], glow: 1 }); if (n.startsWith('P_')) return LM[n] = surf({ map: tex('ph_' + n.slice(2)), nmap: tex('ph_' + n.slice(2) + '_n', false), nrb: 1, vc: 1, rough: .9, ...x }); return LM[n] = named(n, x); };
    for (const p of P.house) { const m = new T.Mesh(p.geo, mk(p.mat)); m.name = p.mat; if (['shoji', 'glassd'].includes(p.mat)) m.userData.noCast = 1; g.add(m); } this.noren = new T.Group(); for (const p of P.noren) this.noren.add(new T.Mesh(p.geo, mk(p.mat))); g.add(this.noren);
    for (const p of P.yard) { const m = new T.Mesh(p.geo, surf({ map: tex('yard'), em: [2.6, 2.1, 1.15], nofog: 1, dry: 1, double: 1, spec: 0 })); m.userData.noCast = 1; g.add(m); } this.P = P; }
}
