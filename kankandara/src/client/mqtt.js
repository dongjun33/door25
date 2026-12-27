// 아주 작은 MQTT 3.1.1 클라이언트(QoS 0). 공개 중계 서버에 웹소켓으로 붙는다. 계정이 필요 없다.
const te = new TextEncoder(), td = new TextDecoder();
const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
const pkt = (h, body) => { const l = []; let n = body.length; do { let b = n % 128; n = n / 128 | 0; if (n) b |= 128; l.push(b); } while (n); const o = new Uint8Array(1 + l.length + body.length); o[0] = h; o.set(l, 1); o.set(body, 1 + l.length); return o; };
export class Mqtt {
  constructor(url, on) { this.url = url; this.on = on; this.subs = new Set(); this.ok = false; this.dead = false; this.tries = 0; this.pid = 1; this.buf = new Uint8Array(0); this.open(); }
  open() { if (this.dead) return; let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return this.lost(); } ws.binaryType = 'arraybuffer'; clearTimeout(this.to); this.to = setTimeout(() => { if (!this.ok) try { ws.close(); } catch { } }, 8000);
    ws.onopen = () => { const id = 'k' + Array.from(crypto.getRandomValues(new Uint8Array(9)), b => (b % 36).toString(36)).join(''); ws.send(pkt(0x10, [...str('MQTT'), 4, 2, 0, 45, ...str(id)])); };
    ws.onmessage = e => this.data(new Uint8Array(e.data)); ws.onclose = () => { if (ws === this.ws) this.lost(); }; ws.onerror = () => { }; }
  lost() { const was = this.ok; this.ok = false; clearInterval(this.pi); clearTimeout(this.to); this.buf = new Uint8Array(0); if (this.dead) return; this.tries++; if (was) this.on.down?.(this); else this.on.fail?.(this); this.rt = setTimeout(() => this.open(), Math.min(15000, 900 * 2 ** Math.min(5, this.tries))); }
  data(d) { if (this.buf.length) { const n = new Uint8Array(this.buf.length + d.length); n.set(this.buf); n.set(d, this.buf.length); d = n; } let p = 0; while (p < d.length) { let q = p + 1, len = 0, m = 1, b; do { if (q >= d.length) { this.buf = d.slice(p); return; } b = d[q++]; len += (b & 127) * m; m *= 128; } while (b & 128); if (q + len > d.length) { this.buf = d.slice(p); return; } this.packet(d[p], d.subarray(q, q + len)); p = q + len; } this.buf = new Uint8Array(0); }
  packet(h, b) { const t = h >> 4; if (t === 2) { if (b[1] === 0) { this.ok = true; this.tries = 0; clearTimeout(this.to); clearInterval(this.pi); this.pi = setInterval(() => this.raw(pkt(0xc0, [])), 25000); for (const s of this.subs) this._sub(s); this.on.up?.(this); } else this.ws.close(); } else if (t === 3) { const n = b[0] << 8 | b[1], top = td.decode(b.subarray(2, 2 + n)); let q = 2 + n; if (h & 6) q += 2; this.on.msg(top, b.slice(q), this); } }
  raw(u) { if (this.ws?.readyState === 1) { this.ws.send(u); return true; } return false; }
  _sub(s) { this.pid = this.pid % 65000 + 1; this.raw(pkt(0x82, [this.pid >> 8, this.pid & 255, ...str(s), 0])); }
  sub(s) { this.subs.add(s); if (this.ok) this._sub(s); }
  pub(top, u8) { if (!this.ok) return false; const t = str(top), b = new Uint8Array(t.length + u8.length); b.set(t); b.set(u8, t.length); return this.raw(pkt(0x30, b)); }
  close() { this.dead = true; this.ok = false; clearInterval(this.pi); clearTimeout(this.to); clearTimeout(this.rt); try { this.raw(pkt(0xe0, [])); this.ws.close(); } catch { } }
}
