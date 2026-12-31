# Studio에 넣는 순서

노트북의 Claude가 읽는 문서다. 1부를 위에서부터 차례로 한다. 사용자는 컴퓨터를 잘 모르므로 터미널 작업을 시키지 않는다.
사용자가 마우스로 해야 하는 일은 2부(가~마)에 따로 있다. 필요한 때에 그 항목만 보여 준다.

- 먼저 `PROGRESS.md`를 읽는다. 무엇이 확인되었고 무엇이 아직인지 거기 있다.
- 다 되었을 때의 모습은 `preview/night1.jpg`(자리와 구도를 보는 그림이다. 색과 밝기는 로블록스에서 다르다).
- 여기 적힌 메뉴 이름은 2026-12-30 공식 문서 기준이다. 다르면 https://create.roblox.com/docs 를 다시 본다.

---

# 1부. Claude가 하는 일

## 1. 장소 열기
1. 저장소를 최신 main으로 받는다.
2. `kankandara/roblox/door25.rbxl`을 Studio로 연다. 코드가 모두 들어 있는 장소 파일이다. (사용자가 두 번 눌러 여는 방법은 2부 가)
3. Studio MCP로 연결한다(2부 나). `search_game_tree`로 아래가 있는지 본다.

| 자리 | 원본 폴더 |
|---|---|
| ReplicatedStorage.Shared | `src/shared` |
| ServerScriptService.Server | `src/server` |
| StarterPlayer.StarterPlayerScripts.Client | `src/client` |
| ServerStorage.Install | `src/tools/Install.luau` |

이미 있는 장소에 넣고 싶다면, 이 파일을 열어 위 네 개와 Players·Lighting·Workspace·StarterPlayer 속성(`default.project.json`)을 옮긴다.

**코드를 고칠 때:** 저장소의 `src/`를 고치고, 같은 내용을 Studio의 스크립트에도 `multi_edit`로 넣는다. 둘이 달라지면 안 된다.

## 2. 먼저 게임을 비공개로 올린다
가져온 모델과 소리는 게임을 가진 계정의 것이 되어야 한다. 사용자에게 2부 다를 부탁한다.

## 3. 모델 가져오기 (15개)
`models/`에서 이 10개만 먼저 가져온다: `kankandara susumu hiroshi yutaka man1 man2 forest props stage ground` (전부 `.glb`)

MCP에는 GLB를 가져오는 도구가 없다. 사용자에게 2부 라를 부탁하거나, 화면을 조작할 수 있으면 직접 한다.

| 설정 | 값 | 까닭 |
|---|---|---|
| Scale Unit | **Studs** | 모든 파일을 1m = 3.57스터드로 미리 바꿔 두었다 |
| Keep Zero Influence Bones | **켬** | 뼈대가 있는 여섯(칸칸다라와 사람 다섯). 꺼지면 뼈가 빠진다 |
| Rig Type | Custom | 같은 여섯 |
| Merge Meshes | 끔 | 재질별로 나뉘어 있어야 한다 |
| Ignore Vertex Colors | 끔 | 땅과 나무의 얼룩이 정점 색에 있다 |
| Import Only As Model, Upload to Roblox, Add to Workspace, Set Pivot to Scene Origin | 켬 | 기본값 |
| Insert Using Scene Position, Anchored, Make Double Sided | 끔 | 기본값 |
| World Forward / World Up | Front / Top | 기본값 |

- 작업 공간에 어디에 떨어지든 괜찮다. 옮기거나 돌리거나 이름을 바꾸지 않는다. 다음 단계의 스크립트가 바로잡는다.
- 한꺼번에 하다가 멈추면 두세 개씩 나눠서 한다.
- 나머지 다섯(`house class fumi mother kk_tail`)도 같은 방법으로 가져온다. `fumi mother kk_tail`은 뼈대가 있다.
- 지금 맵에는 15개가 이미 들어 있다. 번호는 `asset_ids.json`에 있으니 다시 올리지 않는다.

## 4. 모델 정리
`execute_luau`(datamodel_type Edit)로 돌린다.

```lua
return require(game.ServerStorage.Install).models()
```

- 이름, 크기, 방향을 표와 견줘 맞추고 `ReplicatedStorage.Assets.kankandara.models`로 옮긴다. 여러 번 돌려도 된다.
- 결과에 "정리하지 못했다", "다르다"가 있으면 멈추고 그 모델부터 살핀다. "돌아간 채 들어와서"는 정상이다.
- 권한 오류가 나면 `src/tools/Install.luau`의 내용 전체를 `execute_luau`에 붙이고 마지막 줄만 `return Install.models()`로 바꿔 돌린다.
- 그림이 안 붙은 메시가 있으면 `textures/textures.json`에서 그 메시의 그림을 찾아 `textures/`의 파일로 채운다.
  원래는 GLB 안에 그림이 들어 있어 저절로 붙는다. 법선 맵은 OpenGL 방식(+Y)이다.

