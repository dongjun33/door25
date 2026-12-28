import {THREE, E, v3, initEngine, loadRoom, loadGLB, loadTex, loadChar, captureEnv, setRoomLight, rooms, ROOMS, dynamic, updateDynamics, render, resize, isTouch, giPatch} from './engine.js';
import {findPath, initNav, initDoors, doors, door, setDoor, updateDoors, updateVisibility, pl, keys, inp, movePlayer, placeCamera, placeFlash, bindInput, lookAt, roomOf, dist, floorZ} from './world.js';
import {readAudio, startAudio, sfx, sfx3, loop, stopLoops, setVol, A} from './audio.js';
import {crumb, en, initEnemy, updateEnemy, animEnemy, put, go, off, patrol, chase, play, show as showEn, face, dp, scareCam} from './enemy.js';
import {$, U, lay, say, clearSay, tickUI, objective, openDoc, close, show, journal, lockPuzzle, adventPuzzle, bellPuzzle, clockPuzzle, setAdv, black, unblack, tapBlack} from './ui.js';
import {download, json, release} from './net.js';
import {Reflector} from 'three/addons/objects/Reflector.js';
import {ChristmasTree} from 'three/addons/xmas-tree-kit.js';

const S = {ph: 0, t: 0, run: false, inv: new Set(), F: {}, cp: 0}; const later = []; const wait = (s, f, tag) => later.push({t: S.t + s, f, tag}); const cancel = tag => { for (let i = later.length; i--;) if (!tag || later[i].tag === tag) later.splice(i, 1); };
const P = {}, chars = {}; let tree, mirrors = [], snow, may; const has = k => S.inv.has(k);
// ------------------------------------------------------------ loading
const LITE = isTouch || (navigator.deviceMemory || 8) < 4;      // phones get half-size textures
const PACKS = ['base', LITE ? 'lite' : 'hd']; let begun = false;
const status = t => { $('#start').textContent = t; };
const paint = () => new Promise(r => setTimeout(r, 30));      // let the page show the new status before a long step
async function stage(t, f) { status(t); await paint(); try { return await f(); } catch (e) { throw new Error(t + ' 단계: ' + (e?.message || e)); } }
function failed(e, again) {
  console.error(e); const b = $('#start'), m = $('#lerr'); b.disabled = !again; b.textContent = again ? '다시 시도' : '열지 못했습니다'; m.hidden = false; m.textContent = (e?.message || e) + (again ? ' — 다시 시도하면 받은 곳부터 이어 받습니다.' : ' — 이 글을 알려 주시면 고칠 수 있습니다.');
  b.onclick = again && (() => { b.disabled = true; b.onclick = null; m.hidden = true; again(); });
}
async function load() {
  if (!begun) { begun = true; document.body.classList.toggle('touch', isTouch); try { initEngine($('#c')); } catch (e) { return failed(new Error('이 기기에서 3D 화면(WebGL)을 열 수 없습니다: ' + e.message)); } settings();
    $('#c').addEventListener('webglcontextlost', e => { e.preventDefault(); S.run = false; $('#title').classList.add('on'); $('#cont').hidden = true; failed(new Error('기기 그래픽 메모리가 모자라 화면이 꺼졌습니다. 다른 앱을 닫고 페이지를 다시 열어 주세요')); }); }
  const mb = n => (n / 1048576).toFixed(0); let shown = 0;
  try { await download(PACKS, (a, b) => { const t = performance.now(); if (t - shown > 120 || a >= b) { shown = t; status(`받는 중 ${mb(a)} / ${mb(b)}MB`); } }); } catch (e) { return failed(new Error('내려받기 실패: ' + e.message), load); }
  try { await boot(); may = await charm('may'); may.visible = false; setupInteract(); release(['mom.glb', 'grandpa.glb']); ready(); } catch (e) { failed(e); }
}
async function boot() {
  await stage('화면 여는 중', async () => { setAdv(json('advent.json')); readAudio(); await initNav(); });
  for (const n of ROOMS) await stage(`${{bedroom: '침실', hall: '홀', living: '거실', kitchen: '부엌', cellar: '지하실'}[n]} 짓는 중`, () => loadRoom(n));
  await stage('손님 부르는 중', async () => { await initEnemy(); showEn(false); const g = await loadGLB('props'); for (const o of [...g.scene.children]) { const h = new THREE.Group(); h.add(o); P[o.name] = h; } /* node transform undoes mesh quantization */ initDoors(P); setupProps(); });
  const pm = new THREE.PMREMGenerator(E.r); E.flash.visible = E.fire.visible = E.red.visible = true; let i = 0; for (const n of ROOMS) await stage(`불 켜는 중 ${++i} / ${ROOMS.length}`, () => captureEnv(pm, n));
  await stage('눈 내리는 중', async () => {
    const bg = await loadTex('night.webp'); bg.mapping = THREE.EquirectangularReflectionMapping; E.scene.background = bg; E.bg = .55; E.scene.backgroundRotation.set(0, 2.2, 0);
    for (const o of E.dyn) o.traverse(q => { if (q.isMesh && q.material.isMeshStandardMaterial) { q.material.envMap = rooms.hall.env; q.material.envMapIntensity = .8; } }); makeSnow(); makeTree(); titleScene(); requestAnimationFrame(frame);
  });
}
function ready() {
  const b = $('#start'); b.disabled = false; b.textContent = '처음부터'; let sv = null; try { sv = JSON.parse(localStorage.getItem('door25') || 'null'); } catch (e) {} if (sv && sv.cp > 0) { const c = $('#cont'); c.hidden = false; c.classList.add('main'); b.classList.remove('main'); c.onclick = async () => { await enter(); restore(sv); }; }
  b.onclick = async () => { await enter(); intro(); }; b.classList.add('ready'); window.READY = 2;
}
async function enter() { $('#title').classList.remove('on'); await startAudio(); E.cine = null; E.lock?.(); }
function inst(n, x, y, z, rz = 0, s = 1) { const o = P[n].clone(true); o.position.copy(v3(x, y, z)); o.rotation.set(0, rz, 0); o.scale.setScalar(s); o.name = n; E.scene.add(o); dynamic(o); return o; }
const W = {};
function setupProps() {
  W.front = inst('front', -1.3, -4.945, .03); W.trunk = inst('trunk', -2.20, 4.908, .58); W.hh = inst('hourh', -2.03, 4.912, 1.82); W.mm = inst('minh', -2.03, 4.909, 1.82); setHands(11, 55);
  W.note = inst('note', -10.12, 2.62, 4.165, .4); W.poem = inst('book2', -7.72, .37, 4.75, .3); W.choco = inst('book1', -8.07, .37, 4.75, -.2, .9); W.wolf = inst('book1', -7.95, 3.45, 4.045, .7); W.radio = inst('walkie', -5.06, 3.86, 4.285, -1.9);
  W.key = inst('key', -10.06, 2.40, 3.92); W.flash = inst('flash', -10.05, 2.25, 3.93); W.key.visible = W.flash.visible = false;
  W.adv = inst('advent', -6.72, .46, .845, Math.PI, .92); W.j1 = inst('diary', -7.05, 5.06, .50, .5); W.matches = inst('matches', 3.24, -.72, 1.045, .3);
  W.gifts = [[0, -7.55, 5.95, .3], [1, -6.62, 5.86, 1.1], [2, -7.05, 5.75, -.2], [3, -6.35, 6.2, .5]].map(([i, x, y, r]) => inst('gift' + i, x, y, .046, r)); W.sack = inst('sack', -8.3, 6.35, .04, 0, 1.15);
  W.d1 = inst('diary', -.62, 14.30, -2.0, .3); W.sheet = inst('note', -4.86, 11.28, -1.955, 1.2); W.box = inst('cbox', -1.02, 14.45, -2.0, -.1); W.lid = inst('cboxlid', -1.02, 14.535, -1.915, -.1); W.bells = [0, 1, 2, 3, 4].map(i => inst('bell' + i, -.30 + i * .16, 14.50 - (i % 2) * .04, -2.0)); W.lid.position.copy(v3(-1.02, 14.535, -1.915)); W.lid.rotation.y = Math.PI - .1;      // hinged at the back, so it covers the chest and swings up
  W.inside = new THREE.Mesh(new THREE.PlaneGeometry(.235, .145), new THREE.MeshBasicMaterial({color: 0x070403})); W.inside.rotation.set(-Math.PI / 2, 0, -.1); W.inside.position.copy(v3(-1.02, 14.45, -1.9135)); E.scene.add(W.inside); W.inlet = inst('note', -1.02, 14.45, -1.9125, .35); W.inlet.scale.multiplyScalar(.6);
  for (const [y, z, w, h, x] of [[2.405, 4.72, .77, .56, -10.414], [4.01, 4.515, .455, 1.62, -10.432]]) { const r = new Reflector(new THREE.PlaneGeometry(w, h), {textureWidth: isTouch ? 320 : 640, textureHeight: isTouch ? 320 : 640, clipBias: .002, color: 0x6d757c, multisample: 0}); r.position.copy(v3(x, y, z)); r.rotation.y = Math.PI / 2; E.scene.add(r); mirrors.push(r); const f = r.onBeforeRender; r.onBeforeRender = (...a) => { if (E.inMirror || !r.live) return; E.inMirror = true; const s = E.scene.fog; f.apply(r, a); E.inMirror = false; }; }
  const br = v3(-7.05, 6.65, .04); W.treeAt = br;
}
function setHands(h, m) { W.hh.rotation.z = -(h % 12 * 30 + m / 2) * Math.PI / 180; W.mm.rotation.z = -m * 6 * Math.PI / 180; }
function makeTree() { try { tree = new ChristmasTree({preset: 'classic', size: 2.55, quality: isTouch ? 'low' : 'medium', shadows: false, glow: 2.2, twinkle: 1.6}); tree.position.copy(W.treeAt); E.scene.add(tree); const u = {giKA: {value: new THREE.Vector3()}, giKB: {value: new THREE.Vector3()}, giS: {value: 14}}; tree.userData.probe = u; tree.userData.lift = 1.2; E.dyn.push(tree); tree.traverse(o => { if (o.isLight) o.visible = false; if (o.isMesh && o.material.isMeshStandardMaterial) { giPatch(o.material, 'PROBE', u); o.material.envMap = rooms.living.env; o.material.envMapIntensity = .9; } }); tree.root?.traverse(o => { if (/present|gift|ground|skirt|base/i.test(o.name)) o.visible = false; }); } catch (e) { console.warn('tree', e); } }
function makeSnow() { const n = isTouch ? 700 : 1600, a = new Float32Array(n * 3), b = [[-9.6, 8.35, -4.6, 13, 0, 4.5], [2.9, 4.4, 6.6, 9, 0, 4.5], [-11, 5.5, -4.6, 9.5, 3.4, 4]]; for (let i = 0; i < n; i++) { const q = b[i % 3]; a[i * 3] = q[0] + Math.random() * (q[2] - q[0]); a[i * 3 + 1] = q[4] + Math.random() * q[5]; a[i * 3 + 2] = -(q[1] + Math.random() * (q[3] - q[1])); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); snow = new THREE.Points(g, new THREE.PointsMaterial({color: 0xaebfe0, size: .028, transparent: true, opacity: .7, depthWrite: false, fog: false})); snow.frustumCulled = false; E.scene.add(snow); }
// ------------------------------------------------------------ interactables
const LID = -1.75, I = []; const near = (id, x, y, z, lab, on, o = {}) => I.push(Object.assign({id, p: v3(x, y, z), lab, on, r: .16, d: 1.85}, o));
const read = (id, x, y, z, lab, after, o) => near(id, x, y, z, lab, () => openDoc(id, () => after && after()), Object.assign({r: .15}, o));
const E1 = t => say('엘리', t);
function setupInteract() {
  read('mayNote', -10.12, 2.62, 4.17, '쪽지 읽기', null, {if: () => S.ph === 1});
  near('lock', -10.12, 2.4, 3.93, '서랍 자물쇠', () => lockPuzzle('824', () => { W.key.visible = W.flash.visible = true; S.F.drawer = 1; sfx('drawer', .7); }), {if: () => S.ph === 1 && !S.F.drawer, r: .24});
  near('take', -10.05, 2.34, 3.94, '손전등과 열쇠 챙기기', () => { W.key.visible = W.flash.visible = false; S.inv.add('bed'); pl.hasFlash = pl.flash = true; sfx('key', .8); sfx('switch', .4, 1, .3); S.ph = 2; objective('방에서 나간다'); E1('됐다. 이걸로 나갈 수 있어.'); hint(isTouch ? '오른쪽 전구 버튼으로 손전등을 켜고 끈다' : '[F] 손전등'); }, {if: () => S.F.drawer && S.ph === 1, r: .24});
  read('poem', -7.72, .37, 4.77, '그림책 읽기'); read('choco', -8.07, .37, 4.77, '납작한 상자 살펴보기'); read('wolf', -7.95, 3.45, 4.07, '그림책 읽기');
  near('radio', -5.06, 3.86, 4.36, '무전기', () => { W.radio.visible = false; S.inv.add('radio'); sfx('radio', .6); if (!S.F.r1) { S.F.r1 = 1; say('메이', '오빠? 오빠 들려? …들리면 대답해 줘.', 0, 1); say('엘리', '들려. 나 방에 갇혔어. 밖에서 잠겼나 봐.'); say('메이', '산타가 왔어. 벌써. 근데 할아버지 냄새가 안 나.', 0, 1); say('메이', '나 숨었어. 어디인지는 말 안 할래. 저게 듣고 있을지도 몰라.', 0, 1); } }, {if: () => !has('radio')});
  near('heightc', -6.27, .14, 4.75, '키 재기 눈금', () => { E1('메이는 87년까지 표시돼 있네.'); E1('내 건 86년에서 멈췄다. 올해는 안 쟀나?'); }, {r: .25}); near('dust', -5.12, 2.65, 4.25, '천을 씌운 의자', () => E1('먼지 막는 천이다. 내 방 의자에 왜 이런 걸 씌워 놨지.'), {r: .35}); near('eliph', -8.27, 5.05, 5.06, '사진', () => E1('작년에 찍은 내 사진. 액자 유리에 손자국이 잔뜩 묻어 있다.'), {r: .2}); near('win', -6.87, 5.0, 4.8, '창밖', () => E1('눈이 무릎까지 왔다. 길도, 이웃집 불빛도 보이지 않는다.'), {r: .4, d: 1.6});
  near('mirror', -10.40, 2.405, 4.72, '거울', () => { if (S.ph === 9) return reveal(); if (S.F.m1) E1('방만 비친다. 이상하네. 각도 때문인가.'); else { S.F.m1 = 1; E1('얼굴을 보려고 했는데, 방만 비친다.'); E1('너무 어두워서 그런가 보다.'); } }, {r: .22, if: () => S.ph !== 1 || !S.F.nolook});
  near('ward', -10.42, 4.0, 4.6, () => S.F.hideIn ? '' : '옷장에 숨기', () => hide('ward'), {r: .42, d: 2.0, if: () => S.ph !== 9 || S.F.knock});
  // doors
  for (const D of doors) near('door_' + D.id, D.x, D.y, D.z + 1.0, () => D.open ? '문 닫기' : D.locked ? '문 (잠김)' : '문 열기', () => useDoor(D), {r: .36, d: 1.75, door: D});
  near('front', -.8, -4.9, 1.1, () => S.ph >= 11 ? '메이와 함께 문을 연다' : '현관문', () => { if (S.ph >= 11) return endingB(); sfx('locked', .7); E1(S.F.fr ? '촛농은 손톱으로 긁어도 떨어지지 않는다.' : '문틈이 전부 촛농으로 메워져 있다. 바깥에서 못 들어오게 막은 거다.'); if (!S.F.fr) E1('그런데 그건, 문으로 들어오지 않았어.'); S.F.fr = 1; }, {r: .5, d: 1.9});
  near('mom', -2.9, -.84, 4.6, '엄마 방', () => { sfx('locked', .5); E1(S.F.mo ? '엄마는 오늘도 안 나온다.' : '엄마! …안에서 숨소리가 들린다. 깨지 않는다. 내 목소리가 안 들리나 봐.'); S.F.mo = 1; }, {r: .4}); near('gpa', -3, 5.16, 4.6, '할아버지 방', () => { sfx('locked', .5); E1('할아버지는 방에 없다. 산타 옷 상자만 열린 채 놓여 있는 게 열쇠 구멍으로 보인다.'); }, {r: .4});
  near('famV', -4.07, -3.0, 1.75, '가족사진', () => E1('재작년 크리스마스. 산타 옷 입은 할아버지, 엄마, 메이, 그리고 나.'), {r: .3}); near('fam87', -8.17, .18, 1.75, '가족사진', () => { E1('올해 찍은 사진. 할아버지, 엄마, 메이.'); E1('…난 어디 있었지?'); }, {r: .3});
  // living
  near('adv', -6.72, .55, 1.25, '달력 집', () => { let tip; if (U.read.includes('journal1') && !U.read.includes('cal') && !S.F.calh) { tip = '엘리  “날짜를 알아야 해. 주방에 엄마 달력이 걸려 있었는데.”'; S.F.calh = 1; } adventPuzzle(() => { S.inv.add('cellar'); S.F.adv = 1; sfx('drawer', .7); E1('서랍이 튀어나왔다. 지하실 열쇠다.'); arrival(); }, () => { S.F.bad = (S.F.bad || 0) + 1; E1(S.F.bad > 1 ? '위에서 뭔가 움직였다. 아무 문이나 열면 안 돼.' : '열어야 하는 날짜가 정해져 있나 봐.'); if (S.F.bad > 1) { sfx('boot1', .5, .8); E.flicker = 1; wait(1.2, () => E.flicker = 0); } }, tip); }, {if: () => !S.F.adv, r: .36, d: 2});
  read('journal1', -7.05, 5.06, .53, '할아버지의 수첩'); read('tags', -7.0, 5.75, .25, '선물 꼬리표 보기', null, {r: .3}); near('stock', -8.98, 5.32, 1.1, '양말', () => { E1('양말 네 개. 할아버지, 엄마, 메이.'); E1('마지막 하나는 뒤집혀 걸려 있다. 이름이 안 보인다.'); }, {r: .32}); near('cur', -4.98, 6.55, 1.2, '커튼 뒤에 숨기', () => hide('cur'), {r: .5, d: 1.8});
  near('fireplace', -9.05, 5.32, .45, () => S.ph >= 11 ? (has('matches') ? '편지를 태운다 (누르고 있기)' : '벽난로 (불이 꺼졌다)') : '벽난로', () => { if (S.ph >= 11) { if (!has('matches')) E1('불이 꺼졌어. 성냥, 성냥이 필요해. 주방에!'); } else E1(S.ph >= 5 ? '재 위에 맨발 자국이 찍혀 있다. 굴뚝에서 나오는 방향이다.' : '굴뚝 안쪽에서 찬바람이 아니라, 따뜻한 숨 같은 게 내려온다.'); }, {r: .4, d: 2.0, hold: () => S.ph >= 11 && has('matches') ? 1.8 : 0, done: () => endingA()});
  // kitchen
  read('cal', 8.55, -.7, 1.65, '달력 보기', null, {r: .34}); near('plates', 5.27, 2.35, .95, '차려 놓은 식탁', () => { E1('접시는 네 개. 우리 식구 수대로다.'); E1('그런데 하나에는 먼지가 소복이 쌓여 있다.'); }, {r: .45}); near('milk', 5.0, .06, 1.05, '쿠키와 우유', () => E1('산타 몫의 쿠키와 우유. 손도 안 댔다. 우유가 꽁꽁 얼어 있다.'), {r: .22}); near('matches', 3.24, -.72, 1.06, '성냥 챙기기', () => { W.matches.visible = false; S.inv.add('matches'); sfx('pick', .7); E1('성냥이다. 챙겨 두자.'); }, {if: () => !has('matches'), r: .2}); near('tab', 5.27, 1.75, .45, '식탁 밑에 숨기', () => hide('tab'), {r: .3, d: 1.7});
  // cellar
  read('diary1', -.62, 14.30, -1.97, '일기 읽기', () => { if (!S.F.d2) { S.F.d2 = 1; openDoc('diary2', () => E1('할아버지가… 저걸 막고 있었던 거야?')); } }); read('sheet', -4.86, 11.28, -1.93, '악보', null, {r: .2}); near('photos', -3.13, 14.95, -1.35, '산타 사진들', () => { E1('해마다 한 장씩, 산타 옷을 입은 할아버지. 1947년부터 있다.'); E1('마지막 사진만 다르다. 1986년. 이건 할아버지가 아니야.'); }, {r: .5, d: 2.1}); near('suit', -2.6, 14.3, -1.6, '빈 옷걸이', () => E1('산타 옷이 걸려 있던 자리. 옷걸이만 흔들리고 있다.'), {r: .3}); read('statue', -4.95, 10.25, -1.4, '조각상', null, {r: .45, d: 2.1});
  near('bells', .02, 14.45, -1.85, '손종', () => bellPuzzle(() => { S.F.bells = 1; sfx('unlock', .8); sfx3('creak1', v3(-1.02, 14.5, -1.9), .9, 1.5); }), {if: () => !S.F.bells, r: .34}); near('box', -1.02, 14.45, -1.9, () => S.F.bells ? '상자 속 물건 꺼내기' : '태엽 상자', () => { if (!S.F.bells) return E1('열쇠 구멍이 없다. 대신 뚜껑에 음표가 새겨져 있다.'); boxTaken(); }, {if: () => !S.F.box, r: .22}); near('boil', -4.55, 13.25, -1.9, '보일러 뒤에 숨기', () => hide('boil'), {r: .35});
  // clock
  near('clock', -2.03, 4.92, 1.3, '괘종시계', () => { if (S.ph === 10) { E.grace = 9; return clockPuzzle(clockOpen); } if (S.ph > 10) return; E1(has('wind') ? '태엽 열쇠가 맞을 것 같다. 하지만 지금은 저게 너무 가까이 있어.' : '바늘이 11시 55분에서 멈춰 있다. 태엽 구멍이 비어 있다.'); }, {r: .45});
}
function useDoor(D) {
  if (D.id === 'bedroom') { if (S.ph === 1) { sfx('locked', .7); D.rattle = .4; if (!S.F.bl) { S.F.bl = 1; E1('잠겼다. …밖에서 잠갔어. 왜?'); if (!S.F.drawer) objective('방을 뒤져 나갈 방법을 찾는다'); } return; } if (S.ph === 2) { sfx('unlock', .8); S.ph = 3; D.locked = false; wait(.7, () => { setDoor(D, true); sighting(); }); return; } if (S.F.knock) return mimic(); }
  if (D.id === 'cellar' && D.locked) { if (has('cellar')) { sfx('unlock', .8); D.locked = false; wait(.6, () => setDoor(D, true)); objective('지하실로 내려간다'); return; } sfx('locked', .7); D.rattle = .35; E1(S.F.cd ? '할아버지 작업실. 열쇠가 필요해.' : '지하실 문. 할아버지는 여기 절대 못 들어오게 했다.'); if (!S.F.cd && S.ph === 4) objective('지하실 열쇠를 찾는다'); S.F.cd = 1; return; }
  if (D.id === 'tunnel' && D.locked) { if (pl.y > 3.5) { D.locked = false; sfx('unlock', .7); setDoor(D, true); return; } sfx('locked', .7); D.rattle = .35; E1('건너편에서 빗장이 걸려 있다.'); return; }
  if (D.locked) { sfx('locked', .6); D.rattle = .3; return; } setDoor(D, !D.open);
}
const HIDE = {ward: {x: -10.36, y: 4.02, z: 4.72, l: 1, ax: -10.0, ay: 3.2, look: [-7, 3.0, 4.7], c: ''}, cur: {x: -4.86, y: 6.86, z: 1.25, l: 0, ax: -5.1, ay: 6.2, look: [-8.0, 4.2, 1.1], c: 'cu'}, tab: {x: 5.25, y: 2.62, z: .50, l: 0, ax: 6.4, ay: 1.4, look: [5.4, -2, .55], c: 'un'}, boil: {x: -5.18, y: 13.38, z: -1.75, l: 0, ax: -4.2, ay: 13.1, look: [-2.2, 11.2, -1.6], c: ''}};
function hide(id) {
  if (pl.hide) return; if (S.ph === 7 && id !== 'ward') { E1('여긴 금방 들켜. 위로, 내 방으로!'); return; } if (S.ph >= 11) { E1('이제 숨어도 소용없어!'); return; }
  const h = HIDE[id]; sfx('pick', .6); pl.hide = Object.assign({id}, h); lookAt(...h.look); const d = v3(...h.look).sub(v3(h.x, h.y, h.z)); pl.hide.yaw = pl.yaw = Math.atan2(-d.x, -d.z); pl.pitch = 0; $('#slit').className = 'on ' + h.c; pl.flash = false; S.back = {x: pl.x, y: pl.y, l: pl.l}; pl.vx = pl.vy = 0; hint(isTouch ? '손 버튼: 나가기 · 가까이 오면 화면을 길게 눌러 숨을 참는다' : '[E] 나가기 · 가까이 오면 [Space]를 눌러 숨을 참는다'); if (S.ph === 7) wardrobe();
}
function unhide() { if (S.F.noexit) return; const b = S.back; pl.hide = null; pl.x = b.x; pl.y = b.y; pl.l = b.l; $('#slit').className = ''; sfx('pick', .4); S.lung = 1; S.gasp = 0; }
// ------------------------------------------------------------ story beats
async function intro() {
  reset(); await black(['1987년 12월 24일.', '버몬트, 하퍼 가의 집.', '산타 할아버지께.<br>올해는 인형 필요 없어요. 딱 하나만…', '편지는 벽난로 속에서 반쯤 탔다.'], {skip: true, pre: .4}); cp(1);
}
function reset() { cancel(); clearSay(); S.inv.clear(); S.F = {}; S.ph = 0; U.read.length = 0; off(); stopLoops(.5); for (const D of doors) { D.open = false; D.a = 0; D.locked = /bedroom|cellar|tunnel/.test(D.id); } for (const k in W) if (W[k]?.isObject3D) W[k].visible = true; W.key.visible = W.flash.visible = false; W.lid.rotation.x = 0; W.trunk.rotation.y = 0; setHands(11, 55); if (may) may.visible = false; for (const n of ROOMS) { rooms[n].A = 1; rooms[n].B = 1; rooms[n].tint.set(1, 1, 1); rooms[n].tintA.set(1, 1, 1); } Object.assign(E.post, {fear: 0, red: 0, warp: 0, white: 0, fade: 1}); E.chase = false; en.grow = 0; en.breaker = false; en.relent = false; pl.hide = null; pl.on = false; pl.crouch = false; pl.st = 1; en.jaw = 0; $('#slit').className = ''; E.cine = null; E.flicker = 0; S.dead = false; S.run = true; S.title = false; E.forceVis = null; if (tree) tree.visible = true; W.sack.visible = false; }
const save = () => { try { localStorage.setItem('door25', JSON.stringify({cp: S.cp, inv: [...S.inv], F: S.F, read: U.read})); } catch (e) {} };
const at = (x, y, l, lx, ly, lz) => { pl.x = x; pl.y = y; pl.l = l; pl.z = floorZ(l, x, y); pl.vx = pl.vy = 0; pl.h = 1.34; E.cam.position.set(x, pl.z + 1.34, -y); lookAt(lx, ly, lz); };
function restore(o) { reset(); o.inv.forEach(i => S.inv.add(i)); Object.assign(S.F, o.F); U.read.push(...o.read); cp(o.cp, true); }
function sync() { pl.hasFlash = has('bed'); W.radio.visible = !has('radio'); W.matches.visible = !has('matches'); W.lid.rotation.x = S.F.box || S.F.bells ? LID : 0; if (S.ph > 2) door.bedroom.locked = false; if (S.ph >= 6) door.cellar.locked = false; if (S.ph >= 8) door.tunnel.locked = false; }
function cp(n, re) {
  S.cp = n; if (!re) save(); $('#hud').classList.add('on'); pl.on = true; loop('wind', .32, 3); loop('drone', .30, 4);
  if (n === 1) { S.ph = 1; at(-6.95, 2.3, 1, -9.6, 3.0, 4.5); objective('방을 둘러본다'); sfx3('chime', v3(-2, 5, 1), .5); wait(1.5, () => sfx3('boot0', v3(-6, 1.5, .5), 1.2)); wait(2.4, () => { sfx3('boot2', v3(-6, .5, .5), 1.2); E1('…방울 소리. 산타다.'); E1('할아버지가 올해도 산타 옷을 입었나 봐.'); }); wait(1, () => hint(isTouch ? '왼쪽을 밀어 이동, 오른쪽을 밀어 둘러보기. 화면을 톡 치거나 손 버튼으로 조사' : '[WASD] 이동 · 마우스로 둘러보기 · [E] 조사 · [Shift] 달리기 · [C] 웅크리기')); }
  if (n === 4) { S.ph = 4; sync(); pl.flash = true; if (re) at(-3.2, 2.6, 1, -1, -1, 4); objective('아래층에서 메이를 찾는다'); door.bedroom.open = true; }
  if (n === 6) { S.ph = 6; sync(); pl.flash = true; if (re) at(-3, 9.9, 0, -2, 14, -1.6); objective('할아버지의 작업실을 조사한다'); }
  if (n === 7) { S.ph = 7; sync(); if (re) { at(.6, 11.2, 0, 4, 11.05, -1.3); wait(2.5, chase1); } }
  if (n === 9) { S.ph = 9; sync(); pl.flash = true; if (re) at(-9.6, 3.0, 1, -10.4, 2.4, 4.7); objective('거울을 본다'); }
  if (n === 10) { S.ph = 10; sync(); pl.flash = true; if (re) at(-8.6, 2.3, 1, -4.2, 1.2, 4.6); objective('멈춘 괘종시계로 간다'); E.grace = re ? 12 : 8; wait(3, () => { put(6.6, -2.4, 0, 0); patrol(false); door.kitchen.open = true; }); }
  if (n === 11) { S.ph = 11; sync(); if (re) { at(-.9, -1.4, 0, 2.6, -2.9, 1.4); wait(1.2, () => finale(true)); } }
}
function hint(t) { const e = $('#act'); S.hint = {t, u: S.t + 6.5}; }
function sighting() { // the first look: from the gallery, down through the banister
  sfx3('boot1', v3(-3.6, 1.2, .5), 1); objective('난간 너머로 아래층을 내려다본다'); door.living.open = true; put(-5.0, 1.2, 0, Math.PI / 2); en.st = 'script'; en.look = 0; en.tilt = .12; go(-1.6, 1.5, 0, .62, 'limp'); let looked = false; loop('stalk', .35, 2);
  en.done = () => { play('sway'); en.look = 1; wait(1.6, () => { sfx('sting', .7); E.flicker = 1; rooms.hall.B = .35; en.tilt = .75; }); wait(4.2, () => { E.flicker = 0; rooms.hall.B = 1; en.look = 0; en.tilt = .16; sfx3('hoho', v3(en.x, en.y, 1.5), .9); go(6.6, -2.6, 0, .85, 'limp'); en.done = () => { off(); setDoor(door.kitchen, false); loop('stalk', 0, 3); E1('할아버지 걸음이… 아니야. 저건 할아버지가 아니야.'); say('메이', '봤지? 저게 할아버지 옷을 입고 있어.', 0, 1); say('메이', '오빠, 아래층으로 와. 근데 뛰지 마. 들려.', 0, 1); cp(4); }; }); };
}
function arrival() { // it comes back down the chimney
  S.ph = 5; save(); objective('숨는다'); const L = rooms.living; sfx('riser', .7); wait(.4, () => sfx3('bang0', v3(-9.1, 5.3, 2.5), 1.2)); wait(1.8, () => { sfx3('bang1', v3(-9.1, 5.3, 1.8), 1.3); E.shake = .7; E1('굴뚝에서 내려온다. 숨어야 해!'); hint('커튼 뒤에 숨거나, 거실 밖으로 피한다'); }); wait(3.4, () => { sfx3('bang2', v3(-9.1, 5.3, .8), 1.4); E.shake = .9; S.fireOut = 1; }); loop('stalk', .5, 2);
  wait(9, () => { put(-8.45, 5.0, 0, Math.PI / 2 + .3); en.st = 'script'; en.look = 1; sfx3('hoho', v3(-8.6, 5.2, 1.5), 1); E.grace = 1.2; play('sway'); go(-6.9, 2.6, 0, .8, 'limp'); en.done = () => { patrol(false); en.wait = 1.2; play('look'); }; objective('들키지 않고 지하실로 간다'); door.living.open = true; if (roomOf(pl.l, pl.x, pl.y) === 'living' && !pl.hide) { en.see = .55; } });
}
function boxTaken() {
  S.F.box = 1; S.inv.add('wind'); S.inv.add('letter'); sfx('pick', .7); W.lid.rotation.x = LID; W.inlet.visible = false; openDoc('diary3', () => { E1('태엽 열쇠. 그리고… 반쯤 탄 편지. 눌어붙어서 안 펴진다.'); wait(2.6, () => { sfx3('bang0', v3(-3, 5.3, 1), 2.2); E.flicker = 1; rooms.cellar.B = .5; }); wait(4.0, () => sfx3('bang1', v3(-3, 5.3, 1), 2.4)); wait(4.4, () => say('메이', '오빠! 종소리! 저게 들었어, 뛰어!', 0, 1)); wait(5.4, () => { cp(7); chase1(); }); });
}
function chase1() {
  E.flicker = .4; objective('도망친다. 통로를 지나 2층 내 방으로'); for (const n of ROOMS) { rooms[n].tint.set(1.5, .22, .14); rooms[n].B = 1.1; } setDoor(door.cellar, false); door.cellar.locked = false; door.living.open = false; put(-3, 5.9, 0, 0); en.breaker = true; en.relent = true; en.look = 1; setDoor(door.cellar, true, true); loop('chase', .85, .25); loop('drone', 0, 1); sfx('hoho', .9); chase(2.65); pl.st = 1; hint(isTouch ? '스틱을 끝까지 밀면 달린다. 문을 닫으면 시간을 번다' : '[Shift] 달리기 · 문을 닫으면 시간을 번다'); wait(9, () => E1('문! 문을 닫으면 조금은 막을 수 있어!'));
}
function wardrobe() { // chase resolves inside the wardrobe
  S.ph = 8; S.F.noexit = 1; off(); en.relent = false; loop('chase', 0, 1.6); setDoor(door.bedroom, false); loop('stalk', .6, 1); objective(''); clearSay(); say('', '숨을 죽인다.');
  wait(3.2, () => { sfx3('bang0', v3(-4.2, 1.2, 4.6), 1.4); door.bedroom.rattle = .3; }); wait(4.3, () => sfx3('bang2', v3(-4.2, 1.2, 4.6), 1.5)); wait(5.2, () => { setDoor(door.bedroom, true, true); put(-4.7, 1.2, 1, -Math.PI / 2); en.st = 'script'; en.look = 0; go(-8.2, 2.2, 1, .75, 'limp'); en.done = () => { play('look'); wait(3.2, () => { en.look = 1; go(-9.55, 3.55, 1, .6, 'limp'); S.danger = 1; hint(isTouch ? '화면을 길게 눌러 숨을 참는다' : '[Space]를 누르고 있어 숨을 참는다'); en.done = () => { en.yaw = face(-10.4, 4); play('sway'); en.tilt = .55; sfx3('whisper', v3(-9.6, 3.6, 5), 1); wait(2.6, () => say('???', '엘… 리….')); wait(6.2, () => { S.danger = 0; en.tilt = .16; en.look = 0; go(-4.9, 1.2, 1, .85, 'limp'); en.done = () => { off(); setDoor(door.bedroom, false); loop('stalk', 0, 3); loop('drone2', .35, 3); for (const n of ROOMS) { rooms[n].tint.set(1, 1, 1); rooms[n].B = .8; } E1('…갔다.'); E1('옷 사이에 뭐가 있어. 상자다.'); wait(5.5, () => openDoc('clip', () => { say('엘리', '…이게 무슨 소리야. 나 여기 있잖아.'); wait(4, () => openDoc('letter', () => { S.F.noexit = 0; unhide(); cp(9); })); })); }; }); }; }); }; });
}
function reveal() {
  setDoor(door.bedroom, false); S.ph = 9.5; pl.on = false; loop('drone2', .5, 2); loop('musicbox_bad', .4, 3); const c = E.cam, a = c.position.clone(), b = v3(-9.72, 2.405, 4.74); let t = 0; E.cine = dt => { t += dt; const k = Math.min(1, t / 3.5), e = k * k * (3 - 2 * k); c.position.lerpVectors(a, b, e); c.lookAt(v3(-10.4, 2.405, 4.72)); E.post.fear = .5 * e; };
  objective(''); say('', '거울 속에는 방이 있다. 침대가 있고, 창문이 있고, 눈이 내린다.', 4.6); say('', '나는 없다.', 3); say('', '처음부터 없었다.', 3.2); say('엘리', '메이가 빌었던 선물이… 나였어.', 4);
  wait(16, () => { E.cine = null; pl.on = true; E.post.fear = .15; pl.x = -9.75; pl.y = 2.55; pl.yaw = Math.PI / 2; pl.pitch = 0; loop('musicbox_bad', 0, 3); wait(1.5, () => { S.F.knock = 1; put(-3.4, 1.2, 1, -Math.PI / 2); en.st = 'script'; showEn(false); sfx3('knock', v3(-4.2, 1.2, 4.6), 1.3); wait(1.6, () => { say('메이?', '엘리. 나야, 메이. 문 열어 줘.'); objective('문을 열 것인가'); }); wait(7, () => { sfx3('knock', v3(-4.2, 1.2, 4.6), 1.3); say('메이?', '엘리, 추워. 엘리. 문 열어.'); }); wait(12.5, () => { sfx3('bang1', v3(-4.2, 1.2, 4.6), 1.4); door.bedroom.rattle = .4; say('메이?', '엘리엘리엘리엘리', 3); }); wait(18, () => { S.F.knock = 0; off(); sfx3('boot2', v3(-2.5, 0, 3.8), 1); wait(1.8, () => sfx3('boot0', v3(1.5, 2, 1), .8)); say('메이', '오빠. 방금 그거 나 아니야.', 0, 1); say('메이', '저건 이름밖에 몰라. 난 오빠라고 부르잖아.', 0, 1); say('메이', '나 시계 속이야. 똑딱 소리가 안 나는 시계. 빨리 와.', 0, 1); cp(10); }); }); });
}
function mimic() { S.F.knock = 0; cancel(); setDoor(door.bedroom, true); put(-4.75, 1.2, 1, -Math.PI / 2); caught('목소리는 빌릴 수 있다. 저것이 아는 건 이름뿐이다.'); }
function clockOpen() {
  off(); cancel(); setHands(4, 10); W.trunk.rotation.y = -1.9; sfx3('door_open', v3(-2, 4.9, 1), .8, 1.3); S.ph = 10.5; objective(''); loop('stalk', 0, 1); loop('drone', 0, 2); loop('drone2', 0, 2); loop('musicbox', .30, 3); E.grace = 99; pl.on = false; placeMay(-2.35, 4.35, 0, 'nervous'); pl.x = -2.5; pl.y = 3.1; pl.l = 0;
  let t = 0; const c = E.cam, a = c.position.clone(), b = v3(-2.45, 3.15, 1.33); E.cine = dt => { t += dt; const k = Math.min(1, t / 1.6); c.position.lerpVectors(a, b, k); c.lookAt(v3(-2.35, 4.35, 1.22)); }; faceMay(-2.45, 3.1);
  say('메이', '…오빠?', 2.4); say('메이', '진짜 오빠다. 매일 빌었어. 산타가 들어준 줄 알았어.'); say('메이', '근데 오빠 손이 왜 이렇게 차가워.', 3.4); say('엘리', '메이, 잘 들어. 편지를 마저 태우면 저게 돌아가.'); say('메이', '그럼 오빠는?', 2.6); say('엘리', '…난 벌써 집에 왔잖아.', 3.6);
  wait(26, () => { E.cine = null; pl.on = true; pl.yaw = Math.PI; lookAt(-3.8, 1.2, 1.4); cp(11); finale(); });
}
function placeMay(x, y, l, clip) { may.visible = true; may.position.copy(v3(x, y, floorZ(l, x, y))); if (may.clip !== clip) { may.mix.stopAllAction(); may.mix.clipAction(may.an.find(a => a.name === clip)).play(); may.clip = clip; } }
const faceMay = (x, y) => { may.rotation.y = Math.atan2(x - may.position.x, -(y + may.position.z)); };
function finale(re) {
  E.grace = 0; loop('musicbox', 0, .5); loop('wind', .5, 1); sfx('chime', .9); wait(1.6, () => sfx('chime', .9)); wait(3.2, () => sfx('chime', .9)); S.fireOut = 1; door.living.open = true; door.kitchen.open = true; door.tunnel.locked = false; door.tunnel.open = true; door.cellar.open = true; door.cellar.locked = false; W.trunk.rotation.y = -1.9; setHands(12, 0);
  for (const n of ROOMS) { rooms[n].tint.set(1.7, .16, .10); rooms[n].B = 1.15; rooms[n].A = .7; } E.flicker = .5; put(re ? -8.2 : -5.2, re ? 3.4 : 1.2, 0, Math.PI / 2); en.grow = 1; en.trail = []; en.st = 'script'; play('laugh', 1.1); en.look = 1; en.v0 = 0; sfx3('hoho', v3(-5, 1.2, 1.6), 1.4); E.shake = 1;
  say('손님', '열두 시다. 준 것을, 받으러 왔다.', 3.4); placeMay(-1.55, -4.35, 0, 'nervous'); faceMay(-1, -3); objective(has('matches') ? '거실 벽난로에서 편지를 태운다 / 메이와 현관으로 나간다' : '성냥(주방)을 찾아 벽난로에서 편지를 태운다 / 메이와 현관으로 나간다');
  wait(re ? 4 : 3.2, () => { en.breaker = true; en.relent = true; en.st = 'x'; chase(2.75, true); loop('chase', .9, .2); }); wait(3.6, () => E1('거실 앞을 막고 있어. 집을 한 바퀴 돌아서 따돌려야 해!')); wait(8, () => say('메이', '오빠, 현관! 문이 움직여!'));
}
// ------------------------------------------------------------ endings, death
async function endingA() {
  if (S.dead) return; S.dead = true; pl.on = false; off(); cancel(); clearSay(); objective(''); loop('chase', 0, .3); sfx('match', .9); sfx('whoosh', .8, .8, .3); S.fireOut = 0; E.fire.intensity = 60; let t = 0; E.cine = dt => { t += dt; E.cam.lookAt(v3(-9.1, 5.32, .45)); E.post.white = Math.min(1, t / 2.6); };
  await sleep(2.8); $('#hud').classList.remove('on'); await black(['편지가 마저 탔다.', '붉은 옷이 바닥에 쓰러졌다. 그 안에 할아버지가 있었다.', '스물다섯 번째 문이 열렸다.'], {white: true, stay: true}); await morning();
}
async function morning() {
  reset(); S.run = false; S.F.end = 1; pl.on = false; $('#hud').classList.remove('on'); for (const D of doors) D.open = false; const R = rooms.living; R.tintA.set(3.6, 2.9, 2.1); R.A = 2.6; R.B = 1.25; E.bg = 12; pl.x = -7; pl.y = 3; pl.l = 0; loop('ending', .8, 2);
  const [gp, mo] = [chars.grandpa || (chars.grandpa = await charm('grandpa')), chars.mom || (chars.mom = await charm('mom'))]; seat(gp, -8.0, 3.47, 2.62, 'sit', .04); seat(mo, -6.0, 6.3, -.55, 'idle', 0); placeMay(-6.95, 5.35, 0, 'wave'); may.rotation.y = .1; let t = 0; const a = v3(-6.1, 1.6, 1.25), b = v3(-5.5, .75, 1.75), l0 = v3(-6.95, 5.3, 1.05), l1 = v3(-7.3, 5.5, 1.1), l = new THREE.Vector3(); Object.assign(E.post, {vig: .55, grain: .03, sat: 1.0, white: 0});
  E.cine = dt => { t += dt; const k = Math.min(1, t / 26), e = k * k * (3 - 2 * k); E.cam.position.lerpVectors(a, b, e); l.lerpVectors(l0, l1, e); E.cam.lookAt(l); }; await sleep(.3); unblack(); const e = $('#sub'); $('#hud').classList.add('on'); $('#dot').style.opacity = 0;
  await sleep(5); say('', '1987년 12월 25일 아침.', 4); say('', '뒤집혀 있던 네 번째 양말이 바로 걸려 있었다. 이름이 보였다. 엘리.', 5.5); say('', '양말 속에는 무전기가 들어 있었다.', 4); await sleep(14.5); say('엘리', '…메이. 메리 크리스마스.', 5, 1); await sleep(7); $('#dot').style.opacity = '';
  await credits('메리 크리스마스', '진엔딩 — 돌려준 선물'); }
