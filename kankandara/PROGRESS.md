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
- [x] 4 조명, 소리, 연출
- [x] 5 AI 친구, 난이도 (자동 플레이 14가지 상황 통과)
- [x] 6 파티 (연결, 대기실, 이탈, 전멸, 대기실로 돌아가기. 로컬 중계로 확인. 실제 공개 중계는 작업 환경에서 막혀 미확인)
- [x] 7 최적화, 점검, 배포 (https://dongjun33.github.io/door25/kankandara/ 에서 처음부터 엔딩까지 완주 확인. 실제 기기의 프레임과 공개 중계 접속은 미확인)

## 파일 지도
- `index.html`, `style.css` — 화면. `src/client/main.js`(메뉴·설정·되풀이), `game.js`(진행 중 화면), `cuts.js`(컷신), `ui.js`, `audio.js`, `lobby.js`, `net.js`, `mqtt.js`, `session.js`
- `src/sim/` — `sim.js`(진행 대본), `monster.js`, `friend.js`, `bot.js`(시험용 자동 플레이어)
- `src/client/gfx.js` 재질·그림자·안개·후처리, `mood.js` 구간별 색, `forest.js`·`stage.js`·`house.js`·`classroom.js` 장소, `kk.js` 괴물 움직임, `human.js` 사람 움직임(`mocap.js` 걷기·뛰기 동작 기록, `vault.js` 울타리 넘기와 걸리기)
- `tools/blender/*.py` 모델 제작, `tools/opt.mjs` GLB 줄이기, `tools/snd.py` 소리 합성, `tools/fonts.py` 글꼴 줄이기(대사를 고치면 다시 돌린다), `tools/map/gen_map.mjs` 맵 생성
- `models/` — 압축하지 않은 GLB 원본(로블록스로 옮길 때 쓴다). 게임은 읽지 않는다
- 시험: `tools/test/all.sh [판 수]`(화면 없이 규칙 전체), `tools/test/solo.cjs`(브라우저에서 혼자 하기 완주), `tools/test/party.cjs`(브라우저 여러 개 파티), 주소 뒤 `?auto=A&from=night2&steps=2&q=0`(A·B·C·D 자동 플레이)

## 기록
- 그림자를 그린 뒤 사람 재질이 돌아오지 않아 새하얗게 보이던 오류를 고침(gfx.js `shadow`).
- 엿보는 나무는 사람·친구·사당에 가리지 않는 신목 가운데서 고른다(sim.js `peekTree`).
- 마을 어른 둘은 서양인처럼 보이던 모델을 바꿨다(man1 = Male_Adult_14 + Business_Male_02 얼굴, man2 = Gardener_Male_01 + Male_Adult_10 얼굴).
- 방울이 전체 삼각형의 60%였다. 9m 안에서만 제 모양으로 그리고 멀면 간단한 공으로 바꾼다(stage.js). 낮은 화질 기준 59만 → 19만.
- 손전등은 `gripTorch`(human.js)가 손가락을 감아 쥐게 한다. 두 소년의 손목은 원본의 긴소매 단이 접혀 있어 `wrist`(people.py)로 편다.
- 괴물 눈 화면에서는 움직이는 사람과 불빛이 희미하게 빛난다(game.js `life`).
- 첫째 밤에는 괴물 재질만 하늘빛을 2.8배 받는다(mood.js `kk`, gfx.js `uSkyK`). 나무 그늘에서도 얼굴이 읽히게 하려는 것.
- 마지막 트럭은 산길(`trail`)을 따라 내려간다(cuts.js `final`). 길 밖으로 보내면 풀에 묻힌다.

- 거미 문양을 새하얀 도안에서 누런 붓 그림(먹 번짐, 다리 여섯)으로 바꿨다. 그리는 코드는 `tools/blender/crest.py`, 결과는 `assets/tex/crest.webp`와 `print.webp`. 대사도 '하얀'을 뺐다. 이 시리즈의 집안마다 문양이 하나씩 있다는 설정이라 뒤 작품에서도 같은 붓 방식으로 그린다.
- 울타리 대사: 철조망이 안쪽으로 휜 까닭을 분명히 했다("이거, 왜 안쪽으로 휘어 있어?" / "…못 나오게 하려고.").
- 예고편(1분 32초, 1920×1080): `tools/trailer/`. `render.cjs`가 `shots.js`·`list.js`의 장면을 프레임으로 찍고, `edit.py`가 잇고(1부 옛 방송 화면, 자막, 제목), `sound.py`가 소리를 만든다. 완성 영상은 저장소에 넣지 않았다. 괴물의 하반신과 결말은 넣지 않는다.
- 설정: **건드리면 안 되는 것(금기)이 여럿 있고 일곱 집이 하나씩 나눠 맡는다.** 상자의 문양 일곱은 그 집들이고, 거미 집(마에지마)이 맡은 것이 칸칸다라다. 잎 세 장 집은 할머니 집 문발·도시락과 상자 옆면에 흔적이 있다(다음 작품 후보). 할머니가 전화하는 상대도 다른 집이다.
- 사람 움직임을 바꿨다. 걷기·뛰기·서 있기는 Rocketbox 동작 기록(`tools/blender/mocap.py` → `assets/mocap.json`), 울타리는 실제 밧줄 자리(`stage.js ropeAt`)에 손발을 붙여 오르고 뛰어내린다(`vault.js`). 넘는 시간 2.3 → 2.8초. 1인칭 시점은 머리뼈를 따라간다. 옆에서 보는 점검 장면은 `tools/trailer/motion.js`(`LIST=motion`).
- 파티 버그 수정: 위치가 한 번에 6m 넘게 벌어지면 방장이 계속 거절해 손님이 멈추던 것 → 끊긴 시간만큼 받아 주고, 그래도 멀면 되돌려 놓는다(`sim.js input`). 시험: `party.cjs`의 `"q":"&nortc=1"`(중계만), `"block":1`(직접 연결이 막힌 인터넷), `"cut":1`(도중에 직접 연결 끊김) 모두 엔딩까지 통과. 실제 공개 중계와 실제 휴대폰은 여전히 미확인.

## 남은 일 (다음에 이어서 한다면)
- 실제 휴대폰·태블릿에서 프레임, 발열, 소리 크기를 재고 `V.setQ`의 화질 단계를 맞춘다.
- 서로 다른 통신망에서 방 코드로 접속해 본다(공개 중계 세 곳, STUN).
- 사람 셋이 실제로 해 보고 둘째 밤 난이도(`data/monster.json` n2, `data/rules.json`)를 맞춘다.
