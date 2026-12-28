// Small Web Audio layer: buses, positional one-shots, crossfaded loops, muffling for closed eyes / water.
export class Audio {
  constructor() { this.buf = {}; this.loops = {}; this.vol = { master: .9, music: .8, voice: 1 }; this.muf = 0; this.wet = 0; }
  start() {
    if (this.c) { this.c.resume(); return; }
    const c = this.c = new (window.AudioContext || window.webkitAudioContext)(); const g = (v, d) => { const n = c.createGain(); n.gain.value = v; n.connect(d); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .22; comp.connect(c.destination);
    this.master = g(this.vol.master, comp); this.lpU = c.createBiquadFilter(); this.lpU.type = 'lowpass'; this.lpU.frequency.value = 20000; this.lpU.connect(this.master);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.lp.Q.value = .4; this.lp.connect(this.lpU);
    this.music = g(this.vol.music, this.lp); this.amb = g(1, this.lp); this.sfx = g(1, this.lpU); this.voice = g(this.vol.voice, this.master); this.dry = g(1, this.master);
    if (c.state === 'suspended') c.resume();
  }
  setVol(k, v) { this.vol[k] = v; if (!this.c) return; const n = { master: this.master, music: this.music, voice: this.voice }[k]; n.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  async load(n) {
    if (this.buf[n]) return this.buf[n];
    return this.buf[n] = (async () => { try { const r = await fetch('a/' + (n.startsWith('v:') ? 'vo/' + n.slice(2) : 'snd/' + n) + '.mp3'); return await this.c.decodeAudioData(await r.arrayBuffer()); } catch (e) { console.warn('audio', n, e.message); return null; } })();
  }
  pre(l) { return Promise.all(l.map(n => this.load(n))); }
  listener(p, f) {
    if (!this.c) return; const l = this.c.listener, t = this.c.currentTime;
    if (l.positionX) { l.positionX.setTargetAtTime(p.x, t, .02); l.positionY.setTargetAtTime(p.y, t, .02); l.positionZ.setTargetAtTime(p.z, t, .02); l.forwardX.setTargetAtTime(f.x, t, .02); l.forwardY.setTargetAtTime(f.y, t, .02); l.forwardZ.setTargetAtTime(f.z, t, .02); l.upY.value = 1; }
    else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }
  pan(p, o = {}) { const n = this.c.createPanner(); n.panningModel = 'HRTF'; n.distanceModel = 'inverse'; n.refDistance = o.ref || 1.6; n.rolloffFactor = o.roll || 1.15; n.maxDistance = 80; this.move(n, p); return n; }
  move(n, p) { if (n.positionX) { const t = this.c.currentTime; n.positionX.setTargetAtTime(p.x, t, .03); n.positionY.setTargetAtTime(p.y, t, .03); n.positionZ.setTargetAtTime(p.z, t, .03); } else n.setPosition(p.x, p.y, p.z); }
  // play once; o:{v,rate,pos,bus,ref,delay}; returns {end:Promise,stop,panner}
  play(n, o = {}) {
    const H = { stop() { H.dead = 1; H.src && H.src.stop(); } }; H.end = (async () => {
      if (!this.c) return; const b = await this.load(n); if (!b || H.dead) return; const c = this.c, s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1; const g = c.createGain(); g.gain.value = o.v ?? 1; s.connect(g);
      const bus = this[o.bus || (n.startsWith('v:') ? 'voice' : 'sfx')]; if (o.pos) { H.panner = this.pan(o.pos, o); g.connect(H.panner); H.panner.connect(bus); } else g.connect(bus);
      H.src = s; s.start(c.currentTime + (o.delay || 0)); await new Promise(r => { s.onended = r; });
    })(); return H;
  }
  // looping bed with fades
  loop(k, n, v = 1, o = {}) {
    if (!this.c) return; const cur = this.loops[k]; if (cur && cur.n === n) { cur.g.gain.setTargetAtTime(v, this.c.currentTime, o.fade || .8); cur.v = v; return cur; } if (cur) this.stop(k, o.fade || 1.2); if (!n) return;
    const c = this.c, g = c.createGain(); g.gain.value = 0; const L = this.loops[k] = { n, g, v };
    if (o.pos) { L.panner = this.pan(o.pos, o); g.connect(L.panner); L.panner.connect(this[o.bus || 'sfx']); } else g.connect(this[o.bus || 'amb']);
    this.load(n).then(b => { if (!b || L.dead) return; const s = L.src = c.createBufferSource(); s.buffer = b; s.loop = true; s.playbackRate.value = o.rate || 1; s.connect(g); s.start(); g.gain.setTargetAtTime(L.v, c.currentTime, o.fade || .8); }); return L;
  }
  stop(k, f = 1.2) { const L = this.loops[k]; if (!L) return; delete this.loops[k]; L.dead = 1; L.g.gain.cancelScheduledValues(this.c.currentTime); L.g.gain.setTargetAtTime(0, this.c.currentTime, f / 3); if (L.src) L.src.stop(this.c.currentTime + f * 1.6); }
  stopAll(f = 1.2, keep = []) { for (const k in this.loops) if (!keep.includes(k)) this.stop(k, f); }
  muffle(closed, under) { if (!this.c) return; const t = this.c.currentTime; this.lp.frequency.setTargetAtTime(closed ? 620 : 20000, t, closed ? .12 : .18); this.lpU.frequency.setTargetAtTime(under ? 480 : 20000, t, .08); }
}
