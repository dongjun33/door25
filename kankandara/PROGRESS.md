# 〈칸칸다라〉 진행 기록

이 파일만 읽고 이어서 작업할 수 있게 유지한다. 작업 브랜치: `claude/kankandara` (배포는 main의 `/kankandara/`).
**`kankandara/` 밖의 다른 게임(gekou, giil, 루트)은 절대 수정하지 않는다.**

## 큰 결정
- 빌드 없는 정적 ES 모듈 + three.js r180. 설치 없이 GitHub Pages에서 바로 실행된다.
- **sim(진행 관리)과 client(표시)를 분리.** `src/sim`은 three.js를 모르는 순수 JS. 방장 기기에서만 돌고, 혼자 하기도 같은 경로(로컬 방장)를 쓴다.
- 옮길 수 있는 것은 전부 `data/*.json` (맵, 대사, 수치, 힌트, 엔딩).
- 좌표: x 동쪽, z 남쪽(+), 북쪽으로 올라간다. 산 입구 z=150, 울타리 z=22, 사당 (0,-34).
- 인물 자리 3개: 0 스스무(욱하는 성격, 아버지와 싸움), 1 히로시(조심스러움, 안경), 2 유타카(농담). 혼자면 플레이어는 1번, B는 0번.
- 접속: 공개 MQTT 중계로 신호 교환 → WebRTC 데이터 채널. 안 되면 암호화한 중계로 대체, 그것도 안 되면 이유 표시.
- 에셋: Poly Haven/ambientCG/OGA/Freesound 사이트는 작업 환경에서 막힘. 대신 Babylon.js 공식 저장소의 Poly Haven Pine Forest(CC0), door25에 이미 있던 CC0 소재, Microsoft Rocketbox(MIT), 직접 제작을 쓴다. 비공식 미러는 쓰지 않는다.

## 단계
- [x] 1 설계와 데이터
- [x] 2 회색 상자로 혼자 완주
- [x] 3 모델 제작 (칸칸다라, 숲, 사당, 할머니 집, 교실, 인물 7, 트럭)
- [ ] 4 조명, 소리, 연출 (소리·연출은 들어감, 장면별 마무리 점검 중)
- [ ] 5 AI 친구, 난이도
- [ ] 6 파티 (연결·대기실·이탈 처리 됨, 로컬 중계로 2인·3인 완주 확인. 실제 공개 중계는 이 환경에서 막혀 미확인)
- [ ] 7 최적화, 점검, 배포

## 파일 지도
- `index.html`, `style.css` — 화면. `src/client/main.js`(메뉴·설정·되풀이), `game.js`(진행 중 화면), `cuts.js`(컷신), `ui.js`, `audio.js`, `lobby.js`, `net.js`, `mqtt.js`, `session.js`
- `src/sim/` — `sim.js`(진행 대본), `monster.js`, `friend.js`, `bot.js`(시험용 자동 플레이어)
- `src/client/gfx.js` 재질·그림자·안개·후처리, `mood.js` 구간별 색, `forest.js`·`stage.js`·`house.js`·`classroom.js` 장소, `kk.js` 괴물 움직임, `human.js` 사람 움직임
- `tools/blender/*.py` 모델 제작, `tools/opt.mjs` GLB 줄이기, `tools/snd.py` 소리 합성, `tools/fonts.py` 글꼴 줄이기(대사를 고치면 다시 돌린다), `tools/map/gen_map.mjs` 맵 생성
- 시험: `tools/test/all.sh [판 수]`(화면 없이 규칙 전체), `tools/test/party.cjs`(브라우저 여러 개 파티), 주소 뒤 `?auto=A&from=night2&steps=2&q=0`(A·B·C·D 자동 플레이)

## 기록
- 그림자를 그린 뒤 사람 재질이 돌아오지 않아 새하얗게 보이던 오류를 고침(gfx.js `shadow`).
- 엿보는 나무는 사람·친구·사당에 가리지 않는 신목 가운데서 고른다(sim.js `peekTree`).
