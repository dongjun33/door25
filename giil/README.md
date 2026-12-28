# 기일(忌日)

1997년 겨울, 눈에 갇힌 할머니 집에서 혼자 제사를 지내는 1인칭 공포 게임입니다. 설치나 빌드가 필요 없는 정적 웹페이지입니다.

- **PC:** WASD 이동, 마우스 시점, E 조사, F 손전등, Shift 달리기, C 살금살금, Space 숨 참기
- **폰:** 왼쪽을 밀어 이동(살짝 밀면 조용히), 오른쪽을 밀어 둘러보기, 단추로 손전등과 숨 참기
- 갑작스러운 큰 소리와 깜빡이는 빛, 죽은 아이에 관한 이야기가 나옵니다. 이어폰을 권합니다.
- 결말은 3개입니다.

내 컴퓨터에서 실행하려면 이 폴더에서 `python3 -m http.server`를 켠 뒤 `http://localhost:8000`을 여세요.

## 구성

- `index.html` 화면, `js/game.js` 진행과 조작, `js/guest.js` 그것의 AI와 동작, `js/engine.js` 렌더링, `js/audio.js` 소리
- `mesh.json`, `house.json` 블렌더에서 내보낸 모델, `lm_*.jpg` 블렌더 Cycles로 구운 빛, `tex/` 재질, `snd/` 소리

## 출처

- 모델, 재질, 소리는 직접 만들었습니다. 액자와 영정 속 인물은 MakeHuman 기본 모델(CC0)로 만든 가상의 사람입니다. 속삭임은 eSpeak NG로 만든 뒤 가공했습니다.
- 삼촌 목소리: 실제 성우가 아니라 AI 음성 합성입니다. Qwen3-TTS 1.7B(Alibaba Qwen, [Apache-2.0](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base))로 만든 뒤 옛날 유선 전화 소리로 가공했습니다.
- 3D 엔진: three.js (MIT, jsDelivr에서 불러옴)
- 글꼴: 나눔명조, 나눔손글씨 붓, 송명, Yuji Boku, Yuji Syuku (SIL OFL)