async function endingB() {
  if (S.dead) return; S.dead = true; pl.on = false; off(); cancel(); clearSay(); objective(''); loop('chase', 0, .3); sfx('door_open', 1); sfx('whoosh', .8); W.front.rotation.y = -1.2; $('#hud').classList.remove('on'); loop('wind', .9, .5);
  await black(['문이 열렸다. 메이가 눈 속으로 뛰어나갔다.', '나는 문턱을 넘을 수 없었다.', '밖에는 메이의 발자국 한 줄만 찍혀 있었다.', '메이는 살았다. 편지는 타지 않았다.', '초대장은 아직, 이 집 안에 있다.'], {stay: true}); W.front.rotation.y = 0; await credits('문밖의 아이', '엔딩 — 타지 않은 편지<br><span style="font-size:.72em;opacity:.75">다른 결말이 있다. 편지를 벽난로로.</span>'); }
async function credits(a, b) { $('#hud').classList.remove('on'); await black([`<b>${a}</b>${b}`, '끝까지 함께해 주셔서 고맙습니다.'], {stay: true, pre: 1.2}); if (chars.grandpa) chars.grandpa.visible = chars.mom.visible = false; Object.assign(E.post, {vig: 1, grain: .055, sat: .92}); E.bg = .55; try { localStorage.removeItem('door25'); } catch (e) {} stopLoops(1); titleScene(); $('#cont').hidden = true; $('#start').classList.add('main'); unblack(); }
const sleep = s => new Promise(r => setTimeout(r, s * 1000));
async function charm(n) { const g = await loadChar(n), r = g.scene; r.mix = new THREE.AnimationMixer(r); r.an = g.animations; r.traverse(q => { if (q.isMesh) { q.material.envMap = rooms.living.env; q.material.envMapIntensity = .5; } }); return r; }
function seat(r, x, y, yaw, clip, dz) { r.visible = true; r.position.copy(v3(x, y, .03 + dz)); r.rotation.y = yaw; r.mix.stopAllAction(); r.mix.clipAction(r.an.find(a => a.name === clip)).play(); }
const TIPS = ['뛰면 들린다. 웅크리면 거의 들리지 않는다.', '문을 닫으면 잠깐 막을 수 있다.', '손전등 불빛은 멀리서도 보인다.', '눈앞에서 숨으면 끌려 나온다.'];
function caught(msg) {
  if (S.dead) return; S.dead = true; pl.on = false; cancel(); clearSay(); if (U.open) close(); loop('chase', 0, .2); loop('stalk', 0, .2); sfx('scare', 1); const wasHid = pl.hide; pl.hide = null; $('#slit').className = ''; if (en.l !== pl.l) { en.l = pl.l; } en.st = 'script'; en.path = null; showEn(true); play('sway', 1, .01); en.yaw = face(wasHid ? S.back.x : pl.x, wasHid ? S.back.y : pl.y); en.look = 0; en.tilt = 0; let t = 0; E.shake = 0; $('#hud').classList.remove('on'); E.cine = dt => { t += dt; en.jaw = Math.min(.62, t * 3.4); scareCam(t); E.flash.intensity = 7; E.scareLight = 1; E.post.fear = 1; E.post.fade = t > 1.35 ? Math.max(0, 1 - (t - 1.35) * 5) : 1; };
  const c = S.cp, keep = {cp: c, inv: [...S.inv], F: Object.assign({}, S.F), read: [...U.read]}; delete keep.F.knock; delete keep.F.noexit; if (c < 5) delete keep.F.box; setTimeout(async () => { E.post.fade = 0; await black([msg || '착한 아이는 자고 있어야지.', TIPS[Math.random() * TIPS.length | 0]], {stay: true, pre: .5}); en.jaw = 0; E.scareLight = 0; if (c === 6) { delete keep.F.box; } restore(keep); if (c === 4 && S.F.adv) { E.grace = 12; wait(2, () => { put(7.6, 1.6, 0, 0); patrol(false); S.ph = 5; }); S.ph = 5; objective('들키지 않고 지하실로 간다'); } unblack(); }, 1750);
}
const HK = {caught: () => caught(), spotted: () => { sfx('sting', .9); loop('chase', .7, .3); loop('stalk', 0, 1); hint('도망쳐서 숨는다'); }, heard: () => { sfx('creak2', .5); say('???', '착한 아이… 어디 있니….', 2.8); }, lostSight: () => { loop('chase', S.ph === 7 ? .85 : 0, 2.5); loop('stalk', .5, 2); }, lost: () => {}, nearHide: (dt, d) => { S.near = d; }};
// ------------------------------------------------------------ title
function titleScene() {
  S.run = false; pl.on = false; S.title = true; S.dead = false; S.F = {}; E.scareLight = 0; en.grow = 0; en.jaw = 0; $('#hud').classList.remove('on'); $('#title').classList.add('on'); off(); if (may) may.visible = false; W.sack.visible = true; for (const n of ROOMS) { rooms[n].A = rooms[n].B = 1; rooms[n].tint.set(1, 1, 1); rooms[n].tintA.set(1, 1, 1); } S.fireOut = 0; if (tree) tree.visible = true; Object.assign(E.post, {fear: 0, red: 0, warp: 0, white: 0, fade: 1}); pl.x = -7; pl.y = 3; pl.l = 0; put(-7.98, 3.50, 0, 2.62); en.look = 0; en.tilt = .1; play('sit', .7); en.st = 'pose'; let t = 0; E.cine = dt => { t += dt; const a = Math.sin(t * .07) * .35; E.cam.position.copy(v3(-5.35 + a, 1.75 - a * .3, 1.22 + Math.sin(t * .11) * .04)); E.cam.lookAt(v3(-8.1, 4.6, innerWidth < innerHeight ? .75 : 1.02)); if (t > 9 && t < 9.1) en.look = 1; };
}
// ------------------------------------------------------------ frame
let last = 0, cur = null, holdT = 0, ft = 16, fc = 0; const cd = new THREE.Vector3(), tv = new THREE.Vector3();
function pick() { cur = null; if (!pl.on || U.open || E.cine) return; if (pl.hide) { return; } let best = 1e9; E.cam.getWorldDirection(cd); for (const o of I) { if (o.if && !o.if()) continue; tv.copy(o.p).sub(E.cam.position); const d = tv.length(); if (d > o.d + (isTouch ? .15 : 0)) continue; const a = Math.acos(Math.min(1, tv.dot(cd) / d)), lim = Math.atan(o.r / d) + (isTouch ? .16 : .09); if (a > lim) continue; const s = a / lim + d * .12 + (o.door ? .25 : 0); if (s < best) { best = s; cur = o; } } }
function act() { if (!S.run || S.dead) return; if (pl.hide) return unhide(); if (cur) { if (cur.hold && cur.hold()) return; cur.on(); } }
export function step(dt) {
  S.t += dt; const t = S.t; for (let i = 0; i < later.length; i++) if (later[i].t <= t) { const f = later[i].f; later.splice(i--, 1); f(); }
  if (E.grace > 0) E.grace -= dt; movePlayer(dt); updateEnemy(dt, t, HK); script(dt); if (E.cine) E.cine(dt);
}
function script(dt) {
  if (S.ph === 11 && en.st === 'script' && en.trail) crumb();
  if (S.F.bells && W.lid.rotation.x > LID) W.lid.rotation.x = Math.max(LID, W.lid.rotation.x - dt * 1.3); W.inlet.visible = !S.F.box;      // the chest answers the bells
  const r = E.room; if (S.ph === 1 && !S.F.rh && S.t > 14) { S.F.rh = 1; if (!has('radio')) { sfx3('radio', v3(-5.06, 3.86, 4.3), .9); say('', '책상 위의 무전기가 지직거린다.'); } }
  if ((S.ph === 4 || S.ph === 5) && r === 'cellar' && pl.y > 9.4 && !E.chase) { off(); loop('stalk', 0, 2); setDoor(door.cellar, false); S.ph = 6; cp(6); E1('할아버지 작업실이다.'); if (S.fireOut) S.fireOut = 1; }
  // hiding and breath
  S.lung ??= 1; const holding = pl.hide && (keys.Space || S.holdTouch), risk = pl.hide && (S.danger || (S.near < 2.3)); S.near = 9; if (holding && S.lung > 0) S.lung = Math.max(0, S.lung - dt / 9.5); else S.lung = Math.min(1, S.lung + dt / 5); const bad = risk && (!holding || S.lung <= 0); S.gasp = bad ? (S.gasp || 0) + dt : Math.max(0, (S.gasp || 0) - dt * .5); if (S.gasp > (S.danger ? 2.4 : 1.7)) { S.gasp = 0; S.danger = 0; if (S.ph === 8) { S.F.noexit = 0; S.cp = 7; } caught('숨소리가 들렸다.'); }
  const B = $('#breath'); B.classList.toggle('on', !!(pl.hide && (risk || holding))); if (pl.hide) { B.firstChild.textContent = bad ? (isTouch ? '화면을 길게 눌러 숨 참기' : '[Space] 숨 참기') : '숨을 참는 중'; B.querySelector('i').style.transform = `scaleX(${S.lung})`; }
  // hold to burn
  const h = cur && cur.hold ? cur.hold() : 0, down = keys.KeyE || S.touchE || E.mouseHold; if (h && down) { if (!holdT) sfx('match', .7); holdT += dt; if (holdT >= h) { holdT = 0; cur.done(); } } else holdT = Math.max(0, holdT - dt * 2); const rg = $('#ring'); rg.style.opacity = holdT > 0 ? 1 : 0; rg.style.setProperty('--p', h ? holdT / h * 100 + '%' : '0%');
  // random house noises
  S.amb = (S.amb ?? 12) - dt; if (S.amb < 0) { S.amb = 11 + Math.random() * 16; const a = Math.random() * 6.28; sfx3('creak' + (Math.random() * 3 | 0), tv.set(E.cam.position.x + Math.cos(a) * 5, E.cam.position.y + 2, E.cam.position.z + Math.sin(a) * 5), .8); }
  S.hb = (S.hb ?? 1) - dt * (1 + E.post.fear * 1.4); if (S.hb < 0) { S.hb = 1; if (E.post.fear > .25) sfx('heart', E.post.fear * .8); }
}
let ob = {};
function hud(dt) {
  pick(); const a = $('#act'); let t = ''; if (pl.hide && !S.F.noexit) t = '나가기'; else if (cur) t = typeof cur.lab === 'function' ? cur.lab() : cur.lab; const hot = !!t; if (!t && S.hint && S.hint.u > S.t) t = S.hint.t; const k = hot + t; if (ob.a !== k) { ob.a = k; if (t) { a.innerHTML = hot && !isTouch ? '<b>E</b>' : ''; a.append(t); a.style.whiteSpace = hot ? 'nowrap' : 'normal'; a.style.width = hot ? '' : 'min(88vw,460px)'; a.style.textAlign = 'center'; } a.classList.toggle('on', !!t); $('#dot').classList.toggle('hot', hot && !pl.hide); $('#bE').classList.toggle('hot', hot); }
  const s = en.st === 'chase' ? 1 : en.st === 'off' || en.st === 'script' ? 0 : en.see; $('#eye').style.opacity = s > .03 ? .9 : 0; $('#iris').setAttribute('r', 2 + s * 9); const st = $('#sta'); st.style.opacity = pl.st < .98 ? .9 : 0; st.firstChild.style.transform = `scaleX(${pl.st})`; $('#bF').classList.toggle('lit', pl.flash); $('#bF').style.display = pl.hasFlash ? '' : 'none'; $('#bC').classList.toggle('lit', pl.crouch);
}
function lights(dt, t) {
  const f = .86 + .14 * Math.sin(t * 9.3) * Math.sin(t * 5.1) + .07 * Math.sin(t * 23), L = rooms.living, on = S.fireOut ? .16 : 1; S.fl = (S.fl ?? 1) + (on - (S.fl ?? 1)) * Math.min(1, dt * 3); const cut = E.flicker > 0 && Math.sin(t * 39) + Math.sin(t * 23.7) > 1.25 - E.flicker * .5 ? .12 : 1;
  for (const n of ROOMS) { const R = rooms[n]; if (!R.g.visible) continue; const b = R.B; R.B = b * (n === 'living' ? f * (.30 + .70 * S.fl) : n === 'cellar' ? .93 + .07 * Math.sin(t * 7) : 1) * cut; setRoomLight(R); R.u.giS.value = 14; R.B = b; }
  E.fire.position.copy(v3(-8.75, 5.32, .5)); E.fire.intensity = (rooms.living.g.visible ? 5 * f : 0) * S.fl; const ch = en.st === 'chase' || en.grow; E.red.position.set(en.x, en.z + 1.9, -en.y); E.red.intensity += ((ch ? 6 : 0) - E.red.intensity) * Math.min(1, dt * 4);
  const d = en.st === 'off' || !en.root?.visible || S.title ? 99 : dp(), fear = Math.max(E.chase ? .55 : 0, d < 7 ? (1 - d / 7) * .8 : 0, S.ph === 9.5 ? .4 : 0); if (!S.dead && !S.title && !S.F.end) { E.post.fear += (fear - E.post.fear) * Math.min(1, dt * 2.5); E.post.red += ((E.chase ? .30 : 0) - E.post.red) * Math.min(1, dt * 2); E.post.warp += ((E.chase ? .55 : fear * .25) - E.post.warp) * Math.min(1, dt * 2); }
}
function frame(now) { requestAnimationFrame(frame); if (window.HOLD) return; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; run(dt); adapt(now); }
export function run(dt) {
  const paused = U.open || S.paused || document.hidden; if (!paused) { if (S.run || S.title || S.F.end || S.dead) { if (S.title || S.F.end || (S.dead && !S.run)) { S.t += dt; if (E.cine) E.cine(dt); } else step(dt); } tickUI(dt); updateDoors(dt); }
  if (!paused || !S.once) { animEnemy(paused ? 0 : dt, S.t); for (const k of [may, chars.grandpa, chars.mom]) if (k && k.visible) k.mix.update(paused ? 0 : dt); } if (S.run && !S.title) { if (may?.visible && S.ph >= 11) faceMay(pl.x, pl.y); placeCamera(dt, S.t); if (!E.scareLight) placeFlash(dt, S.t); else { E.cam.getWorldDirection(cd); E.flash.position.copy(E.cam.position).addScaledVector(cd, -.25); E.flash.position.y -= .34; E.flash.target.position.copy(E.cam.position).addScaledVector(cd, .62); E.flash.target.updateMatrixWorld(); E.flash.shadow.autoUpdate = true; E.flash.intensity = 3.2; } } else if (!E.scareLight) E.flash.intensity = 0;
  if (E.cine && S.dead) E.cine(0); updateVisibility(); lights(paused ? 0 : dt, S.t); updateDynamics(); const v = n => rooms[n].g.visible; E.scene.backgroundIntensity = v('living') || v('kitchen') || v('bedroom') ? E.bg : 0; if (tree) tree.visible = v('living'); for (const g of W.gifts) g.visible = v('living'); W.adv.visible = W.j1.visible = v('living'); W.front.visible = v('hall'); W.trunk.visible = W.hh.visible = W.mm.visible = v('hall'); for (const b of W.bells) b.visible = v('cellar'); W.box.visible = W.lid.visible = W.d1.visible = W.sheet.visible = v('cellar'); let bm = null, bd = 25; for (const m of mirrors) { m.live = false; m.visible = v('bedroom'); if (E.room === 'bedroom' || S.title) { const d = m.position.distanceTo(E.cam.position); if (d < bd) { bd = d; bm = m; } } } for (const m of mirrors) m.visible = v('bedroom') && m === bm; if (bm) bm.live = true;
  if (snow) { const p = snow.geometry.attributes.position, a = p.array, w = S.t; for (let i = 0; i < a.length; i += 3) { a[i + 1] -= dt * (.55 + (i % 7) * .06); a[i] += Math.sin(w * .6 + i) * dt * .18; if (a[i + 1] < (i % 9 === 6 ? 3.4 : 0)) a[i + 1] += i % 9 === 6 ? 4 : 4.5; } p.needsUpdate = true; snow.visible = v('living') || v('kitchen') || v('bedroom'); }
  if (S.run) hud(dt); if (!window.NORENDER) render(S.t);
}
function adapt(now) { const d = now - (adapt.l || now); adapt.l = now; if (d > 0 && d < 200) { ft += (d - ft) * .05; if (++fc > 90) { fc = 0; const q = E.q || 1; const lo = isTouch ? .42 : .5; if (ft > 27 && E.scale > lo * q) { E.scale = Math.max(lo * q, E.scale * .86); resize(); } else if (ft < 15.5 && E.scale < q * (isTouch ? .9 : 1)) { E.scale = Math.min(q * (isTouch ? .9 : 1), E.scale * 1.08); resize(); } } } }
// ------------------------------------------------------------ controls and menus
const ui = {key(c) {
  if (c === 'Escape' || c === 'KeyP') { if (U.open && U.open !== '#pause') return close(); return S.paused ? resume() : pause(); } if ($('#black').classList.contains('on')) return tapBlack(); if (U.open) { if (c === 'KeyE' || c === 'KeyJ') { if (U.open === '#doc' || U.open === '#jour') close(); } return; }
  if (!S.run || S.dead) return; if (c === 'KeyE') act(); if (c === 'KeyF' && pl.hasFlash && !pl.hide) { pl.flash = !pl.flash; sfx('switch', .5); } if ((c === 'KeyC' || c === 'ControlLeft') && !pl.hide) pl.crouch = !pl.crouch; if (c === 'KeyJ' && !E.cine) journal();
}};
function pause() { if (!S.run || S.dead) return; S.paused = true; show('#pause'); } function resume() { S.paused = false; if (U.open) close(); }
function settings() {
  let o = {s: 1, v: .9, b: 1.25, q: 1}; try { Object.assign(o, JSON.parse(localStorage.getItem('door25o') || '{}')); } catch (e) {} const ap = () => { inp.sens = o.s; setVol(o.v); E.post.bright = o.b; E.q = o.q; E.scale = o.q * (isTouch ? .8 : 1); resize(); try { localStorage.setItem('door25o', JSON.stringify(o)); } catch (e) {} }; for (const [i, k] of [['oS', 's'], ['oV', 'v'], ['oB', 'b'], ['oQ', 'q']]) { const e = $('#' + i); e.value = o[k]; e.oninput = () => { o[k] = +e.value; ap(); }; } ap();
  const op = () => { $('#cred').innerHTML = CRED; lay('#opts', true); }; $('#opt').onclick = op; $('#pO').onclick = op; $('#oX').onclick = () => lay('#opts', false); $('#pR').onclick = resume; $('#pL').onclick = () => { S.paused = false; close(); let sv; try { sv = JSON.parse(localStorage.getItem('door25')); } catch (e) {} restore(sv || {cp: S.cp, inv: [...S.inv], F: S.F, read: [...U.read]}); }; $('#pT').onclick = () => { S.paused = false; close(); reset(); stopLoops(.5); titleScene(); try { document.exitPointerLock(); } catch (e) {} };
  $('#help').textContent = isTouch ? '왼쪽 스틱 이동(끝까지 밀면 달리기), 오른쪽 드래그로 시점, 손 버튼 조사, 전구 손전등, 화살표 웅크리기.' : 'WASD 이동, Shift 달리기, C 웅크리기, E 조사, F 손전등, J 기록, Space 숨 참기, Esc 멈춤.'; $('#black').onclick = tapBlack;
}
const CRED = `<b>모델과 소재</b><br>거실 ‘The White Room’, 주방 ‘Country Kitchen’ — Jay-Artist (CC BY 3.0) · 계단 홀 ‘The Wooden Staircase’ — Wig42 (CC BY 3.0) · 침실 ‘Bedroom’ — SlykDrako (CC0) · 스탠드 ‘Little Lamp’ — UP3D (CC0). Benedikt Bitterli의 렌더링 자료를 고쳐 썼습니다.<br>가구와 질감 — Poly Haven (CC0) · 조각상 스캔 ‘Le Transi de René de Chalon’ — threedscans.com · 인물과 동작 — Microsoft Rocketbox (MIT) · 트리 — xmas-tree-kit, andrew (MIT) · three.js (MIT)<br><b>소리</b><br>Kenney, OpenGameArt, Freesound (CC0). 〈고요한 밤〉 F. X. Gruber, 〈Carol of the Bells〉 M. Leontovych 선율을 새로 연주.`;
bindInput($('#c'), ui); $('#c').addEventListener('mousedown', e => { if (e.button === 0 && !isTouch) E.mouseHold = 1; }); addEventListener('mouseup', () => E.mouseHold = 0);
const tb = (id, f, g) => { const e = $(id); e.addEventListener('touchstart', v => { v.preventDefault(); v.stopPropagation(); f(); }, {passive: false}); e.addEventListener('touchend', v => { v.preventDefault(); g && g(); }, {passive: false}); e.addEventListener('click', v => { if (v.detail === 0) f(); }); };
tb('#bE', () => { S.touchE = 1; ui.key('KeyE'); }, () => S.touchE = 0); tb('#bF', () => ui.key('KeyF')); tb('#bC', () => ui.key('KeyC')); tb('#bJ', () => ui.key('KeyJ')); tb('#bP', () => ui.key('Escape'));
$('#c').addEventListener('touchstart', () => { S.holdTouch = 1; }); $('#c').addEventListener('touchend', e => { if (!e.touches.length) S.holdTouch = 0; }); document.addEventListener('visibilitychange', () => { if (document.hidden) { A.c?.suspend?.(); } else A.c?.resume?.(); });
window.G = {endingA, endingB, findPath, close, dist, roomOf, dp, W, later, mirrors, black, S, E, pl, en, U, P, I, doors, door, rooms, run, step, cp, restore, reset, act, at, finale, put, patrol, chase, off, play, caught, hide, titleScene, morning, lookAt, A, inp, keys, get cur() { return cur; }, setMay: m => may = m, may: () => may};
load();
