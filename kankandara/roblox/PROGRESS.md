# 로블록스 이식 1단계 진행 기록

이 파일만 읽고 이어서 할 수 있게 적는다. 새 파일은 전부 `kankandara/roblox/` 안에만 만든다. 웹게임은 고치지 않는다.

## 정한 것
- 좌표는 웹판과 같은 미터를 그대로 쓰고, 화면에 놓을 때만 3.57을 곱한다(`src/shared/Units`).
- 규칙(sim)은 서버에서 돈다. 난수(mulberry32)까지 똑같이 옮겨서 웹판과 결과를 숫자로 비교한다.
- 이동: `ReserveServer` 계열은 폐기 예정이다. `TeleportOptions.ReservedServerId` + `TeleportAsync`를 쓴다.
- 조명: `Lighting.Technology`는 폐기 예정이다. `LightingStyle = Realistic`을 쓴다.
- 모듈은 문자열 require(`require("./Math")`)로 부른다. 공식 문서가 지원하는 방식이고 Studio 밖의 Luau에서도 그대로 돈다.
- UV는 문서가 0~1을 요구한다. 반복 무늬 메시는 타일 경계에서 잘라 0~1로 옮긴다.
- 문서에 뼈 개수 제한 숫자는 없다. 성능 때문에 줄인다.
- 확인한 문서: Roblox/creator-docs 커밋 8eb1ea09 (2026-12-30).

## 한 것
- [ ] 규칙 코드와 시험
- [ ] 모델
- [ ] 텍스처
- [ ] 소리
- [ ] 화면 코드
- [ ] 만든 사람들, 라이선스 표
- [ ] INSTALL.md
