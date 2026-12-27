// 소리: 지연 디코드 + 공간음향 + 존별 잔향 + 끊김 없는 루프
export class Audio {
  constructor(raw) { this.raw = raw; this.buf = {}; this.loops = {}; this.vol = 1; this.ready = false; }
  start() {
    if (this.ready) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(); this.ready = true;
    this.master = c.createGain(); this.master.gain.value = this.vol; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 3.5; comp.attack.value = .004; comp.release.value = .22; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 20000; this.master.connect(this.lp).connect(comp).connect(c.destination);
    this.rev = c.createConvolver(); this.revG = c.createGain(); this.revG.gain.value = .5; this.rev.connect(this.revG).connect(this.master); this.room('small'); c.resume();
  }
  setVol(v) { this.vol = v; if (this.ready) this.master.gain.setTargetAtTime(v, this.c.currentTime, .05); }
  room(k) { if (!this.ready) return; const [t, lp, g] = { small: [.5, 5000, .35], cor: [1.5, 2600, .55], aca: [1.7, 3400, .5], bath: [3.6, 4200, .85], home: [.35, 3200, .25], lobby: [1.6, 3600, .5] }[k] || [.6, 4000, .4]; const c = this.c, n = Math.floor(c.sampleRate * t), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { const e = Math.exp(-6.9 * i / n), a = Math.min(1, lp / 9000 * (1 - .6 * i / n)); y += ((Math.random() * 2 - 1) * e - y) * a; d[i] = y; } } this.rev.buffer = b; this.revG.gain.setTargetAtTime(g, c.currentTime, .1); }
  async get(n) { if (this.buf[n]) return this.buf[n]; const r = this.raw[n]; if (!r || !this.ready) return null; return this.buf[n] = new Promise(res => { this.c.decodeAudioData(r.slice(0), b => { this.buf[n] = b; res(b); }, () => res(null)); }); }
  pre(...l) { l.forEach(n => this.get(n)); }
  listener(p, f) { if (!this.ready) return; const l = this.c.listener, t = this.c.currentTime; if (l.positionX) { l.positionX.setTargetAtTime(p.x, t, .02); l.positionY.setTargetAtTime(p.y, t, .02); l.positionZ.setTargetAtTime(p.z, t, .02); l.forwardX.setTargetAtTime(f.x, t, .02); l.forwardY.setTargetAtTime(f.y, t, .02); l.forwardZ.setTargetAtTime(f.z, t, .02); l.upY.value = 1; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
  /** o: vol, rate, pos{x,y,z}, rev, delay, loop, lp, ref, fade */
  play(n, o = {}) {
    const h = { alive: true, stop: (f = .15) => { h.alive = false; h.off?.(f); }, pos: (x, y, z) => { h._p = [x, y, z]; h.mv?.(); }, vol: (v, t = .3) => { h._v = v; h.sv?.(t); }, _v: o.vol ?? 1, _p: o.pos ? [o.pos.x, o.pos.y, o.pos.z] : null, dur: 0 };
    if (!this.ready) return h; (this.act ||= new Set()).add(h); h.done = new Promise(res => { h._res = () => { this.act.delete(h); res(); }; });
    Promise.resolve(this.get(n)).then(b => {
      if (!b || !h.alive) { h._res(); return; } const c = this.c, g = c.createGain(), t = c.currentTime + (o.delay || 0); h.dur = b.duration; let out = g; if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; g.connect(f); out = f; h.lpf = f; }
      let end = out; if (h._p) { const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = o.ref || 1.6; p.rolloffFactor = o.roll || 1.25; p.maxDistance = 80; h.mv = () => { const [x, y, z] = h._p; if (p.positionX) { const q = c.currentTime; p.positionX.setTargetAtTime(x, q, .03); p.positionY.setTargetAtTime(y, q, .03); p.positionZ.setTargetAtTime(z, q, .03); } else p.setPosition(x, y, z); }; if (p.positionX) { p.positionX.value = h._p[0]; p.positionY.value = h._p[1]; p.positionZ.value = h._p[2]; } else p.setPosition(...h._p); out.connect(p); end = p; }
      end.connect(this.master); if (o.rev) { const s = c.createGain(); s.gain.value = o.rev; end.connect(s).connect(this.rev); } g.gain.value = 0; g.gain.setValueAtTime(o.fade ? 0 : h._v, t); if (o.fade) g.gain.linearRampToValueAtTime(h._v, t + o.fade); h.sv = tt => { g.gain.cancelScheduledValues(c.currentTime); g.gain.setTargetAtTime(h._v, c.currentTime, tt / 3); };
      const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = o.rate || 1; h.src = s; if (o.loop) { s.loop = true; s.loopStart = .25; const L = this.L?.[n] || Math.round((b.duration - 1.03) * 1000) / 1000; s.loopEnd = s.loopStart + Math.max(.2, h.L = L); s.start(t, .25 + Math.random() * L * (o.rnd ? 1 : 0)); } else { s.start(t); s.onended = () => { h.alive = false; h._res(); g.disconnect(); }; }
      s.connect(g); h.off = f => { const q = c.currentTime; g.gain.cancelScheduledValues(q); g.gain.setTargetAtTime(0, q, f / 3); setTimeout(() => { try { s.stop(); } catch { } g.disconnect(); h._res(); }, f * 1000 + 120); };
    }); return h;
  }
  /** 이름표 붙은 배경 루프: 같은 이름이면 볼륨만, null 이면 페이드아웃 */
  bed(k, n, vol = 1, f = 2.5, o = {}) { const cur = this.loops[k]; if (cur && cur.n === n) { cur.h.vol(vol, f); return cur.h; } if (cur) cur.h.stop(f); if (!n) { delete this.loops[k]; return null; } const h = this.play(n, { loop: 1, vol, fade: f, rnd: 1, ...o }); this.loops[k] = { n, h }; return h; }
  stopBeds(f = 1.5) { for (const k in this.loops) { this.loops[k].h.stop(f); delete this.loops[k]; } }
  killAll(f = .3) { this.act?.forEach(h => h.stop(f)); this.act?.clear(); this.loops = {}; }
  muffle(on, t = .3) { if (this.ready) this.lp.frequency.setTargetAtTime(on ? 420 : 20000, this.c.currentTime, t); }
}
