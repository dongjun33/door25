# 마지막 세대

철거 전날 밤 새벽 2시 47분, 이주가 끝난 복도식 아파트 한빛아파트 104동을 걷는 1인칭 한국식 리미널 스페이스 공포 게임입니다. 관리사무소 방송과 「야간 입주민 수칙」을 따라 사라진 1204호를 찾아갑니다. 설치나 빌드가 필요 없는 정적 웹페이지입니다.

- **PC:** WASD 이동, 화면을 클릭하고 마우스로 시점, E 살펴보기, F 손전등, Shift 달리기, Tab 휴대폰(수칙 다시 보기), P 또는 Esc 멈춤
- **폰:** 왼쪽을 밀어 이동, 오른쪽을 밀어 둘러보기, 단추로 살펴보기와 손전등
- 깜빡이는 빛과 갑작스러운 소리가 나옵니다. 이어폰을 권합니다.
- 결말은 2개입니다. 기록은 플레이한 브라우저에만 저장됩니다.

내 컴퓨터에서 실행하려면 이 폴더에서 `python3 -m http.server`를 켠 뒤 `http://localhost:8000`을 여세요.

## 구성

- `index.html` 화면, `js/game.js`와 `js/chapters.js` 진행, `js/main.js` 메뉴와 설정, `js/world.js` 공간과 이불, `js/engine.js` 렌더링, `js/audio.js` 소리
- `assets/geo/` 블렌더에서 내보낸 모델, `assets/lm/` 블렌더 Cycles로 구운 빛, `assets/tex/` 재질과 간판, `assets/snd/` 소리와 음성

## 출처

- 모델, 재질, 효과음은 직접 만들었습니다.
- 목소리: 실제 성우가 아니라 AI 음성 합성입니다. Supertonic 3(Supertone Inc., 모델 라이선스 [OpenRAIL-M](https://huggingface.co/Supertone/supertonic-3/blob/main/LICENSE))로 만든 뒤 방송 스피커, 전화, 문 너머 소리로 가공했습니다.
- 음악: 〈즐거운 나의 집〉(H. Bishop), 〈엘리제를 위하여〉(L. v. Beethoven)를 새로 합성했습니다. 두 곡 모두 저작권이 소멸했습니다.
- 3D 엔진: three.js (MIT, `lib/`에 포함)
- 글꼴: 송명, 나눔고딕, 나눔명조 등 구글 폰트의 한글 글꼴 (SIL OFL)
