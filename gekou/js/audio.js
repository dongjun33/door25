// 공간 음향 + 방송 멜로디(드보르작 '신세계로부터' 라르고, 1893) 합성
export const SND = 'crickets drone1 drone2 drone3 w1 w2 w3 w4 c1 c2 c3 g1 g2 slide locked unlock lockerO lockerC slam creak creak2 chain chain2 metal heart breath gbreath pant hum high scream1 scream2 jump hit1 hit2 hit3 hit4 hit5 static tapeO tapeC tick click buzz spark coin key paper rip kids thunder'.split(' ');
export class Sound {
  constructor() { this.raw = {}; this.buf = {}; this.loops = {}; this.vol = 1; this.on = false; }
  add(n, buf) { this.raw[n] = buf; }
  async start() {
    if (this.on) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.on = true; c.resume();
    this.out = c.createGain(); this.out.gain.value = this.vol; const cp = c.createDynamicsCompressor(); cp.threshold.value = -10; cp.ratio.value = 5; cp.attack.value = .004; cp.release.value = .22; this.out.connect(cp); cp.connect(c.destination);
    this.dry = c.createGain(); this.dry.connect(this.out); this.wet = c.createGain(); this.wet.gain.value = .55; const cv = c.createConvolver(); cv.buffer = this.ir(2.6, 2.6); this.wet.connect(cv); cv.connect(this.out); this.mus = c.createGain(); this.mus.connect(this.out);
    for (const n in this.raw) c.decodeAudioData(this.raw[n].slice(0)).then(b => this.buf[n] = b).catch(() => { });
  }
  ir(d, p) { const c = this.c, n = c.sampleRate * d | 0, b = c.createBuffer(2, n, c.sampleRate); for (let k = 0; k < 2; k++) { const a = b.getChannelData(k); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * (.75 - .6 * t); a[i] = l * Math.pow(1 - t, p) * (i < 900 ? i / 900 : 1); } } return b; }
  setVol(v) { this.vol = v; if (this.on) this.out.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  listener(p, f) { if (!this.on) return; const l = this.c.listener, t = this.c.currentTime; if (l.positionX) { l.positionX.setTargetAtTime(p.x, t, .02); l.positionY.setTargetAtTime(p.y, t, .02); l.positionZ.setTargetAtTime(p.z, t, .02); l.forwardX.setTargetAtTime(f.x, t, .02); l.forwardY.setTargetAtTime(f.y, t, .02); l.forwardZ.setTargetAtTime(f.z, t, .02); l.upY.value = 1; l.upX.value = l.upZ.value = 0; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  /* one shot. o:{v,rate,pos,wet,lp,delay} */
  play(n, o = {}) {
    if (!this.on || !this.buf[n]) return null; const c = this.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buf[n]; s.playbackRate.value = o.rate || 1; g.gain.value = o.v ?? 1; s.loop = !!o.loop; let e = g; s.connect(g);
    const h = { s, g, stop: (t = .1) => { try { g.gain.setTargetAtTime(0, c.currentTime, t / 3); s.stop(c.currentTime + t * 2); } catch (e) { } } };
    if (o.lp) { const f = h.f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; e.connect(f); e = f; }
    if (o.pos) { const p = h.p = c.createPanner(); p.panningModel = this.cheap ? 'equalpower' : 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 1.4; p.rolloffFactor = o.roll || 1.25; p.maxDistance = 60; this.move(h, o.pos); e.connect(p); e = p; }
    e.connect(this.dry); const w = c.createGain(); w.gain.value = o.wet ?? .5; e.connect(w); w.connect(this.wet); s.start(c.currentTime + (o.delay || 0), o.off || 0); return h;
  }
  move(h, p) { if (!h || !h.p) return; const q = h.p; if (q.positionX) { const t = this.c.currentTime; q.positionX.setTargetAtTime(p.x, t, .03); q.positionY.setTargetAtTime(p.y, t, .03); q.positionZ.setTargetAtTime(p.z, t, .03); } else q.setPosition(p.x, p.y, p.z); }
  loop(id, n, o = {}) { if (!this.on) return null; let h = this.loops[id]; if (!h) { if (!this.buf[n]) return null; h = this.loops[id] = this.play(n, { ...o, loop: true, v: 0 }); } return h; }
  gain(id, v, t = .4) { const h = this.loops[id]; if (h) h.g.gain.setTargetAtTime(v, this.c.currentTime, t); }
  /* synthesized door rail rumble */
  rail(pos, d = .55, v = .5) { if (!this.on) return; const c = this.c, n = c.sampleRate * d | 0, b = c.createBuffer(1, n, c.sampleRate), a = b.getChannelData(0); let l = 0, m = 0; for (let i = 0; i < n; i++) { const t = i / n; l += ((Math.random() * 2 - 1) - l) * .05; m += ((Math.random() * 2 - 1) - m) * .4; const r = Math.pow(Math.abs(Math.sin(t * d * 62)), 6); a[i] = (l * 3.2 + m * .16 * r) * Math.min(1, t * 9) * (t > .93 ? 1 - (t - .93) / .07 : 1); } this.buf._r = b; this.play('_r', { v, pos, wet: .5, rate: .9 + Math.random() * .2 }); this.play('slide', { v: .25, pos, delay: d - .08, wet: .5 }); }
  tone(f, t, d, v, type = 'sine', dest) { const c = this.c, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0004, t + d); o.connect(g); g.connect(dest || this.mus); o.start(t); o.stop(t + d + .05); return o; }
  heartbeat(v) { this.play('heart', { v, wet: .1 }); }
  /* going-home chime through old school speakers. returns duration */
  goHome(positions) {
    if (!this.on) return 40; const c = this.c, t0 = c.currentTime + .3, bus = c.createGain(); bus.gain.value = 1.0; const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3300; const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1500; pk.gain.value = 5; bus.connect(hp); hp.connect(pk); pk.connect(lp); lp.connect(this.dry); const w = c.createGain(); w.gain.value = 1.5; lp.connect(w); w.connect(this.wet); this.homeBus = bus;
    const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = .55; lg.gain.value = 5; lfo.connect(lg); lfo.start(t0); lfo.stop(t0 + 60);
    const N = { C: 60, D: 62, E: 64, G: 67, A: 69, B: 71, c: 72, d: 74, e: 76 }, q = .98, S = [['E', 1.5], ['G', .5], ['G', 2], ['E', 1.5], ['D', .5], ['C', 2], ['D', 1], ['E', 1], ['G', 1], ['E', 1], ['D', 4], ['E', 1.5], ['G', .5], ['G', 2], ['E', 1.5], ['D', .5], ['C', 2], ['D', 1], ['E', 1], ['D', 1], ['C', 1], ['C', 4], ['A', 1], ['c', 1], ['c', 2], ['B', 1], ['G', 1], ['A', 2], ['A', 1], ['c', 1], ['B', 1], ['G', 1], ['A', 4], ['E', 1.5], ['G', .5], ['G', 2], ['E', 1.5], ['D', .5], ['C', 2], ['D', 1.2], ['E', 1.3], ['D', 1.5], ['C', 1.6], ['C', 5]];
    const H = { 0: 'CEG', 4: 'CEG', 8: 'GBd', 12: 'GBd', 16: 'CEG', 20: 'CEG', 24: 'GBd', 28: 'CEG', 32: 'ACE', 36: 'EGB', 40: 'ACE', 44: 'ACE', 48: 'CEG', 52: 'CEG', 56: 'GBd', 60: 'CEG' }; let t = 0; const F = m => 440 * Math.pow(2, (m - 69 + 1) / 12);
    for (const k in H) for (const n of H[k]) { const o = this.tone(F(N[n] - 12), t0 + k * q, 4.4, .05, 'triangle', bus); lg.connect(o.detune); }
    for (const [n, d] of S) { const f = F(N[n]), T = t0 + t * q; for (const [m, v, l] of [[1, .30, 1], [2.0, .085, .7], [3.01, .05, .45], [5.43, .022, .22]]) { const o = this.tone(f * m, T, (1.5 + d * .8) * l, v, 'sine', bus); lg.connect(o.detune); } t += d; } return t * q + 1;
  }
}