## 5. 소리 넣기 (52개)
`sounds/`의 파일을 모두(저장소에 없는 WAV는 `tools/build/later.html`로 만든다) 올린다(2부 마). 한 달에 본인 인증 계정 2,000개, 아니면 100개까지다.
올린 뒤 Asset Manager에서 전부 골라 Insert하면 Workspace에 Sound로 들어온다. 이름이 파일 이름과 같으면 된다. 그다음:

```lua
return require(game.ServerStorage.Install).sounds()
```

이름이 달라졌으면 번호로 직접 줄 수 있다: `sounds({ bell_s = 123, bell_m = 456 })`.
심사 중인 소리는 잠시 안 들린다. 이름, 쓰임, 크기, 반복은 `sounds/sounds.json`에 있다.

## 6. 그림 넣기
`textures/ui/title.png`(제목)만 있으면 된다. 저장소가 공개라서 `upload_image`에 이 주소를 주면 된다.

`https://raw.githubusercontent.com/dongjun33/door25/main/kankandara/roblox/textures/ui/title.png`

```lua
return require(game.ServerStorage.Install).images({ title = 받은번호 })
```

없으면 제목이 글자로 나온다. 같은 방법으로 `ink1~5`, `crest`, `brand1~5`도 넣는다. 번호는 `asset_ids.json`에 있다.

## 7. 조명과 전체 점검
```lua
local I = require(game.ServerStorage.Install)
return I.lighting() .. "\n" .. I.check()
```
빠진 것이 하나도 없어야 한다. 엔딩까지 가려면 15개가 모두 필요하다.
"안 됨"이라고 나온 조명 속성은 Lighting의 속성 창에서 바꾼다. 끝나면 저장한다.

## 8. 글꼴 고르기
공식 문서에는 어느 글꼴에 한글이 있는지 적혀 있지 않다. 지금 값(Merriweather)은 자리만 잡아 둔 것이다.

1. `return require(game.ServerStorage.Install).fonts()` → `screen_capture`로 찍는다. 모든 글꼴로 한글이 나온다.
2. 한글이 네모나 똑같은 기본 고딕으로 나오는 글꼴은 뺀다. 자막은 읽기 쉬운 명조나 고딕, 제목은 붓글씨 느낌이 있으면 그것으로 고른다.
3. `src/shared/Config.luau`의 `fonts.body`, `fonts.title`을 저장소와 Studio 양쪽에서 고친다.
4. `return require(game.ServerStorage.Install).fonts(false)`로 견본을 지운다.

## 9. 혼자 돌려 보기
`start_stop_play`로 시작한다. Studio에서는 서버를 옮기지 않고 같은 자리에서 바로 시작한다.
순서: 알겠습니다 → 혼자 하기 → 첫째 밤 → 할머니 집 → 둘째 밤 → 엔딩 → 결과 화면 → 로비로.
조작: WASD, 마우스, Shift 달리기, E 상호작용, F 손전등, Space 건너뛰기, P 메뉴.

`get_console_output`에 빨간 오류가 없어야 한다. 아래를 차례로 찍어 본다.

| 볼 것 | 맞는 모습 | 틀리면 |
|---|---|---|
| 로비 | 등롱이 켜진 산길, 내 아바타가 걸어 다닌다 | 땅이 없으면 7번 점검부터 |
| 땅과 나무 | 흙길과 나무껍질에 무늬가 있고 얼룩이 보인다 | 정점 색이나 그림이 빠졌다 → 3번 설정 |
| 잎과 머리카락 | 가장자리가 잎 모양으로 뚫려 있다 | SurfaceAppearance의 AlphaMode가 Transparency인지 |
| 사람 | 서고 걷고, 얼굴과 손이 제자리 | 뒤틀리면 Keep Zero Influence Bones, `client/lib/Rig.luau` |
| 칸칸다라 | 팔이 여섯, 나무를 타고 줄에 매달린다 | 위와 같음 |
| 가까이 있는데 사라지는 몸 | 없어야 한다 | 뼈로 멀리 움직인 메시가 잘리는 것 → 루트 파트를 몸 가까이 옮긴다(`Rig.luau`) |
| 밝기 | 손전등 없이도 길의 윤곽은 보이고, 손전등이 확실히 밝다 | `client/kankandara/Mood.luau` 맨 위 `Mood.TUNE` |
| 달빛 방향 | 산 입구에서 볼 때 앞쪽 왼편에서 온다 | 같은 파일 |
| 소리 | 발소리, 방울, 숲 소리, 칸칸다라의 숨 | `sounds/sounds.json`의 크기 |
| 한글 | 자막과 단추가 네모로 나오지 않는다 | 8번 |

