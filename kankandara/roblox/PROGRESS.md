# 로블록스 이식 진행 기록

이 파일만 읽고 이어서 할 수 있게 적는다. 새 파일은 전부 `kankandara/roblox/` 안에만 만든다. 웹게임은 고치지 않는다.

**지금: 1단계(클라우드 준비) 끝. 다음은 노트북에서 `INSTALL.md` 1부를 차례로 한다.**
Studio에서는 아직 한 번도 돌리지 않았다. 아래 "확인한 것"은 모두 Studio 밖에서 한 것이다.

## 폴더
| 자리 | 내용 |
|---|---|
| `door25.rbxl` | 코드가 모두 들어 있는 장소 파일. `src/`에서 만든다. 모델과 소리는 들어 있지 않다 |
| `src/shared`, `src/server`, `src/client` | Luau 코드. 설정은 `src/shared/Config.luau` 한 곳 |
| `src/tools/Install.luau` | 가져온 모델·소리·그림을 Studio 안에서 정리하고 점검하는 스크립트 |
| `models/` | GLB 15개, 표 `MODELS.md`, `models.json` |
| `textures/`, `sounds/` | 그림, 소리와 그 표 `textures.json`, `sounds.json` |
| `LICENSES.md` | 소재별 라이선스 |
| `preview/` | 원본과 새 모델 비교, 첫째 밤 장면 |
| `tools/` | 만든 도구와 시험(아래) |

## 정한 것
- 좌표는 웹판과 같은 미터를 쓰고, 화면에 놓을 때만 3.57을 곱한다(`src/shared/Units`). x 동쪽, z 남쪽, y 위.
- GLB는 이미 스터드로 바꿔 두었다. 가져올 때 단위는 모두 Studs.
- 번호: 사람 1~3, 상자 자리 1~6. 막대 방향 0~7과 방울·줄 번호는 웹판 숫자 그대로. Luau에서는 0도 참이라 0/1 값은 `== 1`로 비교한다.
- 규칙(sim)은 서버에서 돈다. 난수(mulberry32)까지 똑같이 옮겨 웹판과 한 줄씩 비교한다.
- "본 사람"은 `Sim`의 표 안에만 있다. snapshot에도 넣지 않는다. 정해진 사람에게만 갈 일은 `to`를 달아 `Host:flush`에서 거른다.
- 클라이언트가 보낸 값은 `Host:input`과 `Host:act`에서 모양·횟수·거리·상태를 확인한다.
- 첫째 밤까지만: `Config.playUntil = "night1"`. `"all"`로 바꾸면 엔딩까지 간다(아래 남은 일을 끝낸 뒤에).
- 몸: `Config.body = "model"` 또는 `"avatar"`.
- 이동: 폐기 예정인 `ReserveServer` 대신 `TeleportOptions.ReservedServerId` + `TeleportAsync`. 판 정보는 MemoryStore에 두고, 못 읽으면 TeleportData를 쓴다. Studio에서는 같은 서버에서 시작한다. 올린 게임에서도 그렇게 하려면 `Config.stayHere = true`.
- 예약 서버는 `Player.Presence`가 Connected인 사람만 온 것으로 친다(불러오는 동안 광고가 나올 수 있어서). 40초가 지나면 온 사람끼리 시작하고 빈자리는 AI.
- 조명: 폐기 예정인 `Lighting.Technology` 대신 `LightingStyle = Realistic`. 밝기 조절은 `Mood.luau` 맨 위 `Mood.TUNE`에 모아 두었다.
- 메뉴는 P 키다. Esc는 로블록스가 쓴다.
- 뼈: 문서에 개수 제한 숫자가 없다. 칸칸다라는 175개에서 100개로 줄였다(손가락 끝마디 30개는 앞 마디에 합치고, 꼬리는 `kk_tail`로 나눔). 다른 사람은 48개.
- 소년 셋은 웹판처럼 1.09배로 키워서 구웠다.
- UV는 문서가 0~1을 요구해서 반복 무늬를 타일 경계에서 잘랐다. 땅과 나무의 얼룩은 정점 색.
- 울타리·방울 줄·땅은 큰 메시로 묶었다. 그래서 줄은 낱낱이 휘지 않고 묶음이 함께 떨린다.
- 소리: `gekou`에서 가져다 쓰던 녹음은 낱개의 출처를 확인할 수 없어 합성으로 바꿨다(`LICENSES.md`).
- 확인한 문서: Roblox/creator-docs 커밋 8eb1ea09 (2026-12-30).

