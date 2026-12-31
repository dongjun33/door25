// 웹판 data/*.json을 ModuleScript(Luau)로 바꾼다. node kankandara/roblox/tools/gen_data.mjs
// 순서가 필요한 표(길목 nodes, 방 rooms)는 배열로 바꾼다.
import fs from 'fs';
const here = new URL('.', import.meta.url), J = f => JSON.parse(fs.readFileSync(new URL('../../data/' + f + '.json', here))), out = new URL('../src/shared/kankandara/data/', here);
fs.mkdirSync(out, { recursive: true });
const str = s => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
const key = k => /^[A-Za-z_]\w*$/.test(k) && !['end', 'and', 'or', 'not', 'then', 'do', 'if', 'in', 'for', 'nil', 'true', 'false', 'function', 'local', 'repeat', 'until', 'while', 'return', 'break', 'else', 'elseif'].includes(k) ? k : `[${str(k)}]`;
const lua = v => v === null ? 'nil' : typeof v === 'string' ? str(v) : typeof v !== 'object' ? String(v) : Array.isArray(v) ? '{ ' + v.map(lua).join(', ') + ' }' : '{ ' + Object.entries(v).map(([k, x]) => `${key(k)} = ${lua(x)}`).join(', ') + ' }';
const pretty = (v, d = 1) => { // 큰 표만 줄을 나눈다
  if (typeof v !== 'object' || v === null || lua(v).length < 160) return lua(v); const t = '\t'.repeat(d), e = '\t'.repeat(d - 1);
  return '{\n' + (Array.isArray(v) ? v.map(x => t + pretty(x, d + 1)) : Object.entries(v).map(([k, x]) => `${t}${key(k)} = ${pretty(x, d + 1)}`)).join(',\n') + ',\n' + e + '}'; };
const write = (name, v, note) => { const s = `--!nocheck\n-- ${note}\n-- 자동으로 만든 파일이다. 고치려면 tools/gen_data.mjs를 다시 돌린다.\nreturn ${pretty(v)}\n`; fs.writeFileSync(new URL(name + '.luau', out), s); console.log(name, s.length); };
write('Rules', J('rules'), '진행 규칙과 수치(data/rules.json). 시간은 초, 거리는 m');
write('Monster', J('monster'), '칸칸다라의 수치(data/monster.json)');
write('Story', J('story'), '대사, 목표, 카드, 엔딩(data/story.json). who의 0,1,2는 스스무, 히로시, 유타카');
{ const h = J('house'), order = ['living', 'back', 'side', 'hall', 'doma']; h.roomNames = Object.keys(h.rooms); h.rooms = Object.values(h.rooms); h.living = 1 + h.roomNames.indexOf(order[0]); write('House', h, '할머니 집(data/house.json). rooms는 roomNames 순서'); }
{ const m = J('map'), { trees, ground, ...rest } = m; rest.nodeNames = Object.keys(m.nodes); rest.nodes = Object.values(m.nodes);
  write('MapBase', rest, '맵(data/map.json)에서 나무와 땅을 뺀 것. nodes는 nodeNames 순서');
  // 나무 1,046그루: 한 줄에 하나씩 {x, z, 반지름, 종류, 키 배율, 방향}
  const kinds = [...new Set(trees.map(t => t.k))]; const s = `--!nocheck\n-- 나무 ${trees.length}그루의 자리(data/map.json의 trees).\n-- 자동으로 만든 파일이다. 고치려면 tools/gen_data.mjs를 다시 돌린다.\n-- 한 줄: x, z, 반지름, 종류 번호, 키 배율, 방향(rad)\nlocal KIND = ${lua(kinds)}\nlocal A = {\n${trees.map(t => `\t${t.x}, ${t.z}, ${t.r}, ${1 + kinds.indexOf(t.k)}, ${t.s}, ${t.a},`).join('\n')}\n}\nlocal trees = table.create(#A / 6)\nfor i = 1, #A, 6 do\n\ttrees[(i + 5) / 6] = { x = A[i], z = A[i + 1], r = A[i + 2], k = KIND[A[i + 3]], s = A[i + 4], a = A[i + 5] }\nend\nreturn trees\n`;
  if (trees.some(t => Object.keys(t).join() !== 'x,z,r,k,s,a')) throw Error('나무의 모양이 달라졌다'); fs.writeFileSync(new URL('MapTrees.luau', out), s); console.log('MapTrees', s.length);
  write('MapGround', ground, '땅 높이 격자. heights는 Uint16 작은끝 base64'); }
fs.writeFileSync(new URL('init.luau', out).pathname.replace('init.luau', 'Map.luau'), `--!nocheck\n-- 맵 데이터 한 벌\nlocal map = table.clone(require("./MapBase"))\nmap.trees = require("./MapTrees")\nmap.ground = require("./MapGround")\nreturn map\n`);
{ const d = JSON.parse(fs.readFileSync(new URL('../../assets/mocap.json', here))); const dst = new URL('../src/client/kankandara/data/', here); fs.mkdirSync(dst, { recursive: true });
  fs.writeFileSync(new URL('Mocap.luau', dst), `--!nocheck\n-- 걷기·뛰기·서 있기 동작 기록(assets/mocap.json). 원본: Microsoft Rocketbox Avatar Library, MIT, Copyright (c) 2020 Microsoft\n-- 자동으로 만든 파일이다. 고치려면 tools/gen_data.mjs를 다시 돌린다.\nreturn ${pretty(d)}\n`); }
