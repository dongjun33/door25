// 파티 연결. 공개 중계(MQTT)로 서로를 찾고, 기기끼리 바로(WebRTC) 잇는다. 안 되면 암호화한 채 중계로 주고받는다.
import { Mqtt } from './mqtt.js'; import { LocalHost } from './session.js'; import { Sim } from '../sim/sim.js';
export const VER = 'kk3', AB = 'ACDEFHJKMNPRTWXY3479'; // 0·O, 1·I·L, 2·Z, 5·S, 6·G, 8·B, U·V는 뺐다
export const mkCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => AB[b % AB.length]).join('');
export const fixCode = s => (s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
const Qs = new URLSearchParams(location.search); // 시험할 때만 다른 중계를 쓴다: ?mq=ws://…&norelay=1&nortc=1
const BROKERS = Qs.get('mq') ? Qs.get('mq').split(',') : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }];
const te = new TextEncoder(), td = new TextDecoder(), rid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => (b % 36).toString(36)).join(''), wait = ms => new Promise(r => setTimeout(r, ms));
export const WHY = { rtc: '이 브라우저는 파티에 필요한 연결을 지원하지 않습니다.', secure: '보안 연결(https)이 아니라서 파티를 열 수 없습니다.', broker: '연결을 도와주는 공개 중계 서버에 닿지 못했습니다. 회사·학교 와이파이나 일부 통신망은 이 연결을 막습니다. 다른 와이파이나 휴대폰 데이터로 바꿔 보세요.', none: '그 코드로 열린 방을 찾지 못했습니다. 코드가 맞는지, 방장의 화면이 켜져 있는지 확인해 주세요. 그래도 안 되면 둘 다 새로고침해 주세요.', full: '방이 가득 찼습니다. 세 명까지 할 수 있습니다.', started: '이미 시작한 방입니다. 시작한 뒤에는 들어갈 수 없습니다.', ver: '게임 버전이 서로 다릅니다. 두 사람 모두 새로고침한 뒤 다시 해 주세요.', lost: '방장과 연결이 끊겼습니다.', bye: '방장이 나갔습니다.', kicked: '방이 닫혔습니다.' };
// ── 우편함: 코드에서 주제와 열쇠를 만들고, 모든 글은 암호화한다 ──
class Post {
  constructor(code, id, on, up) { this.id = id; this.on = on; this.seen = new Map(); this.up = up; this.code = code; }
  async open() { if (!globalThis.crypto?.subtle) throw 'secure'; const h = new Uint8Array(await crypto.subtle.digest('SHA-256', te.encode('kankandara/' + VER + '/' + this.code))); this.top = 'kkndr/' + Array.from(h.slice(0, 10), b => b.toString(16).padStart(2, '0')).join(''); const k = await crypto.subtle.importKey('raw', te.encode(this.code), 'PBKDF2', false, ['deriveKey']); this.key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: h, iterations: 60000, hash: 'SHA-256' }, k, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    this.bs = BROKERS.map(u => new Mqtt(u, { up: b => this.up?.(b), msg: (t, d, b) => this.get(d, b), fail: () => { }, down: () => { } })); this.bs.forEach(b => b.sub(this.top)); for (let i = 0; i < 90; i++) { if (this.bs.some(b => b.ok)) { if (this.bs.every(b => b.ok) || i > 20) return; } await wait(100); } if (!this.bs.some(b => b.ok)) { this.close(); throw 'broker'; } }
  ok() { return this.bs?.some(b => b.ok); } list() { return this.bs.map((b, i) => b.ok ? i : -1).filter(i => i >= 0); }
  async put(o, only) { o.f = this.id; o.k = rid(); const iv = crypto.getRandomValues(new Uint8Array(12)); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, this.key, te.encode(JSON.stringify(o)))); const u = new Uint8Array(12 + c.length); u.set(iv); u.set(c, 12); let n = 0; this.bs.forEach((b, i) => { if ((only === undefined || only === i) && b.pub(this.top, u)) n++; }); if (!n && only !== undefined) this.bs.forEach(b => b.pub(this.top, u)); }
  async get(d, b) { try { const o = JSON.parse(td.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: d.subarray(0, 12) }, this.key, d.subarray(12)))); if (o.f === this.id || o.to && o.to !== this.id) return; const now = Date.now(); if (this.seen.has(o.k)) return; this.seen.set(o.k, now); if (this.seen.size > 900) for (const [k, t] of this.seen) if (now - t > 20000) this.seen.delete(k); this.on(o, this.bs.indexOf(b)); } catch { } }
  close() { this.bs?.forEach(b => b.close()); }
}
// ── 한 사람과의 줄: 꼭 닿아야 하는 것(번호를 매겨 다시 보냄)과 흘려도 되는 것 ──
class Link {
  constructor(post, id, off, on) { this.post = post; this.id = id; this.on = on; this.mode = ''; this.out = []; this.sn = 0; this.rn = 0; this.hold = new Map(); this.last = Date.now(); this.off = off; this.br = undefined; this.ice = []; this.bytes = 0; this.t0 = Date.now(); this.tm = setInterval(() => this.beat(), 250); if (!Qs.has('nortc') && globalThis.RTCPeerConnection) this.rtc(); else setTimeout(() => this.relay(), 50); }
  rtc() { this.pc?.close(); const pc = this.pc = new RTCPeerConnection({ iceServers: ICE }); this.t0 = Date.now(); pc.onicecandidate = e => { if (e.candidate) this.post.put({ t: 'ice', to: this.id, c: e.candidate.toJSON() }); }; pc.onconnectionstatechange = () => { if (this.dead) return; if (pc.connectionState === 'failed') this.relay(); }; const ch = (l, c) => { c.binaryType = 'arraybuffer'; this[l] = c; c.onopen = () => { if (this.r?.readyState === 'open' && this.u?.readyState === 'open') this.set('p2p'); }; c.onmessage = e => this.recv(JSON.parse(e.data)); c.onclose = () => { if (!this.dead && this.mode === 'p2p') this.relay(); }; };
    if (this.off) { ch('r', pc.createDataChannel('r')); ch('u', pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => this.post.put({ t: 'sdp', to: this.id, d: pc.localDescription.toJSON() })).catch(() => this.relay()); } else pc.ondatachannel = e => ch(e.channel.label, e.channel); }
  async sig(o) { const pc = this.pc; if (!pc || this.dead) return; try { if (o.t === 'sdp') { await pc.setRemoteDescription(o.d); for (const c of this.ice.splice(0)) await pc.addIceCandidate(c).catch(() => { }); if (o.d.type === 'offer') { await pc.setLocalDescription(await pc.createAnswer()); this.post.put({ t: 'sdp', to: this.id, d: pc.localDescription.toJSON() }); } } else if (pc.remoteDescription) await pc.addIceCandidate(o.c).catch(() => { }); else this.ice.push(o.c); } catch (e) { console.warn('sig', e); } }
  set(m) { if (this.mode === m) return; this.mode = m; this.on.mode?.(m, this); this.flush(true); }
  relay() { if (this.dead || this.mode === 'relay') return; if (Qs.has('norelay')) return this.on.fail?.(this); this.set('relay'); }
  beat() { if (this.dead) return; const n = Date.now(); if (!this.mode && n - this.t0 > 8000) this.relay(); if (this.out.length && n - (this.fl || 0) > 700) this.flush(); if (n - (this.snd || 0) > 900) this.raw({}); }
  raw(o, u) { if (this.dead || !this.mode) return; this.snd = Date.now(); o.a = this.rn; const p2p = this.mode === 'p2p'; if (p2p) { const c = u ? this.u : this.r; if (c?.readyState !== 'open' || u && c.bufferedAmount > 60000) return; const s = JSON.stringify(o); this.bytes += s.length; c.send(s); } else this.post.put({ t: 'm', to: this.id, m: o }, this.br); }
  send(o) { this.out.push([++this.sn, o]); if (this.mode) this.raw({ r: [[this.sn, o]] }); this.fl = Date.now(); }
  loose(o) { this.raw({ u: o }, true); }
  flush() { if (!this.out.length) return; this.fl = Date.now(); this.raw({ r: this.out.slice(0, 24) }); }
  recv(m) { this.last = Date.now(); if (this.dead) return; if (!this.mode && !this.pc) this.set('relay'); if (m.a !== undefined) while (this.out.length && this.out[0][0] <= m.a) this.out.shift(); if (m.r) { for (const [n, o] of m.r) if (n > this.rn) this.hold.set(n, o); let got = false; while (this.hold.has(this.rn + 1)) { const o = this.hold.get(++this.rn); this.hold.delete(this.rn); got = true; this.on.msg(o, this); } if (got) { clearTimeout(this.ak); this.ak = setTimeout(() => this.raw({}), 60); } } if (m.u) this.on.loose(m.u, this); }
  close() { this.dead = true; clearInterval(this.tm); clearTimeout(this.ak); const pc = this.pc; setTimeout(() => pc?.close(), 300); }
}
// ── 방 ──
export class Room {
  constructor(o) { Object.assign(this, o); this.id = rid(); this.mem = []; this.L = new Map(); this.playing = false; }
  // 방장
  async host() { if (!globalThis.RTCPeerConnection && !globalThis.WebSocket) throw 'rtc'; this.isHost = true; for (let k = 0; k < 4; k++) { this.code = this.fixed || mkCode(); let taken = false; this.post = new Post(this.code, this.id, (o, b) => { if (o.t === 'here' && !this.mem.length) taken = true; else this.sigH(o, b); }); await this.post.open(); await this.post.put({ t: 'who' }); await wait(900); if (!taken || this.fixed) break; this.post.close(); } this.mem = [{ id: this.id, name: this.name, ready: false, mode: 'me' }]; this.tm = setInterval(() => this.care(), 1000); this.upd(); }
  sigH(o, b) { if (o.t === 'who') { this.post.put({ t: 'here', to: o.f, v: VER, n: this.mem.length, p: this.playing }); return; } if (o.t === 'join') { const m = this.mem.find(m => m.id === o.f); if (m) { return; } const no = o.v !== VER ? 'ver' : this.playing ? 'started' : this.mem.length >= 3 ? 'full' : ''; if (no) { this.post.put({ t: 'no', to: o.f, w: no }); return; } const L = new Link(this.post, o.f, true, { mode: (md, l) => { const m = this.mem.find(m => m.id === l.id); if (m) m.mode = md; this.sync(); this.on.mode?.(md, l); }, msg: (q, l) => this.fromG(q, l), loose: (q, l) => this.on.loose?.(q, l.id), fail: l => this.drop(l.id) }); const mine = this.post.list(); L.br = (o.b || []).find(i => mine.includes(i)); this.L.set(o.f, L); this.mem.push({ id: o.f, name: (o.name || '').slice(0, 8), ready: false, mode: '' }); this.post.put({ t: 'yes', to: o.f, br: L.br }); this.sync(); return; } const L = this.L.get(o.f); if (!L) return; if (o.t === 'sdp' || o.t === 'ice') L.sig(o); else if (o.t === 'm') { if (L.mode !== 'relay' && Date.now() - L.last > 2500) L.relay(); L.recv(o.m); } else if (o.t === 'bye') this.drop(o.f); }
  fromG(q, l) { const m = this.mem.find(m => m.id === l.id); if (!m) return; if (q.t === 'set') { if (q.name !== undefined) m.name = String(q.name).slice(0, 8); if (q.ready !== undefined) m.ready = !!q.ready; this.sync(); } else if (q.t === 'bye') this.drop(l.id); else this.on.msg?.(q, l.id); }
  care() { const n = Date.now(); for (const L of [...this.L.values()]) if (n - L.last > (this.playing ? 15000 : 12000)) this.drop(L.id); }
  drop(id) { const L = this.L.get(id); if (!L) return; L.close(); this.L.delete(id); const m = this.mem.find(m => m.id === id); this.mem = this.mem.filter(m => m.id !== id); this.on.left?.(id, m); this.sync(); }
  all(o) { for (const L of this.L.values()) L.send(o); } to(id, o) { this.L.get(id)?.send(o); } looseAll(o) { for (const L of this.L.values()) L.loose(o); }
  // 손님
  async join(code) { this.code = code; this.isHost = false; let no = '', yes = null; this.post = new Post(code, this.id, (o, b) => { if (o.t === 'here') this.hid = o.f; else if (o.t === 'no') no = o.w; else if (o.t === 'yes') { yes = o; this.hid = o.f; } else if (o.f === this.hid) this.sigG(o); }); await this.post.open(); this.up = null; const t0 = Date.now(); while (!yes && !no) { this.post.put({ t: 'join', v: VER, name: this.name, b: this.post.list() }); for (let i = 0; i < 12 && !yes && !no; i++) await wait(100); if (Date.now() - t0 > 11000 && !yes && !no) no = 'none'; if (this.dead) return; } if (no) { this.post.close(); throw no; }
    this.mk(yes.br); this.q0?.forEach(o => this.sigG(o)); this.q0 = null; const t1 = Date.now(); while (!this.H.mode) { await wait(80); if (this.dead) return; if (this.gone || Date.now() - t1 > 25000) { this.close(); throw 'lost'; } } while (!this.mem.length && Date.now() - t1 < 25000) await wait(60); this.tm = setInterval(() => { if (Date.now() - this.H.last > (this.playing ? 18000 : 14000)) this.end('lost'); else this.on.quiet?.(Date.now() - this.H.last); }, 700); }
  mk(br) { this.H = new Link(this.post, this.hid, false, { mode: m => this.on.mode?.(m), msg: q => this.fromH(q), loose: q => this.on.loose?.(q), fail: () => this.end('lost') }); this.H.br = br; }
  sigG(o) { if (!this.H) { (this.q0 ||= []).push(o); return; } if (o.t === 'sdp' || o.t === 'ice') this.H.sig(o); else if (o.t === 'm') { if (this.H.mode !== 'relay' && Date.now() - this.H.last > 2500) this.H.relay(); this.H.recv(o.m); } else if (o.t === 'bye') this.end('bye'); }
  fromH(q) { if (q.t === 'room') { this.mem = q.m; this.on.room?.(); } else if (q.t === 'bye') this.end('bye'); else this.on.msg?.(q); }
  end(w) { if (this.gone) return; this.gone = w; clearInterval(this.tm); this.on.gone?.(w); }
  // 함께
  set(o) { if (this.isHost) { const m = this.mem[0]; Object.assign(m, o); this.sync(); } else { const m = this.mem.find(m => m.id === this.id); if (m) Object.assign(m, o); this.H?.send({ t: 'set', ...o }); this.on.room?.(); } }
  sync() { if (!this.isHost) return; if (!this.playing) this.all({ t: 'room', m: this.mem }); this.upd(); }
  upd() { this.on.room?.(); }
  close() { if (this.dead) return; this.dead = true; clearInterval(this.tm); const bye = { t: 'bye' }; if (this.isHost) this.all(bye); else this.H?.send(bye); this.post?.put?.({ t: 'bye' })?.catch?.(() => { }); setTimeout(() => { this.L.forEach(l => l.close()); this.H?.close(); this.post?.close(); }, 250); }
}
// ── 판 ──
export class NetHost extends LocalHost {
  constructor(D, world, o) { super(D, world, o); this.room = o.room; this.ids = o.ids; this.n = 0; this.rec = null; }
  after() { this.n++; const r = this.room; for (const [id, L] of r.L) { const ev = L.mode === 'relay' ? 4 : 2; if (this.n % ev === 0) L.loose(this.last0()); } }
  last0() { const { P, ...s } = this.last; return s; }
  route(e) { const o = { t: 'e', T: this.last.T, e }; if (e.to === undefined) { this.on(e); this.room.all(o); } else if (e.to === this.me) this.on(e); else { const id = this.ids[e.to]; if (id) this.room.to(id, o); } }
  from(i, q) { if (q.t === 'a') this.sim.act(i, q.a); }
  left(i) { this.sim.leave(i); }
  close() { this.room.close(); }
}
export class NetGuest {
  constructor(room, me, snap) { this.room = room; this.me = me; this.buf = []; this.q = []; this.on = () => { }; this.delay = .16; this.gap = .07; this.host = false; this.recv(snap); this.jt = 0; }
  recv(s) { if (this.last && s.T <= this.last.T) return; s.P = s.p.map(Sim.P); const n = performance.now() / 1000; if (this.lt) { const d = n - this.lt; this.gap += (d - this.gap) * .06; this.jt = Math.max(this.jt * .985, Math.abs(d - this.gap)); this.delay += (Math.min(.6, this.gap * 1.3 + this.jt * .9 + .03) - this.delay) * .05; } this.lt = n; this.buf.push(s); if (this.buf.length > 40) this.buf.shift(); this.last = s; }
  msg(q) { if (q.t === 'e') { if (q.e.t === 'save') this.save = q.e.s; this.q.push(q); } }
  tick() { const t = this.last.T - this.delay * .8; while (this.q.length && (this.q[0].T <= t || this.q.length > 40 || performance.now() / 1000 - (this.lt || 0) > 1)) this.on(this.q.shift().e); }
  input(d) { const n = performance.now(); if (n - (this.is || 0) < (this.room.H.mode === 'relay' ? 100 : 45)) return; this.is = n; d.w = Math.round(d.w * 1000) / 1000; d.p = Math.round(d.p * 1000) / 1000; d.s = Math.round(d.s * 100) / 100; this.room.H.loose(d); }
  act(a) { this.room.H.send({ t: 'a', a }); }
  close() { this.room.close(); }
}