## 에피소드를 더하는 법
1. `src/shared/Episodes.luau`에 한 줄
2. `src/server/<id>/Host.luau`를 만들고 `src/server/Match.luau`의 `HOSTS`에 한 줄
3. `src/client/<id>/Main.luau`를 만들고 `src/client/Main.client.luau`의 `EP`에 한 줄

로비, 방, 코드, 이동은 그대로 쓴다. 상점 자리는 `Config.shop`(지금은 꺼짐, 만든 것 없음).

## 한 것
- [x] 규칙 코드와 시험
- [x] 모델 15개, 텍스처, 소리 36개
- [x] 로비, 파티, 첫째 밤 화면
- [x] 할머니 집, 둘째 밤, 엔딩의 코드와 자료
- [x] 만든 사람들, 라이선스 표
- [x] 설치 스크립트, 장소 파일, INSTALL.md

## 확인한 것 (Studio 밖)
| 무엇 | 결과 |
|---|---|
| 웹판과 규칙 비교: 18가지 상황 × 4판, 마지막에 × 2판 다시 | 모두 한 줄도 다르지 않음 |
| GLB 15개 다시 열어 재기 | 메시당 최대 13,280삼각형, 영향 4개 이하, 문제 0 |
| 사람과 칸칸다라를 원본과 같은 각도로 렌더 | 차이 거의 없음(`preview/models.jpg`). 숲·무대·땅도 비교함. 집과 교실은 원본과 나란히 비교하지 않음 |
| 흉내 환경에서 설치 → 로비 → 첫째 밤 → 로비 | 오류 0. PC, 휴대폰, 느린 통신(지연 0.15초, 15% 잃음) |
| 같은 환경에서 엔딩까지 세 가지 길 | 오류 0. 엔딩 B, D |
| 세 명 파티, 다른 서버의 방, 예약 서버, 이상한 값 보내기 | 40개 검사 통과. 이동 자체는 흉내다 |
| 잃어도 되는 통로의 크기 | 최대 441바이트(한도 1,000) |

흉내 환경(`tools/studio/fake.luau`)은 진짜 Studio가 아니다. 물리, 조명, 글꼴, 소리, 성능은 확인하지 못한다.

## Studio에서만 확인할 수 있는 것
- [ ] 한글이 나오는 글꼴 (INSTALL 8)
- [ ] 밝기, 안개, 달빛 방향, 손전등 (`Mood.TUNE`)
- [ ] 가져온 GLB의 이름과 구조, 그림이 저절로 붙는지, 정점 색이 그림과 함께 보이는지
- [ ] 여러 메시가 뼈대 하나를 나눠 쓰는지, `Bone.CFrame`으로 움직이는지, 멀리 움직인 메시가 잘리지 않는지
- [ ] 뼈 100개와 나무 수백 그루의 성능, 특히 휴대폰
- [ ] 소리를 귀로 듣기(크기, 거리, 합성한 소리의 느낌)
- [ ] 터치 조작감, 게임패드
- [ ] 아바타로 하는 방식(`Config.body = "avatar"`). 이 코드는 한 번도 돌려 보지 못했다
- [ ] 실제 서버 이동, MemoryStore, `PrivateServerId`가 예약 번호와 같은지(다르면 TeleportData로 이어진다)
- [ ] 모델과 소리가 로블록스 심사를 통과하는지

## 남은 일 (둘째 밤을 열 때)
- 모델 5개(`house class fumi mother kk_tail`)와 그림 `ink1~5`, `crest` 넣기
- 상자에 있는 다른 집 무늬의 판자 그림이 아직 없다
- 집, 교실, 둘째 밤을 Studio에서 보고 조명 맞추기
- 그다음 `Config.playUntil = "all"`

## 도구
사용자에게 시키지 않는다. Claude가 필요할 때만 쓴다.
- `tools/test/run.sh 판수`: 규칙을 웹판과 비교(luau, node)
- `tools/studio/go.sh 결과폴더 [A|B|wrong]`: 흉내 환경에서 한 판(rojo, lune). `ALL=1` 엔딩까지, `TOUCH=1 VIEW=844x390` 휴대폰, `DROP=0.15 LAG=0.15` 느린 통신. 정한 때마다 장면을 JSON으로 남긴다
- `tools/studio/view.cjs 결과폴더`: 그 장면을 그림으로(playwright)
- `lune run party.luau 장소파일 stay|move|match`: 파티와 이동
- `tools/compare/`: 원본과 새 모델을 나란히 렌더
- `tools/build/`: 모델·그림·소리·표 만들기. 웹판 자료가 바뀌었을 때만
- 장소 파일 다시 만들기: `rojo build -o door25.rbxl`
