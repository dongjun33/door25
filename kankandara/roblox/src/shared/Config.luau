--!strict
-- 설정값은 전부 여기에 모은다. 고칠 때는 이 파일만 보면 된다.
local Config = {
	-- 게임 안의 몸. "model": 우리 모델(스스무, 히로시, 유타카), "avatar": 사람은 자기 로블록스 아바타, AI는 우리 모델
	body = "avatar",
	-- 어디까지 할 수 있는가. "night1": 첫째 밤이 끝나면 로비로, "all": 엔딩까지(할머니 집·둘째 밤을 완성한 뒤에)
	playUntil = "all",
	partyMax = 3,
	-- 헷갈리는 글자(0 O 1 I L 등)를 뺐다. 웹판과 같다
	codeLetters = "ACDEFHJKMNPRTWXY3479",
	codeLength = 5,
	-- 예약 서버에서 다 모이기를 기다리는 시간(초)
	gatherTime = 40,
	-- Studio에서는 이동하지 않고 같은 서버에서 바로 시작한다. 이미 올린 게임에서도 이렇게 하려면 true
	stayHere = false,
	-- 로비가 다른 장소에 있으면 그 번호. 비워 두면 같은 장소
	lobbyPlaceId = nil :: number?,
	-- 글꼴. 한국어가 어떻게 보이는지는 Studio에서 확인하고 고른다(INSTALL.md 8단계)
	fonts = {
		body = "rbxasset://fonts/families/Merriweather.json", -- 자막, 목표, 단추
		title = "rbxasset://fonts/families/Merriweather.json", -- 큰 제목
	},
	-- 화질. auto면 기기를 보고 고른다. near: 자세한 나무(m), far: 먼 나무, cover: 풀, dens: 풀의 빽빽함
	quality = "auto",
	qualities = {
		low = { near = 9, far = 46, cover = 9, dens = 0.36, shadow = false },
		mid = { near = 13, far = 58, cover = 14, dens = 0.6, shadow = true },
		high = { near = 19, far = 74, cover = 19, dens = 0.85, shadow = true },
	},
	-- 나중에 상점을 넣을 자리. 지금은 아무것도 팔지 않는다
	shop = false,
}
return Config
