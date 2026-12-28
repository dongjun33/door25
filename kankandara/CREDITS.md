# 〈칸칸다라〉 사용 소재와 라이선스

모든 소재는 다시 배포할 수 있는 라이선스(CC0, MIT, SIL OFL)만 썼습니다. 받기 전에 배포처의 라이선스 파일을 직접 확인했습니다.
일본 인터넷 괴담에서 이름과 큰 줄기만 빌렸고, 대사·인물 이름·지명·그림·문양은 새로 만들었습니다. 문양은 실제 가문의 것이 아닙니다.

## 모델과 재질

| 이름 | 쓰인 곳 | 가져온 주소 | 라이선스 |
|---|---|---|---|
| Pine Forest — Poly Haven | 소나무·전나무·묘목·고사리·풀·바위·통나무·그루터기, 숲 바닥 재질 | https://polyhaven.com/collections/pine_forest (Babylon.js 공식 저장소 https://github.com/BabylonJS/Assets 의 `meshes/PineForest`, 폴더 안 LICENSE.txt에 CC0 명시) | CC0 1.0 |
| Rock023 — ambientCG | 바위 질감 | https://ambientcg.com/view?id=Rock023 (Terrain3D 저장소 https://github.com/TokisanGames/Terrain3D 데모) | CC0 1.0 |
| Plywood, Old Wooden Floor 02 — Poly Haven | 나무 질감 | https://polyhaven.com/a/plywood · https://polyhaven.com/a/old_wooden_floor_02 | CC0 1.0 |
| Television 01, Vintage Grandfather Clock 01, Wooden Bucket 01, Tea Set 01, Brass Candleholders 01, Round Spectacles — Poly Haven | 할머니 집 소품, 안경 | https://polyhaven.com/a/Television_01 · https://polyhaven.com/a/vintage_grandfather_clock_01 · https://polyhaven.com/a/wooden_bucket_01 · https://polyhaven.com/a/tea_set_01 · https://polyhaven.com/a/brass_candleholders_01 · https://polyhaven.com/a/round_spectacles | CC0 1.0 |
| Microsoft Rocketbox Avatar Library | 사람 일곱 명과 칸칸다라의 바탕 몸. 얼굴·옷·머리·팔을 Blender에서 고쳤습니다. 걷기·뛰기·서 있기 동작 기록도 여기서 뽑았습니다(`assets/mocap.json`) | https://github.com/microsoft/Microsoft-Rocketbox | MIT |

울타리, 방울, 사당, 상자, 단지, 막대, 문양, 부적, 돌등, 돌부처, 우물, 도리이, 숯가마, 전봇대, 간판, 등불, 손전등, 게다, 트럭, 할머니 집, 교실, 칸칸다라의 뱀 몸은 `tools/blender/`의 스크립트로 직접 만들었습니다.
유래를 들려주는 먹그림도 `tools/blender/ink.py`로 직접 그렸습니다.

## 소리

| 이름 | 쓰인 곳 | 가져온 곳 | 라이선스 |
|---|---|---|---|
| 〈하교시각〉(이 저장소의 `gekou/`)에 들어 있는 효과음: 사슬, 삐걱임, 찢는 소리, 풀벌레, 숨, 심장, 비명 | 가공해서 재료로 사용 | OpenGameArt.org (`gekou/credits.txt` 참고) | CC0 1.0 |
| 〈기일〉(이 저장소의 `giil/`)에 들어 있는 직접 만든 소리: 천, 서랍, 신음, 비명, 바람 | 가공해서 재료로 사용 | 이 저장소 주인이 만든 소리 | 직접 제작 |

방울, 비늘 끄는 소리, 발소리, 나뭇가지, 매미, 숲 바람, 추격 음악, 엔딩 음악은 `tools/snd.py`로 직접 합성했습니다.

## 글꼴

| 이름 | 쓰인 곳 | 가져온 주소 | 라이선스 |
|---|---|---|---|
| Nanum Myeongjo (NAVER, Sandoll) | 본문 | https://fonts.google.com/specimen/Nanum+Myeongjo | SIL OFL 1.1 |
| East Sea Dokdo (YoonDesign) | 제목, 붓글씨 | https://fonts.google.com/specimen/East+Sea+Dokdo | SIL OFL 1.1 |
| Yuji Syuku, Yuji Boku (Kinuta Font Factory) | 일본 글자, 간판과 부적 | https://fonts.google.com/specimen/Yuji+Syuku · https://fonts.google.com/specimen/Yuji+Boku | SIL OFL 1.1 |

글꼴은 필요한 글자만 남기고 줄였습니다. npm의 @fontsource 꾸러미에서 받았습니다.

## 프로그램

| 이름 | 주소 | 라이선스 |
|---|---|---|
| three.js r180 | https://github.com/mrdoob/three.js | MIT |
| meshoptimizer (디코더) | https://github.com/zeux/meshoptimizer | MIT (`lib/meshopt.LICENSE.md`) |

방을 만들 때는 누구나 쓸 수 있는 공개 MQTT 중계(broker.emqx.io, broker.hivemq.com, test.mosquitto.org)와 공개 STUN 서버(Google, Cloudflare)를 연결용으로만 씁니다. 중계를 지나는 내용은 방 코드로 만든 열쇠로 암호화합니다.

## MIT 라이선스 전문 (Microsoft Rocketbox, three.js)

Microsoft Rocketbox: Copyright (c) 2020 Microsoft
three.js: Copyright © 2010-2025 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
