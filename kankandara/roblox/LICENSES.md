# 로블록스로 옮긴 소재의 라이선스 (2026-12-31 다시 확인)

모두 상업적으로 써도 되는 것만 옮겼다. "원문 확인"은 이번에 배포처의 라이선스 파일을 직접 열어 본 것이다.
Poly Haven과 ambientCG 누리집은 이 작업 환경에서 열리지 않아, 그 소재를 다시 배포하는 공식 저장소의 라이선스 파일로 확인했다.

| 소재 | 옮긴 곳 | 라이선스 | 상업적 사용 | 확인한 방법 |
|---|---|---|---|---|
| Pine Forest (Poly Haven) | forest.glb의 소나무·전나무·묘목·고사리·풀·바위·통나무·그루터기, 재질 bark_p·bark_f·leaf·fern·grass·log·stump·root·ground_leaf·ground_soil·ground_path·dirt | CC0 1.0 | 됨 | 원문 확인: BabylonJS/Assets `meshes/PineForest/LICENSE.txt` |
| Rock023 (ambientCG) | 재질 rock | CC0 1.0 | 됨 | 원문 확인: TokisanGames/Terrain3D `project/demo/assets/textures/asset_licenses.txt` (Rock023이 적혀 있고 전부 CC0) |
| Plywood, Old Wooden Floor 02 (Poly Haven) | 재질 wood·board·beam·floor 등 나무 무늬 | CC0 1.0 | 됨 | 간접 확인: `gekou/credits.txt`. Poly Haven은 모든 소재가 CC0이다(위 LICENSE.txt에도 같은 말이 있다). 소재 페이지는 열어 보지 못함 |
| Television 01, Vintage Grandfather Clock 01, Wooden Bucket 01, Tea Set 01, Brass Candleholders 01 (Poly Haven) | house.glb, class.glb | CC0 1.0 | 됨 | 원문 확인: polyhaven.com/license (모든 소재가 CC0, 상업적 사용 가능). Television 01의 페이지가 있는 것도 봄. 나머지 넷은 `gekou/credits.txt`로 확인 |
| Round Spectacles (Poly Haven) | 사람 모델의 안경 | CC0 1.0 | 됨 | 간접 확인(위와 같음) |
| Microsoft Rocketbox Avatar Library | 사람 7명, 칸칸다라의 바탕 몸, 걷기·뛰기·서 있기 동작(`Mocap.luau`) | MIT, Copyright (c) 2020 Microsoft | 됨. 저작권 문구와 전문을 게임 안에 넣어야 함 | 원문 확인: microsoft/Microsoft-Rocketbox `LICENSE.md` |
| 울타리·방울·사당·상자·부적·돌등·우물·도리이·트럭·집·교실·뱀 몸·먹그림 | props·stage·house·class·kk_tail, textures/ui/ink*, crest | 직접 제작 | 됨 | 만드는 스크립트가 `kankandara/tools/blender/`에 있음 |
| 상자 안 다른 집의 무늬 다섯 | textures/ui/brand1~5 | 직접 제작(코드로 그림) | 됨 | `roblox/tools/build/brand.html` |
| 땅의 모양, 나무 자리, 규칙, 대사 | ground.glb, src/ | 직접 제작 | 됨 | 이 저장소 |
| 제목 그림 | textures/ui/title.png | 글꼴 East Sea Dokdo, SIL OFL 1.1 (글꼴로 만든 그림은 자유) | 됨 | 글꼴 파일 자체는 옮기지 않음 |
| 간판·부적의 글자 | print 재질 | 글꼴 Yuji Syuku·Yuji Boku, SIL OFL 1.1 | 됨 | 위와 같음 |
| 소리: 합성한 것 | 방울, 발소리, 음악, 숲 소리 등 | 직접 제작 | 됨 | `tools/snd.py`, `roblox/tools/build/synth.py`, `roblox/tools/build/later.html`(둘째 밤) |
| 소리: 〈기일〉에서 가져온 녹음(천, 신음 등) | cloth, moan, strain 등 | 직접 제작 | 됨 | `giil/README.md`에 "직접 만들었습니다"라고 적혀 있음 |

## 옮기지 않은 것
- 웹판이 〈하교시각〉(`gekou/`)에서 가져다 쓴 녹음(사슬, 삐걱임, 찢는 소리, 풀벌레, 숨, 심장, 비명). `gekou/credits.txt`에는 "OpenGameArt.org, CC0"라고만 적혀 있고 **낱개의 원본 주소가 없어 다시 확인할 수 없었다.** 그래서 계산으로 새로 합성한 소리로 바꿨다(`tools/build/synth.py`). 둘째 밤의 `amb_night2`, `creak`, `static`도 같은 까닭으로 새로 합성했다(`tools/build/later.html`). 웹판과 소리가 조금 다르다.
- 글꼴 파일. 로블록스는 자기 글꼴만 쓸 수 있다.
- three.js, meshoptimizer, 공개 MQTT·STUN 서버. 로블록스판에는 필요 없다.

## 게임 안 표시
로비 > 만든 사람들. 문구는 `src/shared/Credits.luau`에 있다. Rocketbox의 저작권 문구와 MIT 전문을 지우지 말 것.
