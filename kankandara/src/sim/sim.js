// 진행 관리(방장 전용). 화면을 모른다. 입력을 받아 상태와 사건을 낸다.
import { rng, clamp, dist2, yawTo, wrapPi, fwd, polyDist, fillText } from '../core/math.js';
import { Monster } from './monster.js';
import { Friend } from './friend.js';
const cross = (ax, az, bx, bz, cx, cz, dx, dz) => { const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-9) return false; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1; };
export class Sim {
  constructor({ data, world, seats, seed, save }) {
    this.D = data; this.w = world; this.seed = (save?.seed ?? seed) >>> 0; this.R = rng(this.seed); this.T = 0; this.events = []; this.says = []; this.sayEnd = 0; this.dist = {};
    this.P = seats.map((s, i) => ({ i, human: !!s.human, id: s.id || null, name: s.name || data.story.names[i], role: null, x: 0, z: 150, yaw: 0, pitch: 0, spd: 0, light: false, side: 'out', state: 'free', climb: null, arm: 0, caught: 0, taken: false, seen: false, escaped: false, sticks: 0, tele: 0, safe: 0, mash: 0, hidden: false, skip: false }));
    this.F = this.P.map(p => new Friend(this, p)); this.M = new Monster(this);
    const L = rng(this.seed ^ 0x5bd1), n = data.rules.sticks; // 막대 모양: 판마다 다르다
    this.layout = []; do { this.layout = [...Array(n.count)].map((_, i) => { const base = i % 2 ? [1, 2, 3] : [7, 6, 5]; return L() < .72 ? L.pick(base) : L.int(8); }); } while (new Set(this.layout).size < n.minDifferent);
    this.known = L.shuffle([0, 1, 2, 3, 4, 5]).slice(0, n.known).sort();
    this.box = { open: false, slots: Array(6).fill(0), tray: 0, wrong: 0, last: -1, always: false }; this.loose = []; this.pain = 0; this.lost = false; this.goal = null; this.ph = 'wait'; this.sub = ''; this.night2T = 0; this.chase2 = false; this.bellCd = {}; this.B = -1; this.restored = false; this.dec = {}; this.silent = false; this.fails = 0; this.snagged = null; this.pull = 0; this.redo = false; this.exit = false; this.empty = {}; this.ck = {}; this.visit = {}; this.nearSaid = {};
    if (save) this.setB(save.B, true);
    this.saved = save?.ph || 'night1'; this.gen = this.script(this.saved); this.waitFor = 0;
  }
  // ── 도구 ──
  ev(e) { this.events.push(e); }
  humans() { return this.P.filter(p => p.human); }
  setB(i, quiet) { this.B = i; this.P.forEach((p, k) => p.role = k === i ? 'B' : 'O'); const o = [0, 1, 2].filter(k => k !== i); const ai = o.filter(k => !this.P[k].human); this.O1 = ai.length ? ai[0] : o[0]; this.O2 = o.find(k => k !== this.O1); if (!quiet) this.ev({ t: 'B', i }); }
  names(x) { const n = { A: this.P[0].name, B: this.B >= 0 ? this.P[this.B].name : '', ...x }; return n; }
  who(k) { if (typeof k === 'number') return k; if (k === 'B') return this.B; if (k === 'O1') return this.O1; if (k === 'O2') return this.O2; if (k === 'ST') return this.snagged ?? this.O2; if (k === 'FR') { const f = this.P.find(p => !p.human && p.role !== 'B' && !p.taken); return f ? f.i : (this.P.find(p => p.role !== 'B' && !p.taken) || this.P[0]).i; } if (k === 'X') { const c = this.P.filter(p => !p.human); return (c.length ? c[this.R.int(c.length)] : this.P[this.R.int(3)]).i; } if (k === 'T') return this.tk ?? 0; if (k === 'W') return this.wk ?? 0; return k; }
  line(l, x) { const w = this.who(l.who), t = l.v ? l.v[String(w)] ?? Object.values(l.v)[0] : l.t ?? l.cap; const text = fillText(t, this.names(x)); return { t: 'say', who: l.cap ? 'cap' : w, name: typeof w === 'number' ? this.P[w].name : (this.D.story.people[w] || ''), text, d: l.d || Math.max(1.7, 1.15 + text.length * .085), far: l.far || 0, card: l.card || 0, pic: l.pic || 0 }; }
  // 겹치지 않게 줄 세워 말한다. now: 하던 말을 끊는다
  say(key, { now, x, one, to } = {}) { const src = Array.isArray(key) ? key : this.D.story.lines[key]; const ls = one ? [src[this.R.int(src.length)]] : src; if (now) { this.says.length = 0; this.sayEnd = this.T; } else if (one && this.says.length) return; for (const l of ls) { const e = this.line(l, x); if (to !== undefined) e.to = to; this.says.push(e); } }
  once(k, cd = 1e9) { if (this.dec[k] > this.T) return false; this.dec[k] = this.T + cd; return true; }
  pump() { while (this.says.length && this.T >= this.sayEnd) { const e = this.says.shift(); this.ev(e); this.sayEnd = this.T + e.d + .15; } }
  quiet() { return !this.says.length && this.T >= this.sayEnd - .1; }
  setGoal(k, x) { const g = k ? { k, text: this.D.story.goals[k], ...x } : null; if (JSON.stringify(g) !== JSON.stringify(this.goal)) this.goal = g; }
  phase(p) { this.ph = p; this.sub = ''; this.ev({ t: 'ph', ph: p }); }
  place(i, x, z, yaw, side) { const p = this.P[i]; Object.assign(p, { x, z, yaw, side, spd: 0, climb: null, state: 'free', pitch: 0 }); p.tele++; this.F[i].path = []; }
  *cut(id, dur, key, x) { this.P.forEach(p => p.skip = false); this.cutId = id; this.ev({ t: 'cut', id, d: dur, ...x?.args }); const t0 = this.T; if (key) this.say(key, { now: true, x: x?.names }); yield () => { if (this.humans().every(p => p.skip)) { this.says.length = 0; this.sayEnd = this.T; return true; } return this.T - t0 >= dur && this.quiet(); }; this.ev({ t: 'cutend', id }); this.cutId = null; }
  checkpoint(ph) { this.saved = ph; this.ev({ t: 'save', s: { ph, seed: this.seed, B: this.B, wrong: 0 } }); }
  // ── 이야기 ──
  *script(from) {
    if (from === 'night1') { yield* this.night1(); from = 'day'; }
    if (from === 'day') { yield* this.day(); from = 'night2'; }
    yield* this.night2(); yield* this.ending();
  }
  *night1() {
    const N = this.D.rules.night1, W = this.w, H = () => this.humans(), S = p => W.onTrail(p.x, p.z).s, lead = () => Math.max(...H().map(S));
    this.phase('trail'); this.checkpoint('night1'); const X = [-1.1, 0.1, 1.2]; this.P.forEach((p, i) => { this.place(i, X[i], 151 + (i === 1 ? 1.4 : 0), 0, 'out'); p.light = false; });
    yield* this.cut('intro', 14, 'intro', { args: { card: 'night1' } });
    this.setGoal('trail'); this.P.forEach(p => { if (!p.human) p.light = true; }); this.ev({ t: 'tut' });
    // 울타리까지 걷는 시간이 50초 남짓이 되도록, 오르막 중간에서 시작한다
    this.P.forEach((p, i) => { const q = W.trailAt(N.start + (i === 1 ? 0 : 1.3)), [x, z] = W.move('out', q[0] + X[i], q[1], 0, 0); this.place(i, x, z, q[2], 'out'); });
    yield () => lead() > N.trail1; this.say('trail1');
    yield () => lead() > N.drag1; yield () => this.quiet(); this.dragSfx(1); yield 1.8; this.say('drag1');
    yield () => lead() > N.drag2; yield () => this.quiet(); this.dragSfx(2); yield 2; this.say('drag2');
    yield () => H().some(p => p.z < 33 || p.side === 'in'); this.ph = 'fence'; this.setGoal('fence'); this.says.length = 0; this.say('fence');
    yield () => this.P.some(p => p.side === 'in'); this.silent = true; this.ev({ t: 'silence' }); yield 2.2; this.say('silence', { now: true });
    yield () => H().every(p => p.side === 'in'); this.ph = 'approach'; this.setGoal('approach');
    yield () => H().some(p => p.z < -9); this.say('shrine');
    yield () => H().some(p => dist2(p.x, p.z, 0, -31.5) < 6.5); this.setGoal('open'); this.sub = 'open';
    yield () => this.box.open; this.ph = 'box'; this.box.slots = this.layout.map(d => 1 + d);
    H().forEach(p => p.spd = 0);
    yield* this.cut('box', N.boxLook, 'box'); this.setGoal('touch'); this.sub = 'touch'; const ai = [0, 2, 1].map(i => this.P[i]).find(p => !p.human);
    if (ai) { yield 3.2; this.F[ai.i].go(.5, -31.6); const t0 = this.T; yield () => dist2(ai.x, ai.z, .5, -31.6) < .9 || this.T - t0 > 6; this.touch(ai.i); }
    else { let n = this.T + N.nagEvery; while (this.B < 0) { yield .3; if (this.T > n) { this.say('nag', { one: true }); n = this.T + N.nagEvery; } } }
    this.setGoal(null); this.say('touch', { now: true }); yield 1.5; this.ph = 'peek'; this.ev({ t: 'panicbell', x: 0, z: -92 }); this.says.length = 0; yield 2.4; this.say('peek', { now: true });
    const pt = this.peekTree(); this.M.peek(pt); this.ev({ t: 'peek', x: pt.x, z: pt.z });
    yield N.peekHold; this.ph = 'chase1'; this.setGoal('run'); this.say('run', { now: true }); this.ev({ t: 'chase', n: 1 }); this.box.slots = Array(6).fill(0); this.box.spill = true;
    this.route = [[0, -31], [1.5, -25], ...W.map.paths[0].pts.slice().reverse(), [0, 21], ...W.map.trail.slice().reverse()];
    // 울타리에서 걸릴 사람
    this.snagPlan = [this.O2, this.O1, this.B].find(i => !this.P[i].human) ?? null;
    // 두 번 붙잡히거나 친구를 못 빼내면 사당에서 다시 달아난다
    while (!(yield* this.flee(N))) yield* this.again();
    yield* this.lastLook(H); this.silent = false; this.phase('rescue'); this.P.forEach((p, i) => this.place(i, X[i], 149, Math.PI, 'out'));
    yield* this.cut('rescue', 12, 'rescue');
  }
  *flee(N) {
    const H = () => this.humans(); this.redo = false; this.snagged = null; this.pull = 0;
    this.F.forEach((f, i) => { if (!this.P[i].human) { f.go(i === this.O2 ? 1.6 : -1.8, 21.1, true); this.P[i].light = true; } });
    yield N.chaseGrace; this.M.startChase(this.route); yield* this.snagScene(N); if (this.redo) return false;
    yield () => this.redo || H().every(p => p.side === 'out' && !p.climb); return !this.redo;
  }
  *again() {
    this.fails++; this.says.length = 0; this.sayEnd = this.T; this.setGoal(null); this.ev({ t: 'black' }); yield 1.7; this.snagged = null; this.pull = 0;
    const X = [-1.3, .15, 1.5]; this.P.forEach((p, i) => { this.place(i, X[i], -28 + (i === 1 ? -.7 : 0), Math.PI, 'in'); p.stumble = 0; }); this.M.wait = 0; const pt = this.peekTree(); this.M.peek(pt); this.dist = {};
    this.ev({ t: 'retry' }); this.setGoal('run'); this.say('run', { now: true });
  }
  down(p, m) { return p.side === 'out' && !p.climb && this.w.onTrail(p.x, p.z).s < this.w.trailLen - m; }
  // 울타리를 넘은 뒤: 괴물은 안쪽에서 매달려 흔들고, 사람은 산길로 5초쯤 내려간다
  *lastLook(H) {
    const N = this.D.rules.night1, W = this.w, t0 = this.T, wait = W.trailAt(W.trailLen - 11), far = W.trailAt(W.trailLen - 34); this.setGoal('down'); const ai = this.F.filter((f, i) => !this.P[i].human && i !== (this.ph === 'night2' ? this.B : -1)); ai.forEach((f, k) => f.go(wait[0] + (k ? 1.1 : -1.1), wait[1] + k * .8, true));
    yield () => this.M.st === 'cling' || this.T - t0 > 13; const t1 = this.T; yield 1; this.say('behind', { now: true }); let told = 0, gone = 0;
    yield () => { if (!told && this.T - t1 > 4.2) { told = 1; this.say('down'); } if (!gone && H().some(p => this.down(p, 9))) { gone = 1; ai.forEach((f, k) => f.go(far[0] + (k ? 1 : -1), far[1], true)); } return this.T - t1 > 3 && (H().every(p => this.down(p, N.downRun)) || this.T - t1 > 25 && H().some(p => this.down(p, N.downRun))); };
    this.says.length = 0; this.ev({ t: 'clingend' }); this.setGoal(null); yield 1.3; this.M.set('hide', { on: false }); this.ev({ t: 'chaseend' });
  }
  *snagScene(N) {
    const H = () => this.humans(), pl = this.snagPlan;
    if (pl !== null) { const p = this.P[pl];
      yield () => this.redo || H().some(h => h.side === 'out' || h.climb); if (this.redo) return;
      // 걸릴 친구는 사람이 넘을 때 바로 뒤에 붙는다
      if (dist2(p.x, p.z, 1.6, 21) > 4) { const h = H().find(q => q.side === 'out' || q.climb); this.place(pl, clamp(h.x + 1.5, -4, 4), 20.9, Math.PI, 'in'); }
      this.climb(p); yield 1.65; if (this.redo) return; this.snag(p); }
    else { const order = []; yield () => { H().forEach(h => { if ((h.climb || h.side === 'out') && !order.includes(h.i)) order.push(h.i); }); return this.redo || order.length >= 3 || H().length < 3; }; if (this.redo) return; const p = this.P[order[2] ?? 0]; if (order.length >= 3 && p.human && p.climb) { yield () => !p.climb || p.climb.k > .6; this.snag(p); } }
    if (this.snagged === null) return; const t0 = this.T, easy = this.fails >= 2; this.snagEnd = t0 + (easy ? N.snagEasy : N.snagTime); this.setGoal('pull'); this.say('snag', { now: true }); let h = 0;
    yield () => { if (h < 2 && this.T - t0 > [4.2, 8.6][h]) this.say(['hurry1', 'hurry2'][h++], { now: true }); return this.redo || this.pull >= N.pullNeed || this.T > this.snagEnd; }; if (this.redo) return;
    const p = this.P[this.snagged]; if (this.pull < N.pullNeed && !easy) { yield* this.dragIn(p); this.redo = true; return; }
    p.state = 'free'; const cd = this.D.rules.night2.climb, t1 = cd - 1.16; p.climb = { t: t1, d: cd, from: 'in', x: p.x, k: t1 / cd }; p.yaw = Math.PI; this.ev({ t: 'freed', i: p.i, t0: t1, help: this.pull >= N.pullNeed }); this.say('pulled', { now: true }); yield () => !p.climb; this.snagged = null; const q = this.w.trailAt(this.w.trailLen - 11); if (!p.human) this.F[p.i].go(q[0] + 1.1, q[1], true);
  }
  // 못 빼냈다: 안쪽으로 끌려간다
  *dragIn(p) { const M = this.M, t0 = this.T, z0 = p.z, mz = Math.min(M.z, 21); this.ev({ t: 'snagfail', i: p.i, x: p.x }); this.say('snagfail', { now: true }); p.state = 'grabbed'; p.mash = 0; M.wait = 99; const mx = M.x; yield () => { const t = this.T - t0, e = clamp(t / .35), k = clamp((t - .3) / 1.2); p.z = z0 - 5 * k * k; M.x = mx + (p.x - mx) * e; M.z = mz + (z0 - 1.1 - mz) * e - 5 * k * k; M.y = this.w.ground(M.x, M.z) + .95; M.yaw = Math.PI; M.v = 2; M.a0 = M.a1 = [M.x, M.y, M.z, 0]; return k >= 1; }; }
  snag(p) { this.snagged = p.i; this.pull = 0; p.climb = null; p.state = 'snag'; p.side = 'in'; p.z = this.w.map.climb.z; p.spd = 0; this.ev({ t: 'snag', i: p.i, x: p.x }); }
  snagHold() { return this.snagged !== null; }
  // 사람이 볼 자리와 나무 사이에 친구가 서 있으면 그 나무는 피한다
  crowd(x, z) { let e = 0; for (const h of this.humans()) { const a = Math.atan2(x - h.x, z - h.z); for (const q of this.P) if (q !== h) { const d = dist2(q.x, q.z, h.x, h.z); if (d > 6) continue; let k = Math.abs(a - Math.atan2(q.x - h.x, q.z - h.z)) % 6.2832; if (k > 3.1416) k = 6.2832 - k; const w = Math.atan2(.55, Math.max(.3, d)) + .12; if (k < w) e += 9; } } return e; }
  // 사당 지붕과 기둥에 가리는 방향도 피한다
  shrineCut(x, z) { let e = 0; for (const h of this.humans()) for (let i = 1; i < 40; i++) { const k = i / 40, a = h.x + (x - h.x) * k, b = h.z + (z - h.z) * k; if (Math.abs(a) < 2.3 && Math.abs(b + 33.6) < 2.3) { e += 14; break; } } return e; }
  peekTree() { const c = this.w.map; let b = c.trees[3], s = 1e9; const h = this.humans()[0]; for (const t of c.trees) { if (t.r < .27) continue; const d = dist2(t.x, t.z, h.x, h.z); if (t.z > -36 || d > 20 || d < 8.5) continue; const e = Math.abs(d - 10.5) + this.w.block(h.x, h.z, t.x, t.z) * 12 + Math.abs(t.x) * .1 + this.crowd(t.x, t.z) + this.shrineCut(t.x, t.z); if (e < s) { s = e; b = t; } } return b; }
  dragSfx(n) { const h = this.humans().reduce((a, b) => this.w.onTrail(a.x, a.z).s > this.w.onTrail(b.x, b.z).s ? a : b), f = fwd(h.yaw), sd = n === 1 ? 1 : -1, r = n === 1 ? 24 : 13; this.ev({ t: 'drag', n, x: h.x + f[0] * 5 - f[1] * r * sd, z: h.z + f[1] * 5 + f[0] * r * sd, dx: f[0], dz: f[1] }); }
  touch(i) { if (this.B >= 0) return; this.setB(i); this.ev({ t: 'touch', i }); }
  // 괴물이 쫓는 사람: 걸린 친구, 아직 안쪽에 있는 사람, 아직 안쪽에 있는 친구 차례. 아무도 없으면 null
  lastRunner() { let b = null, s = 1e9; if (this.snagHold()) return this.P[this.snagged]; const inn = this.P.filter(p => p.side === 'in'), hu = inn.filter(p => p.human); for (const p of hu.length ? hu : inn) { const q = polyDist(this.route, p.x, p.z).s; if (q < s) { s = q; b = p; } } return b; }
  softCatch(p) { // 첫째 밤: 한 번은 넘어졌다 일어나고, 두 번째는 사당에서 다시. 두 번 되돌아간 뒤로는 봐준다
    p.stumble = (p.stumble || 0) + 1; if (p.stumble >= 2 && this.fails < 2) { this.redo = true; this.M.v = 0; this.ev({ t: 'soft', i: p.i, back: 1 }); return; } if (this.fails >= 2 && p.z > 19.5) { this.M.wait = 3; this.climb(p); return; }
    const s = polyDist(this.route, p.x, p.z).s, W = this.w; let q = this.M.rAt(Math.max(s, this.M.s) + 9), side = q[1] > 22.9 ? 'out' : 'in'; if (p.side === 'in' && side === 'out') { q = [clamp(q[0], -3, 3), 20.6]; side = 'in'; } if (p.side === 'out') side = 'out'; const [x, z] = W.move(side, q[0], q[1], 0, 0); const n = this.M.rAt(s + 14); this.place(p.i, x, z, side === 'in' && z > 20 ? Math.PI : yawTo(n[0] - x, n[1] - z), side); const m = this.M, b = m.rAt(Math.max(0, s - this.D.monster.n1.setBack)); m.x = b[0]; m.z = b[1]; m.y = W.ground(...b) + 1; m.s = Math.max(0, s - this.D.monster.n1.setBack); m.wait = 2.2; m.a1 = [m.x, m.y, m.z, 0]; m.leap(); m.k = 0; this.ev({ t: 'soft', i: p.i }); if (this.once('c1', 8)) this.say('caught1'); }
  *day() {
    const H = this.D.house, R = this.D.rules.house; if (this.B < 0) this.setB(this.P.find(p => !p.human)?.i ?? 0);
    this.phase('home'); this.checkpoint('day'); this.setGoal(null); this.M.on = false; this.P.forEach(p => { p.light = false; p.hidden = false; });
    yield* this.cut('home', 24, 'home', { args: { card: 'day' } });
    this.phase('house'); this.sub = 'talk'; let k = 0; this.P.forEach((p, i) => { if (i === this.B) { this.place(i, H.bed[0], H.bed[1], 0, 'house'); p.state = 'bed'; } else { const s = H.spawn[k++]; this.place(i, s[0], s[1], s[2], 'house'); } }); this.g = { st: 'sit' };
    this.sub = 'grandma1'; yield* this.cut('grandma1', 13, 'grandma1'); this.g.st = 'phone'; this.sub = 'explore'; this.setGoal('explore'); this.found = false; this.dreamt = {}; const t0 = this.T; yield 2; this.say('phone');
    let hinted = false, dream = false; const f = this.F.find((f, i) => !this.P[i].human && i !== this.B), spots = [[1.6, -1.2], [1.2, -3.4], [-1.7, 1.2], [1.8, 1.2]]; let fi = 0, ft = this.T + 9;
    while (!this.found) { yield .25; const t = this.T - t0; if (f && this.T > ft) { ft = this.T + 13; const s = spots[fi++ % spots.length]; f.go(s[0], s[1]); } if (!dream && t > R.nightmareAfter && !this.P[this.B].human) { dream = true; this.say('nightmareB'); } if (!hinted && t > R.hintAfter) { hinted = true; this.say('hintself'); } }
    this.say('found', { now: true }); this.g.st = 'back'; this.setGoal('showit'); this.sub = 'show'; this.shown = false; if (f) f.go(1.5, .9);
    yield () => this.shown; this.g.st = 'sit'; this.sub = 'truth'; this.setGoal(null); yield* this.cut('confront', 11, 'confront'); yield* this.cut('truth', 49, 'truth'); this.paper(); yield* this.cut('drawing', 30, 'drawing'); this.P[this.B].state = 'free';
  }
  *night2() {
    const N = this.D.rules.night2, W = this.w, M = this.M, FP = this.P.filter(p => p.i !== this.B), hum = FP.filter(p => p.human);
    this.phase('night2'); this.checkpoint('night2'); this.sub = 'enter'; this.silent = false; const b = this.P[this.B]; b.state = 'eyes'; b.hidden = true; b.light = false; b.x = 0; b.z = -40; b.side = 'in';
    FP.forEach((p, k) => { this.place(p.i, k ? 1.2 : -1, 28 + k * .6, 0, 'out'); p.arm = 0; p.caught = 0; p.taken = false; p.escaped = false; p.sticks = 0; p.hidden = false; p.light = false; }); this.F.forEach(f => { f.follow(); f.face = null; }); this.box = { open: true, slots: Array(6).fill(0), tray: 0, wrong: 0, last: -1, always: false };
    const cnt = hum.length === 1 && this.humans().length === 1 ? N.scatterSolo : N.scatterParty, SR = rng(this.seed ^ 0x77a1), lms = SR.shuffle(W.map.landmarks.map(l => l.id)).slice(0, cnt); this.loose = lms.map((id, k) => { const s = SR.pick(W.map.spots.filter(s => s.lm === id)); return { id: k, x: s.x, z: s.z, lm: id, lm0: id, got: false }; }); this.empty = {}; this.ck = {}; this.visit = {}; this.nearSaid = {}; this.exit = false; SR.shuffle(W.map.landmarks.map(l => l.id).filter(id => !lms.includes(id))).forEach((id, k) => { this.empty[id] = 1 + k % 2; }); this.box.tray = 6 - cnt; this.total = cnt; this.pain = 0; this.lost = false; this.restored = false; this.chase2 = false; this.night2T = 0;
    this.paper(); yield* this.cut('night2', 7, null, { args: { card: 'night2' } }); this.say('night2'); this.setGoal('enter');
    yield () => FP.some(p => p.side === 'in' && !p.climb); M.start2(-8, -84); this.sub = 'hunt'; this.ev({ t: 'hunt' }); this.say('begin'); this.lastFind = this.T;
    for (; ;) { yield .1; const act = FP.filter(p => p.human && !p.taken); if (!act.length) return;
      if (this.chase2 ? act.every(p => p.side === 'out' && !p.climb) : act.every(p => p.escaped)) { if (this.chase2) yield* this.lastLook(() => FP.filter(p => p.human && !p.taken)); return; }
      if (this.restored && !this.chase2) { this.chase2 = true; this.sub = 'escape'; this.setGoal('escape'); this.ev({ t: 'chase', n: 2 }); M.set('scream', { path: [] }); this.say('restored', { now: true }); this.exit = true; yield 1.2; if (!this.lost) this.say('chase2'); this.say('exitlight'); this.F.forEach((f, i) => { if (!this.P[i].human) f.follow(); }); }
      // 시간이 다 됐다: 마지막 말이 끝나면 비명을 지르고 쫓아온다
      if (this.lost && !this.chase2 && this.T - this.lostT > 1 && this.quiet()) { this.chase2 = true; this.holds = 9; this.sub = 'escape'; this.exit = true; this.ev({ t: 'chase', n: 2 }); if (!['grab', 'drag'].includes(M.st)) M.set('scream', { path: [] }); this.F.forEach((f, i) => { if (!this.P[i].human) f.follow(); }); yield 1.4; this.say('exitlight'); }
      this.night2Goal(); }
  }
  night2Goal() { if (this.chase2) return this.setGoal(this.restored ? 'escape' : 'leave'); if (this.lost) return; if (this.sub === 'enter') return; const got = this.loose.filter(s => s.got).length, set = this.box.slots.filter(s => s).length; if (got < this.total && this.box.tray === 0 || got < this.total && set === 0) this.setGoal('sticks', { n: got, m: this.total }); else this.setGoal('place', { n: set, m: 6 }); }
  *ending() {
    const F = this.P.filter(p => p.i !== this.B), hum = F.filter(p => p.human), allTaken = hum.every(p => p.taken), any = this.P.some(p => p.seen);
    let e = 'C'; if (allTaken) e = 'D'; else if (this.restored) e = any ? 'B' : 'A';
    const res = this.P.map(p => ({ i: p.i, name: p.name, seen: p.seen, taken: p.taken, lost: e === 'D' ? true : e === 'C' ? (p.i === this.B || p.seen || p.taken) : p.seen })); this.end = { e, res }; this.M.on = false; this.setGoal(null);
    const gone = res.filter(r => r.lost).map(r => r.name), nm = { S: res.filter(r => r.seen).map(r => r.name).join(', ') || '', M: gone.join(', ') };
    this.phase('ending'); this.ev({ t: 'end', e, res }); yield 2.2; const E = this.D.story.endings[e]; const ls = E.lines.slice(); if (e === 'B' && this.P[this.B].seen) ls[0] = { cap: '상자는 다시 닫혔다. 막대는 여섯 개 모두 제자리였다.' };
    yield* this.cut('end' + e, 16, ls, { names: nm, args: { res } }); yield* this.cut('final', 15, this.D.story.final, { args: { e } }); this.ph = 'result'; this.ev({ t: 'result', e, res }); yield () => false;
  }
  // ── 한 틱 ──
  step(dt) {
    this.T += dt; const N = this.D.rules.night2;
    if (typeof this.waitFor === 'number') { this.waitFor -= dt; if (this.waitFor <= 0) this.next(); } else if (this.waitFor()) this.next();
    this.pump();
    const live = !this.cutId;
    for (const p of this.P) { p.safe = Math.max(0, p.safe - dt); if (p.climb) this.climbStep(p, dt); if (!p.human && live && p.state === 'free') { this.F[p.i].step(dt); if (this.ph === 'night2' || this.ph === 'trail' || this.ph === 'fence') { const L = this.F[p.i].leader(); if (L && this.ph === 'night2') p.light = L.light; } } }
    if (this.ph === 'chase1') this.P.forEach((p, i) => { if (!p.human && p.side === 'in' && !p.climb && p.state === 'free' && i !== this.snagPlan && p.z > 20.2) { this.climb(p); const q = this.w.trailAt(this.w.trailLen - 11); this.F[i].go(q[0] - 1.1, q[1] + .8, true); } });
    if (this.snagHold()) this.pull = Math.max(0, this.pull - dt * this.D.rules.night1.pullDecay);
    if (live && this.M.on) { if (this.M.mode === 1) this.M.step1(dt); else { this.night2T += dt; this.M.step2(dt); this.night2Step(dt); } }
    for (const p of this.P) if (p.human && p.side === 'in' && live && this.ph === 'night2') this.crossRope(p, 'p');
  }
  next() { const r = this.gen.next(); this.waitFor = r.done ? () => false : r.value; if (this.waitFor === undefined) this.waitFor = 0; }
  night2Step(dt) {
    const N = this.D.rules.night2, M = this.M, B = this.P[this.B];
    if (!this.lost && !this.chase2) { this.addPain(dt / N.painTime); }
    for (const p of this.P) { if (p.role === 'B' || p.taken) continue;
      if (p.human && p.state === 'free' && p.side === 'in' && p.spd > 3 && this.once('run' + p.i, .6)) M.hear(p.x, p.z, this.D.monster.n2.hearRun, 'run');
      if (p.state === 'grabbed') { p.gt += dt; const fr = this.P.some(q => q !== p && q.role !== 'B' && !q.taken && q.state === 'free' && dist2(q.x, q.z, p.x, p.z) < 2.4 && (!q.human || q.helping === p.i)); if (fr) p.mash += dt * N.friendHelp; if (p.mash >= N.grabMash || p.gt > N.grabTime) this.free(p); }
      if (p.human && !p.escaped && p.side === 'out' && !p.climb && !this.chase2 && !this.lost && this.sub !== 'enter' && this.down(p, N.leaveRun)) { p.escaped = true; this.ev({ t: 'escaped', i: p.i }); } }
    if (!this.chase2 && !this.lost) this.places(dt);
    // B의 도움(AI)
    if (!B.human && !this.lost) this.aiB(dt);
    // 친구의 말
    const near = this.P.find(p => p.human && !p.taken && p.role !== 'B' && dist2(p.x, p.z, M.x, M.z) < 12); if (near && !this.chase2 && this.says.length === 0 && this.once('scared', 34)) this.say('scared', { one: true });
  }
  // 표식 일곱 자리: 다가간 사람이 말하고, 빈 자리는 둘러보면 종이가 떨어진다
  places(dt) { const N = this.D.rules.night2, M = this.M, calm = !['chase', 'rush', 'grab', 'drag'].includes(M.st), left = this.loose.some(s => !s.got);
    for (const l of this.w.map.landmarks) { if (this.ck[l.id]) continue; const em = this.empty[l.id]; if (!em && this.loose.filter(s => s.lm0 === l.id).every(s => s.got)) { this.ck[l.id] = 1; continue; }
      for (const p of this.P) { if (!p.human || p.role === 'B' || p.taken || p.side !== 'in' || p.state !== 'free' || p.climb) continue; const d = dist2(p.x, p.z, l.x, l.z);
        if (left && calm && !this.nearSaid[l.id] && d < N.nearR && Math.abs(wrapPi(yawTo(l.x - p.x, l.z - p.z) - p.yaw)) < .8 && this.quiet()) { this.nearSaid[l.id] = 1; this.wk = p.i; this.nk = ((this.nk ?? this.R.int(4)) + 1) % 4; this.say([this.D.story.lines.lmnear[this.nk]]); }
        if (em && d < N.lookR) { const v = this.visit[l.id] = (this.visit[l.id] || 0) + dt; if (v > N.lookT && (calm && this.quiet() || v > 9)) { this.ck[l.id] = 1; this.nearSaid[l.id] = 1; this.wk = p.i; this.ev({ t: 'empty', id: l.id }); if (calm && left) { const n = this.D.story.lines[em === 1 ? 'lmcrest' : 'lmbox'], k = this['e' + em] = (this['e' + em] ?? -1) + 1; this.say([n[k % n.length]]); } break; } } } } }
  aiB(dt) { const N = this.D.rules.night2, M = this.M, pr = M.prey(); if (!pr.length) return; let p = pr[0], d = 1e9; for (const q of pr) { const e = dist2(q.x, q.z, M.x, M.z); if (e < d) { d = e; p = q; } }
    if (this.chase2) { if (M.st === 'final' && d < 4.6 && !M.holdT && this.holds < 3 && this.once('aihold', 9)) { this.holds++; M.hold(N.holdTime); this.say('hold', { now: true }); } return; }
    if (this.night2T < 12) return;
    if (p.light && M.st === 'suspicious' && d < 26 && this.once('lw', 45)) this.say('lightwarn');
    else if (d < 13 && M.st !== 'chase' && M.st !== 'rush' && !M.busy() && this.once('aibell', 40)) { const b = this.w.map.bells.filter(b => dist2(b.x, b.z, p.x, p.z) > 26 && dist2(b.x, b.z, M.x, M.z) > 14).sort((a, c) => dist2(a.x, a.z, M.x, M.z) - dist2(c.x, c.z, M.x, M.z))[0]; if (b) { this.ring(b.id); this.say('bellhint'); } }
    else if (d < 9 && this.once('nearw', 30)) this.say('near'); }
  paper() { this.ev({ t: 'paper', k: this.known.map(i => [i, this.layout[i]]) }); }
  addPain(v) { const a = this.pain; this.pain = Math.min(1, this.pain + v); const x = k => a < k && this.pain >= k; if (x(.5)) this.say('pain50'); if (x(.8)) this.say('pain80'); if (x(1)) { this.lost = true; this.lostT = this.T; this.ev({ t: 'lost' }); if (!this.chase2 && !this.restored) { this.say('lost', { now: true }); this.M.call(); } } }
  ring(id) { const b = this.w.map.bells[id]; this.ev({ t: 'bell', x: b.x, z: b.z, id }); this.M.hear(b.x, b.z, 200, 'bell'); }
  crossRope(o, kind) { // 줄을 건드렸는가
    const k = kind + (o.i ?? 'M'), a = this.dist[k], x = o.x, z = o.z; this.dist[k] = [x, z]; if (!a || dist2(a[0], a[1], x, z) > 3) return; if (Math.abs(a[0] - x) + Math.abs(a[1] - z) < 1e-5) return;
    for (const r of this.w.map.ropes) if (cross(a[0], a[1], x, z, r.a[0], r.a[1], r.b[0], r.b[1])) { if (kind === 'p') { if (o.spd < this.D.rules.night2.ropeSlow) continue; /* 천천히 걸으면 소리가 나지 않는다 */ if (!this.once('rp' + r.id + o.i, 1.5)) continue; this.ev({ t: 'rope', id: r.id, by: o.i, x, z }); this.M.hear(x, z, this.D.monster.n2.hearRope, 'rope'); if (this.once('ropesay', 20)) this.say('rope', { now: true }); } else if (this.once('rm' + r.id, 3)) this.ev({ t: 'rope', id: r.id, by: -1, x: this.M.x, z: this.M.z }); } }
  climb(p) { if (p.climb || p.state !== 'free') return; const N = this.D.rules.night2, help = this.P.some(q => q !== p && !q.taken && q.state === 'free' && !q.hidden && dist2(q.x, q.z, p.x, p.z) < 4.5); const d = p.arm ? (help ? N.climbHelped : N.injuredClimb) : N.climb; p.climb = { t: 0, d, from: p.side, x: clamp(p.x, -4.6, 4.6), k: 0 }; p.spd = 0; this.ev({ t: 'climb', i: p.i, d, from: p.side, help: p.arm && help ? 1 : 0 }); }
  climbStep(p, dt) { const c = p.climb, z = this.w.map.climb.z; c.t += dt; c.k = clamp(c.t / c.d); const s = c.from === 'out' ? 1 : -1; p.x = c.x; p.z = z + s * .8 * (1 - 2 * c.k); if (!p.human || true) p.yaw = s > 0 ? 0 : Math.PI; if (c.k >= 1) { p.side = c.from === 'out' ? 'in' : 'out'; p.climb = null; p.z = z - s * .85; p.tele++; this.dist['p' + p.i] = null; this.ev({ t: 'landed', i: p.i, side: p.side }); if (this.ph === 'night2' && p.side === 'out' && !this.restored && !this.lost && this.sub === 'hunt' && p.human && this.once('leave', 60)) this.say('leave'); } }
  grab(p) { p.caught++; p.gt = 0; p.mash = 0; p.light = false; if (p.caught === 1) { p.state = 'grabbed'; this.M.set('grab', { tg: p.i, path: [], v: 0 }); this.ev({ t: 'grab', i: p.i }); this.say('grab1', { now: true }); if (p.sticks) this.dropSticks(p); const f = this.F.find((f, i) => !this.P[i].human && i !== this.B); if (f && dist2(f.p.x, f.p.z, p.x, p.z) > 6) f.catchUp(p, true); if (f) f.go(p.x + 1.2, p.z + .4, true); }
    else { p.state = 'taken'; p.taken = true; this.tk = p.i; if (p.sticks) this.dropSticks(p); this.M.set('drag', { tg: p.i }); this.M.go(...this.M.patrolGoal(true)); this.ev({ t: 'taken', i: p.i }); this.say('taken', { now: true, x: { T: p.name } }); if (!this.lost) this.say('takenB'); } }
  free(p) { p.state = 'free'; p.arm = 1; p.safe = 5; this.M.set('retreat', { path: [], tg: -1 }); this.ev({ t: 'armfree', i: p.i }); if (p.human) this.say('freed', { now: true, to: p.i }); this.F.forEach((f, i) => { if (!this.P[i].human && i !== this.B) f.follow(); }); if (this.once('frh')) this.say('frhelp'); }
  dropSticks(p) { for (let k = 0; k < p.sticks; k++) { const s = this.loose.find(s => s.got && s.by === p.i); if (!s) break; let x = p.x + Math.cos(k * 2.1) * .7, z = p.z + Math.sin(k * 2.1) * .7;[x, z] = this.w.move('in', x, z, 0, 0); s.got = false; s.by = undefined; s.x = x; s.z = z; s.lm = this.w.landmarkNear(x, z).id; } p.sticks = 0; }
  helper(p) { return this.P.find(q => q !== p && !q.human && q.i !== this.B && !q.taken && dist2(q.x, q.z, p.x, p.z) < 14); }
  // ── 사람의 입력 ──
  input(i, d) { const p = this.P[i]; if (!p || !p.human) return; p.pitch = d.p; if (p.state === 'eyes') { p.yaw = d.w; return; } if (d.e !== p.tele) return; if (!p.climb && (p.state === 'free') && !this.cutId) { /* 인터넷이 잠깐 끊겼다 이어지면 그 사이 움직인 만큼은 받아 준다. 그래도 너무 멀면 되돌려 놓는다 */ if (dist2(d.x, d.z, p.x, p.z) < 6 + 7 * (this.T - (p.lt ?? this.T))) { p.x = d.x; p.z = d.z; p.lt = this.T; } else { p.tele++; p.lt = this.T; return; } p.spd = d.s; } else p.lt = this.T; if (!p.climb) p.yaw = d.w; const l = !!d.l; if (l && p.arm && p.sticks) this.dropSticks(p); if (p.state === 'free') p.light = l; }
  act(i, a) {
    const p = this.P[i], W = this.w; if (!p || !p.human) return; const free = p.state === 'free' && !p.climb && !this.cutId;
    switch (a.a) {
      case 'skip': p.skip = true; break;
      case 'climb': if (free && Math.abs(p.z - W.map.climb.z) < 2.6 && this.canClimb(p)) this.climb(p); break;
      case 'open': if (this.sub === 'open' && free && dist2(p.x, p.z, 0, -32) < 3.4) { this.box.open = true; this.ev({ t: 'open', i }); } break;
      case 'touch': if (this.sub === 'touch' && !this.P.some(q => !q.human) && free) this.touch(i); break;
      case 'pull': if (this.snagHold() && i !== this.snagged && p.side === 'out' && dist2(p.x, p.z, this.P[this.snagged].x, W.map.climb.z) < 3.4) this.pull += this.D.rules.night1.pullTap * (this.fails >= 2 ? 2 : 1); break;
      case 'mash': if (p.state === 'grabbed') p.mash++; else if (p.state === 'snag') this.pull += this.D.rules.night1.pullSelf; break;
      case 'help': p.helping = a.on ? a.i : -1; break;
      case 'look': if (this.ph !== 'house' || p.state !== 'free') break; if (a.id === 'tansu' && !this.found) this.found = true; else if (this.D.house.things.find(t => t.id === a.id)?.decoy && this.once('decoy' + i, 25)) this.say('decoy', { to: i }); break;
      case 'show': if (this.sub === 'show') this.shown = true; break;
      case 'dream': if (p.state === 'bed') { const s = this.D.story.nightmare.say.find(s => s.id === a.id); if (s && this.once('dream' + a.id, 6)) this.say([{ who: i, t: s.line, far: 1 }]); } break;
      case 'pick': { const s = this.loose.find(s => s.id === a.id && !s.got); if (!s || !free || dist2(p.x, p.z, s.x, s.z) > 2.4) break; s.got = true; this.lastFind = this.T; let who = p; const h = p.arm && this.helper(p); if (h) who = h; else if (p.arm) p.light = false; s.by = who.i; who.sticks++; this.ev({ t: 'pick', i, by: who.i, id: s.id, forceDark: p.arm && !h ? 1 : 0 }); this.say(this.loose.every(s => s.got) ? 'pickall' : 'pick'); break; }
      case 'boxin': { if (this.ph !== 'night2' || !free || dist2(p.x, p.z, 0, -32) > 3.4) break; let n = 0; for (const q of this.P) if (q === p || (!q.human && q.sticks)) { n += q.sticks; q.sticks = 0; } if (n) { this.loose.forEach(s => { if (s.got && (s.by === i || !this.P[s.by]?.human)) s.by = -1; }); this.box.tray += n; this.ev({ t: 'deposit', n }); } break; }
      case 'place': this.tryPlace(p, a.s, a.d); break;
      case 'ring': if ((p.state === 'eyes' || p.taken) && !this.lost && this.ph === 'night2') { const N = this.D.rules.night2; if ((this.bellCd[i] || 0) > this.T || !W.map.bells[a.id]) break; this.bellCd[i] = this.T + N.bellCool; this.ring(a.id); this.addPain(N.bellPain); } break;
      case 'hold': if ((p.state === 'eyes' || p.taken) && !this.lost && this.ph === 'night2') { const N = this.D.rules.night2; if ((this.holdCd || 0) > this.T || !this.M.on) break; this.holdCd = this.T + N.holdCool; this.M.hold(N.holdTime); this.addPain(N.holdPain); } break;
      case 'seen': if (!p.seen && this.ph === 'night2') p.seen = true; break; // 누구에게도 알리지 않는다
    }
  }
  canClimb(p) { if (Math.abs(p.x) > 5.2) return false; if (this.ph === 'approach' || this.ph === 'box' || this.ph === 'peek') return false; if (this.ph === 'fence' || this.ph === 'trail') return p.side === 'out'; if (this.ph === 'chase1') return p.side === 'in'; if (this.ph === 'night2') return true; return false; }
  tryPlace(p, s, d) { const B = this.box; if (this.ph !== 'night2' || this.lost || this.restored || p.state !== 'free' || dist2(p.x, p.z, 0, -32) > 3.6 || !(s >= 0 && s < 6) || B.slots[s] || B.tray < 1) return;
    if (this.layout[s] === d) { B.slots[s] = 1 + d; B.tray--; B.last = -1; this.ev({ t: 'set', s, d, i: p.i }); if (B.slots.every(v => v)) { this.restored = true; this.holds = 0; } return; }
    B.wrong++; B.last = s; this.ev({ t: 'wrong', s, d, n: B.wrong, i: p.i }); this.ev({ t: 'bell', x: 0, z: -34, id: -1 }); this.M.hear(0, -31, 200, 'box'); if (B.wrong === 1 || B.wrong % 3 === 0) this.say('wrong', { now: true });
    const st = this.D.story; if (B.wrong === 2) { if (this.P[this.B].human) this.ev({ t: 'flash', to: this.B, l: this.layout }); else this.say('hint2', { x: { N: st.slots[s], D: st.dirs[this.layout[s]] } }); } else if (B.wrong === 3) this.ev({ t: 'glow', s, d: this.layout[s] }); else if (B.wrong >= 4) B.always = true; }
  // 사람이 나가면 AI가 잇는다
  leave(i) { const p = this.P[i]; if (!p.human) return; p.human = false; p.id = null; p.skip = true; p.light = false; this.ev({ t: 'left', i, name: p.name }); if (p.state === 'grabbed') this.free(p); if (p.state === 'taken') p.hidden = true; if (this.B >= 0) this.setB(this.B, true); if (this.ph === 'chase1' && this.snagged !== i) this.F[i].go(p.side === 'out' ? 0 : 1.2, p.side === 'out' ? 34 : 21, true); else this.F[i].follow(); if (this.ph === 'box' && this.sub === 'touch' && this.B < 0) this.touch(i); if (this.ph === 'night2' && i !== this.B && !this.P.some(q => q.human && q.i !== this.B && !q.taken)) { p.state = 'free'; } }
  snapshot() { const r = v => Math.round(v * 100) / 100; return { T: r(this.T), ph: this.ph, sub: this.sub, g: this.goal, B: this.B, si: this.silent ? 1 : 0, sn: this.snagged ?? -1, pl: r(this.pull || 0),
    p: this.P.map(p => [r(p.x), r(p.z), r(p.yaw), r(p.pitch), r(p.spd), p.light ? 1 : 0, p.side, p.state, p.climb ? r(p.climb.k) : -1, p.arm, p.sticks, p.tele, p.human ? 1 : 0, p.hidden || p.taken ? 1 : 0, p.taken ? 1 : 0, r(p.mash)]),
    m: this.M.snap(), b: { o: this.box.open ? 1 : 0, s: this.box.slots, t: this.box.tray, w: this.box.wrong, l: this.box.last, a: this.box.always ? 1 : 0, ...(this.box.always ? { h: this.layout } : {}), x: this.box.spill ? 1 : 0 }, st: this.loose.map(s => [s.id, r(s.x), r(s.z), s.got ? 1 : 0]), pn: r(this.pain), lo: this.lost ? 1 : 0, c2: this.chase2 ? 1 : 0, ga: this.g?.st || '', ex: this.exit ? 1 : 0, lm: this.w.map.landmarks.map(l => (this.empty[l.id] || 0) * 2 + (this.ck[l.id] ? 1 : 0)), hc: r(Math.max(0, (this.holdCd || 0) - this.T)), bc: this.P.map(p => r(Math.max(0, (this.bellCd[p.i] || 0) - this.T))) }; }
  static P(a) { return { x: a[0], z: a[1], yaw: a[2], pitch: a[3], spd: a[4], light: !!a[5], side: a[6], state: a[7], ck: a[8], arm: a[9], sticks: a[10], tele: a[11], human: !!a[12], hidden: !!a[13], taken: !!a[14], mash: a[15] }; }
}