웹판과 견주려면 https://dongjun33.github.io/door25/kankandara/ 를 나란히 연다.

## 10. 휴대폰과 여러 명
- 휴대폰: Studio의 기기 에뮬레이터(Device)에서 휴대폰과 태블릿을 하나씩. 왼쪽 조이스틱, 오른쪽 밀어 보기, 손전등 단추, 상호작용 단추가 겹치지 않아야 한다.
- 여러 명: Studio의 서버와 클라이언트 시험(2~3명). 방 만들기 → 코드 → 준비 → 시작. 배역이 서로 다르고 친구가 움직이는 것이 보여야 한다.
- 성능: 휴대폰에서 버벅이면 `Config.qualities.low`의 `near`, `far`, `cover`, `dens`를 줄인다. `auto`는 느리면 스스로 한 단계 낮춘다.

## 11. 실제로 올려서 이동 시험
Studio에서는 서버 이동을 시험할 수 없다. 게임을 비공개로 둔 채 올리고 로블록스 앱에서 해 본다.
1. 혼자 하기: 검은 화면 → 새 서버에서 시작 → 끝나면 로비로.
2. 둘이서: 방 만들기, 코드, 시작. 끝난 뒤 같은 방으로 돌아오는지.
3. 이동이 안 되면 `Config.stayHere = true`로 두고 같은 서버에서 시작하게 한 뒤 원인을 찾는다.
4. 한 판 하던 중에 한 명이 나가도 나머지는 계속되는지.

공개하려면 콘텐츠 등급 질문지에 답해야 한다. 공포, 피 없는 위협 장면, 큰 소리가 있다고 답한다. 공개는 사용자가 정한다.

---

# 2부. 사용자가 마우스로 하는 일

화면의 글자가 조금 다를 수 있습니다. 막히면 그 화면을 사진으로 찍어 Claude에게 보여 주세요.

## 가. 장소 파일 열기
1. 파일 탐색기에서 `door25` → `kankandara` → `roblox` 폴더를 엽니다.
2. `door25.rbxl`을 두 번 누릅니다. 로블록스 Studio가 열립니다.
3. 로그인하라고 하면 평소 쓰는 로블록스 계정으로 합니다.

## 나. Claude와 Studio 잇기
1. Studio에서 **Assistant** 창을 엽니다.
2. 그 창의 **…** 단추를 누르고 **Manage MCP Servers**를 누릅니다.
3. **Enable Studio as MCP server**를 켭니다.
4. 초록 불이 들어오면 이어진 것입니다. 안 들어오면 Claude에게 그 화면을 보여 주세요.

## 다. 비공개로 올리기
1. Studio 왼쪽 위 **File** → **Publish to Roblox**를 누릅니다.
2. 새 게임을 고르고 이름을 적은 뒤 만들기를 누릅니다.
3. 공개 여부를 물으면 **비공개(Private)** 로 둡니다. 다른 사람은 들어올 수 없습니다.

## 라. 모델 가져오기
1. **File** → **Import**를 누릅니다.
2. `kankandara` → `roblox` → `models` 폴더로 갑니다.
3. 키보드의 Ctrl을 누른 채로 아래 10개를 하나씩 누르고 **열기**를 누릅니다.
   `forest`, `ground`, `hiroshi`, `kankandara`, `man1`, `man2`, `props`, `stage`, `susumu`, `yutaka`
4. 목록이 나옵니다. 아래 여섯 개는 이름을 눌러 열고, 오른쪽 설정에서 **Keep Zero Influence Bones**를 켭니다.
   `kankandara`, `susumu`, `hiroshi`, `yutaka`, `man1`, `man2`
5. 모든 항목에서 **Scale Unit**이 **Studs**인지 봅니다.
6. **Import**를 누르고 끝날 때까지 기다립니다. 몇 분 걸릴 수 있습니다.
7. 화면이 뒤죽박죽이어도 그대로 두고 Claude에게 "가져왔어"라고 말합니다.

노란 경고는 괜찮습니다. 빨간 오류가 나오면 사진을 찍어 보여 주세요.

## 마. 소리 올리기
1. **Window** 메뉴에서 **Asset Manager**를 엽니다.
2. **Import** 단추를 누르고 `kankandara` → `roblox` → `sounds` 폴더로 갑니다.
3. 아무 파일이나 하나 누른 뒤 Ctrl+A로 모두 고르고 **열기**를 누릅니다. (`sounds.json`은 빼 주세요)
4. 초록 표시가 모두 뜰 때까지 기다립니다.
5. Asset Manager에서 방금 올린 소리 36개를 모두 고르고, 오른쪽 단추를 눌러 **Insert**를 누릅니다.
6. Claude에게 "소리 올렸어"라고 말합니다.
