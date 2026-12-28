// 자동 플레이어. 사람이 보는 정보(스냅샷)로 움직인다. 노드 점검과 브라우저 자동 플레이가 함께 쓴다.
import { dist2, yawTo, wrapPi, turnTo, clamp, polyDist } from '../core/math.js';
import { Sim } from './sim.js';
export class Bot {
  // plan: 'A' 정석, 'B' 아래를 본다, 'C' 두고 나간다, 'D' 두 번 잡힌다, 'pain' 시간 끌기, 'wrong' 계속 틀리기, 'nopull' 친구를 당기지 않는다, 'slow' 첫째 밤에 멈춰 서 있다
  constructor(w, D, i, plan = 'A', layout = null) { this.w = w; this.D = D; this.i = i; this.plan = plan; this.layout = layout; this.path = []; this.re = 0; this.cool = 0; this.tries = {}; this.dirTry = Array(6).fill(0); this.stuck = 0; }
  // 돌려주는 값: {dx,dz 이동방향, run, slow, yaw, pitch, light, acts}
  think(s, me, dt) {
    const o = { mx: 0, mz: 0, run: false, slow: false, yaw: me.yaw, pitch: 0, light: false, acts: [] }, W = this.w, D = this.D, act = a => { if (this.cool <= 0) { o.acts.push(a); this.cool = .35; } }; this.cool -= dt; this.re -= dt;
    const p = Sim.P(s.p[this.i]);
    if (p.state === 'grabbed' || p.state === 'snag') { if (this.plan !== 'D' || true) { this.m = (this.m || 0) - dt; if (this.m <= 0) { o.acts.push({ a: 'mash' }); this.m = .16; } } return o; }
    if (p.state === 'bed') { act({ a: 'dream', id: 'white' }); return o; }
    if (p.state === 'eyes' || p.taken) { const m = s.m; if (m && s.c2 && s.hc <= 0) act({ a: 'hold' }); else if (m && s.bc[this.i] <= 0 && this.plan !== 'quiet') { const q = s.p.map(Sim.P).find((q, i) => i !== s.B && !q.hidden); if (q && dist2(q.x, q.z, m.x, m.z) < 14) { const b = W.map.bells.filter(b => dist2(b.x, b.z, q.x, q.z) > 28)[0]; if (b) act({ a: 'ring', id: b.id }); } } return o; }
    if (p.ck >= 0) return o;
    const go = (x, z, opt = {}) => { const d = dist2(me.x, me.z, x, z); if (d < (opt.stop || .4)) return true; let gx = x, gz = z; if (me.side === 'in' && d > 2.5) { if (this.re <= 0 || !this.path.length || this.gk !== x + ',' + z) { this.path = W.path('p', me.x, me.z, x, z).slice(1); this.re = 1.2; this.gk = x + ',' + z; } while (this.path.length > 1 && dist2(this.path[0][0], this.path[0][1], me.x, me.z) < .6) this.path.shift(); if (this.path.length) [gx, gz] = this.path[0]; } else if (me.side === 'out' && d > 4) { const a = W.onTrail(me.x, me.z), b = W.onTrail(x, z); const q = W.trailAt(a.s + Math.sign(b.s - a.s) * 3); gx = q[0]; gz = q[1]; } else if (me.side === 'house') [gx, gz] = this.houseVia(me, x, z); const L = dist2(me.x, me.z, gx, gz) || 1; o.mx = (gx - me.x) / L; o.mz = (gz - me.z) / L; o.yaw = yawTo(o.mx, o.mz); o.run = !!opt.run; o.slow = !!opt.slow; return false; };
    const c = W.map.climb;
    switch (s.ph) {
      case 'trail': case 'fence': if (me.side === 'in') { go(0, 10); break; } if (go(clamp(me.x, -3, 3), c.z + .9, { stop: .8 })) act({ a: 'climb' }); break;
      case 'approach': if (go(0, -31.5, { stop: .8 })) act({ a: 'open' }); break;
      case 'box': o.yaw = 0; if (s.sub === 'touch' && this.i === 1) act({ a: 'touch' }); break;
      case 'peek': o.yaw = 0; break;
      case 'chase1': if (s.sn >= 0 && s.sn !== this.i && me.side === 'out') { const q = Sim.P(s.p[s.sn]); if (go(q.x, c.z + 1, { stop: 1.3, run: 1 })) { o.yaw = 0; this.m = (this.m || 0) - dt; if (this.m <= 0 && this.plan !== 'nopull') { o.acts.push({ a: 'pull' }); this.m = .2; } } } else if (this.plan === 'slow' && me.side === 'in') break; else if (me.side === 'in') { if (go(this.i - 1, c.z - .9, { stop: .8, run: 1 })) act({ a: 'climb' }); } else go(0, 152, { run: 1 }); break;
      case 'house': { if (s.sub === 'explore') { const t = D.house.things; const seq = this.plan === 'A' ? ['kettle', 'noren', 'tansu'] : ['tansu']; const id = seq[(this.hi || 0) % seq.length], q = t.find(t => t.id === id); const near = this.houseNear(q.p); if (go(near[0], near[1], { stop: .35 }) || dist2(me.x, me.z, q.p[0], q.p[2]) < 1.25) { act({ a: 'look', id }); if (o.acts.length) this.hi = (this.hi || 0) + 1; } } else if (s.sub === 'show') { if (go(1.4, .1, { stop: .5 })) act({ a: 'show' }); } break; }
      case 'night2': this.night2(s, me, p, o, go, act, dt); break;
    }
    return o;
  }
  houseNear([x, , z]) { const R = this.D.house.rooms; const r = Object.values(R).find(r => x >= r[0] - .1 && x <= r[2] + .1 && z >= r[1] - .1 && z <= r[3] + .1) || R.living; const cx = clamp(x, r[0] + .75, r[2] - .75), cz = clamp(z, r[1] + 1.05, r[3] - 1.05); return [cx, cz]; }
  houseVia(me, x, z) { const k = x + ',' + z; if (this.hk !== k || this.re <= 0) { this.hk = k; this.re = 2; this.path = this.w.housePath(me.x, me.z, x, z); } while (this.path.length > 1 && dist2(this.path[0][0], this.path[0][1], me.x, me.z) < .3) this.path.shift(); return this.path[0] || [x, z]; }
  night2(s, me, p, o, go, act, dt) {
    const W = this.w, m = s.m, c = W.map.climb, plan = this.plan;
    const leave = () => { if (me.side === 'in') { if (go(clamp(me.x, -3, 3), c.z - .9, { stop: .9, run: !p.arm })) act({ a: 'climb' }); } else go(0, 152, { run: 1 }); };
    if (me.side === 'out' && !s.c2 && !s.lo && !this.leaving) { if (go(clamp(me.x, -3, 3), c.z + .9, { stop: .8 })) act({ a: 'climb' }); return; }
    if (plan === 'C' && m && s.T - (this.t0 ??= s.T) > 8) this.leaving = true;
    if (s.lo || this.leaving || s.c2) return leave();
    if (plan === 'D' && m) { o.light = true; go(m.x, m.z, { stop: .8 }); return; }
    if (plan === 'B' && m && !this.saw) { o.acts.push({ a: 'seen' }); this.saw = true; }
    // 피하기
    const d = m ? dist2(m.x, m.z, me.x, me.z) : 99; if (m && (m.st === 'chase' && d < 13 || m.st === 'rush' && d < 7)) { let best = null, bs = -1e9; for (const n of Object.values(W.map.nodes)) { const e = dist2(n[0], n[1], m.x, m.z) * 1.2 - dist2(n[0], n[1], me.x, me.z) * .5; if (e > bs) { bs = e; best = n; } } go(best[0], best[1], { run: 1 }); return; }
    const left = s.st.filter(q => !q[3]).sort((a, b) => dist2(a[1], a[2], me.x, me.z) - dist2(b[1], b[2], me.x, me.z)); this.ropeStep(me, act, o);
    const solved = s.b.s.filter(v => v).length;
    if (left.length && !(plan === 'pain')) { const q = left.find(q => q[0] === this.sk) || left[(this.i % left.length) * (s.p.filter((x, i) => x[12] && i !== s.B).length > 1 && left.length > 1 ? 1 : 0) % left.length]; this.sk = q[0]; o.light = !p.arm && !(m && d < 26); if (go(q[1], q[2], { stop: 1.3 })) act({ a: 'pick', id: q[0] }); this.ropeStep(me, act, o); return; }
    if (plan === 'pain') { return; }
    if (go(this.i === 1 ? -.5 : .6, -31.6, { stop: .7 })) { o.yaw = 0; if (!this.dep || p.sticks) { act({ a: 'boxin' }); this.dep = true; return; } this.pl = (this.pl || 0) - dt; if (this.pl > 0) return; if (m && m.st === 'rush' && d < 12) return; this.pl = 1.6; const k = s.b.s.findIndex((v, i) => !v && (this.i !== 2 || i % 2 === 1 || s.b.s.filter(v => !v).length < 3)); if (k < 0 || s.b.t < 1) return; const right = this.layout[k]; let dir = right; if (plan === 'wrong' && this.dirTry[k] < 8) dir = this.dirTry[k]++; act({ a: 'place', s: k, d: dir }); }
    else this.ropeStep(me, act, o);
  }
  ropeStep(me, act, o) { if (this.plan === 'noisy') return; for (const r of this.w.map.ropes) { const mx = (r.a[0] + r.b[0]) / 2, mz = (r.a[1] + r.b[1]) / 2; if (dist2(mx, mz, me.x, me.z) > 4.5) continue; const q = polyDist([r.a, r.b], me.x, me.z); if (q.d < 1.3) { o.slow = true; o.run = false; } } }
}
