// 진행 관리와 화면 사이의 다리. 혼자 하기도 파티도 같은 모양으로 스냅샷과 사건을 받는다.
import { Sim } from '../sim/sim.js';
export class LocalHost {
  constructor(D, world, { seats, me, seed, save }) { this.sim = new Sim({ data: D, world, seats, seed, save }); this.me = me; this.acc = 0; this.buf = []; this.on = () => { }; this.delay = .045; this.host = true; this.last = this.sim.snapshot(); this.push(this.last); }
  push(s) { s.P = s.p.map(Sim.P); this.buf.push(s); if (this.buf.length > 40) this.buf.shift(); this.last = s; }
  tick(dt) { this.acc += Math.min(dt, .25); while (this.acc >= 1 / 30) { this.acc -= 1 / 30; this.sim.step(1 / 30); const ev = this.sim.events; this.sim.events = []; for (const e of ev) this.route(e); this.push(this.sim.snapshot()); this.after?.(); } }
  route(e) { if (e.to === undefined || e.to === this.me) this.on(e); }
  input(d) { this.sim.input(this.me, d); }
  act(a) { this.sim.act(this.me, a); }
  close() { }
}
