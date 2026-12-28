// 소리: 전부 직접 합성한 음원 + 공간 음향
const NAMES = 'amb_house amb_dread wind chase wood0 wood1 wood2 wood3 paper0 paper1 paper2 paper3 bare0 bare1 bare2 creak0 creak1 creak2 creak3 door_open door_slide door_shut knock latch chime brass bigbell ring tick heart match blow power buzz paper_s cloth clink drawer static sting1 sting2 boom riser breath moan1 scream lullaby lullaby_low ending title w_aga w_cold w_open w_mother w_name w_here tel1a tel1b tel1c tel2a tel2b tel2c'.split(' ');
export class Sound {
  constructor() { this.raw = {}; this.buf = {}; this.loops = {}; this.live = {}; this.vol = 1; this.all = new Set(); }
  async load(base, tick) { this.loops = await fetch(base + 'loops.json').then(r => r.json()); await Promise.all(NAMES.map(n => fetch(base + 'snd/' + n + '.mp3').then(r => r.arrayBuffer()).then(b => { this.raw[n] = b; tick(); }).catch(() => tick()))); }
  async unlock() {
    if (this.ctx) { this.ctx.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.ctx = new C({ latencyHint: 'interactive' }); c.resume();
    this.master = c.createGain(); this.master.gain.value = this.vol; this.duck = c.createBiquadFilter(); this.duck.type = 'lowpass'; this.duck.frequency.value = 20000; const k = c.createDynamicsCompressor(); k.threshold.value = -12; k.ratio.value = 5; this.master.connect(this.duck).connect(k).connect(c.destination);
    await Promise.race([new Promise(r => setTimeout(r, 7000)), Promise.all(Object.keys(this.raw).map(async n => { try { this.buf[n] = await c.decodeAudioData(this.raw[n]); } catch (e) { console.warn('sound', n); } }))]);
  }
  setVol(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  muffle(on) { if (this.ctx) this.duck.frequency.setTargetAtTime(on ? 520 : 20000, this.ctx.currentTime, .25); }
  play(n, { vol = 1, rate = 1, pos = null, loop = false, delay = 0, ref = 1.3, roll = 1.5 } = {}) {
    const c = this.ctx, b = this.buf[n]; if (!c || !b) return { stop() { }, fade() { }, set() { }, move() { }, rate() { } }; const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); let p = null;
    if (pos) { p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = ref; p.rolloffFactor = roll; this.place(p, pos); g.connect(p).connect(this.master); } else g.connect(this.master);
    if (loop) { s.loop = true; if (this.loops[n]) { s.loopStart = .12; s.loopEnd = .12 + this.loops[n]; } } s.start(c.currentTime + delay, loop ? .12 : 0); const h = { n, stop: (t = .05) => { try { g.gain.setTargetAtTime(0, c.currentTime, t / 3); s.stop(c.currentTime + t * 2); } catch (e) { } this.all.delete(h); }, fade: (v, t = 1) => g.gain.setTargetAtTime(v, c.currentTime, t / 3), move: q => p && this.place(p, q), rate: r => s.playbackRate.setTargetAtTime(r, c.currentTime, .1) }; this.all.add(h); s.onended = () => this.all.delete(h); return h;
  }
  place(p, v) { if (p.positionX) { p.positionX.value = v.x; p.positionY.value = v.y; p.positionZ.value = v.z; } else p.setPosition(v.x, v.y, v.z); }
  loop(key, n, o) { this.live[key]?.stop(.6); return this.live[key] = this.play(n, { ...o, loop: true }); }
  end(key, t = 1) { this.live[key]?.stop(t); delete this.live[key]; }
  stopAll(t = .4) { for (const h of [...this.all]) h.stop(t); this.live = {}; }
  listen(cam, f) { const c = this.ctx; if (!c) return; const l = c.listener, p = cam.position; if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y; l.positionZ.value = p.z; l.forwardX.value = f.x; l.forwardY.value = f.y; l.forwardZ.value = f.z; l.upX.value = 0; l.upY.value = 1; l.upZ.value = 0; } else { l.setPosition(p.x, p.y, p.z); l.setOrientation(f.x, f.y, f.z, 0, 1, 0); } }
}
export const SOUND_COUNT = NAMES.length;
