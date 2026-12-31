// 웹판의 무대(Stage)를 그대로 만들어 보고, 놓인 자리와 밧줄·방울·종이의 형태를 JSON으로 꺼낸다.
// 쓰는 법: 웹판 폴더를 http로 띄운 뒤  node dump_stage.cjs http://127.0.0.1:8123/kankandara/ 출력.json
const { chromium } = require('playwright'); const [base, out] = process.argv.slice(2);
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); const p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => console.log('PAGEERR', e.stack.slice(0, 400)));
  await p.goto(base + 'tools/test/view.html'); await p.waitForFunction(() => window.ready, null, { timeout: 120000 }); await p.evaluate(() => window.shoot('q=0&m=night1&x=0&z=30&n=1'));
  const d = await p.evaluate(() => {
    const { S, F, w } = window.X, r = (v, n = 4) => +v.toFixed(n), A = a => Array.from(a, v => r(v));
    const geo = m => { const g = m.geometry, o = { p: A(g.attributes.position.array), n: A(g.attributes.normal.array), uv: A(g.attributes.uv.array), i: Array.from(g.index.array) }; const u = m.material.uniforms?.uRep?.value; if (u) o.rep = [u.x, u.y, u.z, u.w]; return o; };
    const M = e => A(e.elements), res = {};
    res.segs = S.segs.map(s => ({ m: M(s.m), v: s.v }));
    res.bells = Object.fromEntries(S.bl.map((q, i) => [['bell_s', 'bell_m', 'bell_b'][i], q.L.map(e => M(e.m))]));
    res.ropes = S.ropes.map(q => geo(q.m));
    // 이름 있는 물건(기둥, 사당, 표식 등)
    res.place = S.cast.children.filter(c => c.name).map(c => ({ n: c.name, p: A(c.position.toArray()), yaw: r(c.rotation.y), s: A(c.scale.toArray()) }));
    // 금줄(이름 없는 관), 말뚝, 종이
    const inst = o => { const a = []; for (let i = 0; i < o.count; i++) a.push(A(o.instanceMatrix.array.slice(i * 16, i * 16 + 16))); return a; };
    const isShide = o => o.isInstancedMesh && o.geometry.attributes.position.count === 16 && o.geometry.index.count === 24;
    res.sacred = S.cast.children.filter(c => !c.name && c.isMesh && !c.isInstancedMesh && c.geometry.type === 'TubeGeometry').map(geo);
    res.stakes = S.cast.children.filter(c => !c.name && c.isMesh && c.geometry.type === 'CylinderGeometry').map(c => [A(c.position.toArray()), A(c.scale.toArray())]);
    res.shideCast = S.cast.children.filter(isShide).map(inst); res.shideG = S.g.children.filter(isShide).map(inst);
    const sh = S.g.children.find(isShide); res.shide = geo(sh);
    res.leads = S.leadL.map(q => [A(q.p.toArray()), r(q.a), r(q.s), q.own, r(q.gy)]); res.leadStakes = S.lead.children.filter(c => c.geometry?.type === 'CylinderGeometry').map(c => [A(c.position.toArray()), A(c.scale.toArray())]);
    res.exit = { p: A(S.exitP.toArray()), kids: S.exit.children.map(c => ({ n: c.name, p: A(c.position.toArray()), s: A(c.scale.toArray()) })) };
    res.bellP = w.map.bells.map(b => [r(b.px), r(b.py), r(b.pz)]); res.sy = r(S.sy);
    res.wires = S.g.children.filter(c => c.isLine).map(c => A(c.geometry.attributes.position.array));
    const k = F.mk; const c = document.createElement('canvas'); res.mask = { x0: k.x0, z0: k.z0, W: k.W, H: k.H, k: k.k, r: '', g: '' }; // 1m 간격
    let R = '', Gs = ''; const h = v => Math.min(15, Math.round(v / 17)).toString(16); for (let j = 0; j < k.H; j++) for (let i = 0; i < k.W; i++) { const q = ((j * k.k + 2) * k.w + i * k.k + 2) * 4; R += h(k.d[q]); Gs += h(k.d[q + 1]); } res.mask.r = R; res.mask.g = Gs;
    res.trees = F.trees.slice(0, 12).map(t => [t.v, r(t.sx), r(t.sy), r(t.tx, 5), r(t.tz, 5), r(t.c)]);
    const cs = {}; for (const [i, j] of [[0, 5], [3, 12], [-4, 20], [7, -6]]) cs[i + ',' + j] = F.cell(i, j).map(a => a.map(v => typeof v === 'number' ? r(v, 5) : v)); res.cells = cs; // Luau판과 맞춰 볼 표본
    return res; });
  require('fs').writeFileSync(out, JSON.stringify(d)); console.log(Object.entries(d).map(([k, v]) => k + ':' + (v.length ?? Object.keys(v).length)).join(' ')); await b.close(); })();
