// Asset download: a few packed chunks, three at a time, with retries, a stall timeout and byte progress.
const buf = new Map(); let idx = null;
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function once(u, onBytes) {
  const c = new AbortController(); let t; const arm = () => { clearTimeout(t); t = setTimeout(() => c.abort(), 25000); }; arm();
  try {
    const q = await fetch(u, {signal: c.signal}); if (!q.ok) { const e = new Error('' + q.status); e.after = +q.headers.get('retry-after') || 0; throw e; }
    if (!q.body?.getReader) { const s = await q.text(); onBytes(s.length); return s; }
    const rd = q.body.getReader(), td = new TextDecoder(), out = []; for (;;) { const {done, value} = await rd.read(); if (done) break; arm(); onBytes(value.length); out.push(td.decode(value, {stream: true})); }
    return out.join('');
  } finally { clearTimeout(t); }
}
async function get(u, onBytes = () => {}) {
  for (let n = 0; ; n++) { let got = 0; try { return JSON.parse(await once(u, b => { got += b; onBytes(b); })); } catch (e) { onBytes(-got); if (n >= 5) { const x = new Error(`${u} (${e.name === 'AbortError' ? '응답 없음' : e.message})`); throw x; } await sleep(Math.max((e.after || 0) * 1000, 500 * 2 ** n + Math.random() * 400)); } }
}
function bytes(s) { if (Uint8Array.fromBase64) return Uint8Array.fromBase64(s); const t = atob(s), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); return b; }
// Safe to call again after a failure: finished chunks are kept.
export async function download(names, progress) {
  idx ||= await get('p/index.json'); const jobs = []; let total = 0, now = 0;
  for (const n of names) { const p = idx[n]; p.buf ||= new Uint8Array(p.size); p.ok ||= []; p.parts.forEach((len, i) => { total += len; if (p.ok[i]) now += len; else jobs.push([n, i]); }); }
  progress(now, total); let err = null;
  await Promise.all([0, 1, 2].map(async () => { while (jobs.length && !err) { const [n, i] = jobs.shift(), p = idx[n]; try { const j = await get(`p/${n}${i}.json`, b => { now += b; progress(now, total); }); p.buf.set(bytes(j.d), i * p.chunk); p.ok[i] = 1; } catch (e) { err = e; } } }));
  if (err) throw err;
  for (const n of names) { for (const k in idx[n].files) buf.set(k, [n, ...idx[n].files[k]]); }
}
export function data(k) { const f = buf.get(k); if (!f) throw new Error('없는 파일: ' + k); return idx[f[0]].buf.slice(f[1], f[1] + f[2]); }
export const json = k => JSON.parse(new TextDecoder().decode(data(k)));
export const sounds = () => [...buf.keys()].filter(k => k.endsWith('.mp3'));
export function image(k) { return new Promise((ok, no) => { const u = URL.createObjectURL(new Blob([data(k)], {type: k.endsWith('png') ? 'image/png' : 'image/webp'})), i = new Image(); i.onload = () => { URL.revokeObjectURL(u); ok(i); }; i.onerror = () => no(new Error('그림을 열 수 없음: ' + k)); i.src = u; }); }
// Frees the packs once the game is built; the files in `keep` stay readable.
export function release(keep) { const k = keep.map(n => [n, data(n)]); buf.clear(); for (const n in idx) idx[n].buf = null; let o = 0; const all = new Uint8Array(k.reduce((s, q) => s + q[1].length, 0)); idx.kept = {buf: all, files: {}}; for (const [n, b] of k) { all.set(b, o); buf.set(n, ['kept', o, b.length]); o += b.length; } }
