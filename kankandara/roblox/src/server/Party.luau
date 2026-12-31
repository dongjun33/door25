--!nonstrict
-- 로비와 파티: 방 만들기, 5자리 코드로 들어가기, 준비, 시작, 나가기. 에피소드가 늘어도 이 파일은 그대로 쓴다.
local Players = game:GetService("Players")
local Config = require("@game/ReplicatedStorage/Shared/Config")
local Episodes = require("@game/ReplicatedStorage/Shared/Episodes")
local Net = require("@game/ReplicatedStorage/Shared/Net")
local Teleport = require("./Teleport")
local LIFE = 1200 -- 다른 서버에 알린 코드가 살아 있는 시간(초). 방이 있는 동안 계속 늘린다

type Room = { code: string, ep: string, members: { Player }, ready: { [Player]: boolean }, busy: boolean }
local Party = { onStart = nil :: any, onLobby = nil :: any }
local rooms: { [string]: Room } = {}
local of: { [Player]: Room } = {}
local playing: { [Player]: boolean } = {}
local here: { [Player]: boolean } = {}
local budget: { [Player]: { n: number, t: number } } = {}
local R = Random.new()

-- 짧은 사이에 너무 많이 보내면 무시한다
local function allowed(p: Player): boolean
	local b, now = budget[p], os.clock()
	if not b then
		b = { n = 8, t = now }
		budget[p] = b
	end
	b.n = math.min(8, b.n + (now - b.t) * 3)
	b.t = now
	if b.n < 1 then
		return false
	end
	b.n -= 1
	return true
end
local function fixCode(v): string?
	if type(v) ~= "string" or #v > 12 then
		return nil
	end
	local s = string.gsub(string.upper(v), "[^A-Z0-9]", "")
	if #s ~= Config.codeLength then
		return nil
	end
	for i = 1, #s do
		if not string.find(Config.codeLetters, string.sub(s, i, i), 1, true) then
			return nil
		end
	end
	return s
end
local function view(r: Room?)
	if not r then
		return nil
	end
	local list = {}
	for i, p in r.members do
		list[i] = { id = p.UserId, name = p.DisplayName, ready = i == 1 or r.ready[p] == true, host = i == 1 }
	end
	return { code = r.code, ep = r.ep, members = list, busy = r.busy, max = math.min(Config.partyMax, Episodes.byId[r.ep].maxPlayers) }
end
local function tell(p: Player, msg: string?)
	if here[p] and not playing[p] and p.Parent then
		Net.State:FireClient(p, { view = "lobby", room = view(of[p]), msg = msg })
	end
end
Party.tell = tell
local function sync(r: Room, msg: string?)
	for _, p in r.members do
		tell(p, msg)
	end
end
-- 다른 서버와 코드가 겹치지 않게 먼저 차지한다
local function claim(code: string): boolean
	if rooms[code] then
		return false
	end
	local free = true
	Teleport.store("door25_rooms", function(m)
		return m:UpdateAsync(code, function(old)
			free = old == nil or old.job == game.JobId
			return if free then { job = game.JobId } else nil
		end, LIFE)
	end)
	return free
end
local function drop(r: Room)
	rooms[r.code] = nil
	task.spawn(function()
		Teleport.store("door25_rooms", function(m)
			return m:RemoveAsync(r.code)
		end)
	end)
end
local function leave(p: Player, quiet: boolean?)
	local r = of[p]
	if not r then
		return
	end
	of[p] = nil
	r.ready[p] = nil
	local i = table.find(r.members, p)
	if i then
		table.remove(r.members, i)
	end
	if #r.members == 0 then
		drop(r)
	else
		sync(r, p.DisplayName .. " 님이 나갔습니다.")
	end
	if not quiet then
		tell(p)
	end
end
local function join(p: Player, r: Room, msg: string?)
	leave(p, true)
	table.insert(r.members, p)
	of[p] = r
	r.ready[p] = nil
	sync(r, msg)
end
local function create(p: Player, ep: string, code: string?)
	local c = code
	if c and not claim(c) then
		c = nil
	end
	for _ = 1, 20 do
		if c then
			break
		end
		local s = ""
		for _ = 1, Config.codeLength do
			local k = R:NextInteger(1, #Config.codeLetters)
			s ..= string.sub(Config.codeLetters, k, k)
		end
		c = if claim(s) then s else nil
	end
	if not p.Parent then
		return
	end
	if not c then
		return tell(p, "방을 만들지 못했습니다. 잠시 뒤 다시 해 주세요.")
	end
	local r: Room = { code = c, ep = ep, members = {}, ready = {}, busy = false }
	rooms[c] = r
	join(p, r)
end
local function byCode(p: Player, raw)
	local code = fixCode(raw)
	if not code then
		return tell(p, "코드는 다섯 자리입니다. 다시 확인해 주세요.")
	end
	local r = rooms[code]
	if r then
		if r == of[p] then
			return tell(p)
		end
		if r.busy then
			return tell(p, "이미 시작한 방입니다.")
		end
		if #r.members >= view(r).max then
			return tell(p, "방이 가득 찼습니다.")
		end
		return join(p, r, p.DisplayName .. " 님이 들어왔습니다.")
	end
	local ok, far = Teleport.store("door25_rooms", function(m)
		return m:GetAsync(code)
	end)
	if ok and type(far) == "table" and far.job and far.job ~= game.JobId then
		tell(p, "친구가 있는 곳으로 옮기는 중입니다.")
		leave(p, true)
		if not Teleport.toRoom(p, far.job, code) then
			tell(p, "옮기지 못했습니다. 잠시 뒤 다시 해 주세요.")
		end
		return
	end
	tell(p, "그런 방이 없습니다. 코드를 다시 확인해 주세요.")
end
local function begin(list: { Player }, ep: string, r: Room?)
	if r then
		r.busy = true
		sync(r)
	end
	local ids = {}
	for i, q in list do
		ids[i] = q.UserId
	end
	local info = { ep = ep, code = if r then r.code else nil, members = ids }
	for _, q in list do
		Net.State:FireClient(q, { view = "leaving" })
	end
	local how = Teleport.toMatch(list, Episodes.byId[ep].placeId, info)
	if how == "here" then
		for _, q in list do
			playing[q] = true
		end
		Party.onStart(list, info)
	elseif how == "failed" then
		if r then
			r.busy = false
		end
		for _, q in list do
			tell(q, "옮기지 못했습니다. 잠시 뒤 다시 해 주세요.")
		end
	else
		-- 이동에 실패해 남은 사람이 있으면 로비 화면을 돌려준다
		task.delay(25, function()
			if r then
				r.busy = false
			end
			for _, q in list do
				tell(q, "옮기지 못했습니다. 다시 시작해 주세요.")
			end
		end)
	end
end
-- 같은 서버에서 한 판이 끝났다
function Party.back(list: { Player })
	for _, p in list do
		playing[p] = nil
		local r = of[p]
		if r then
			r.busy = false
			r.ready[p] = nil
		end
	end
	for _, p in list do
		if p.Parent then
			Party.onLobby(p)
			tell(p)
		end
	end
end

local ACT = {
	create = function(p, a)
		local e = Episodes.byId[a.ep]
		if e and e.ready then
			create(p, e.id)
		end
	end,
	join = function(p, a)
		byCode(p, a.code)
	end,
	ready = function(p, a)
		local r = of[p]
		if r and not r.busy then
			r.ready[p] = a.on == true or nil
			sync(r)
		end
	end,
	leave = function(p)
		if of[p] and not of[p].busy then
			leave(p)
		end
	end,
	solo = function(p, a)
		local e = Episodes.byId[a.ep]
		if e and e.ready then
			leave(p, true)
			begin({ p }, e.id, nil)
		end
	end,
	start = function(p)
		local r = of[p]
		if not r or r.busy or r.members[1] ~= p then
			return
		end
		for i, q in r.members do
			if i > 1 and not r.ready[q] then
				return tell(p, "아직 준비하지 않은 사람이 있습니다.")
			end
		end
		begin(table.clone(r.members), r.ep, r)
	end,
}
local working: { [Player]: boolean } = {}
function Party.start()
	Net.Party.OnServerEvent:Connect(function(p, a)
		if type(a) ~= "table" or type(a.a) ~= "string" or not here[p] or playing[p] or working[p] or not allowed(p) then
			return
		end
		local f = ACT[a.a]
		if f then
			working[p] = true
			local ok, err = pcall(f, p, a)
			working[p] = nil
			if not ok then
				warn("[Party]", err)
			end
		end
	end)
	Teleport.onFail = function(p)
		local r = of[p]
		if r then
			r.busy = false
		end
		tell(p, "옮기지 못했습니다. 잠시 뒤 다시 해 주세요.")
	end
	-- 방이 있는 동안 코드가 사라지지 않게 한다
	task.spawn(function()
		while true do
			task.wait(LIFE / 3)
			for code in rooms do
				Teleport.store("door25_rooms", function(m)
					return m:SetAsync(code, { job = game.JobId }, LIFE)
				end)
			end
		end
	end)
	game:BindToClose(function()
		for _, r in rooms do
			drop(r)
		end
	end)
end
-- 화면이 준비된 사람
function Party.hello(p: Player)
	if here[p] then
		return tell(p)
	end
	here[p] = true
	local d = Teleport.dataOf(p)
	tell(p)
	-- 옮겨 온 까닭이 있으면 이어서 처리한다. 값은 클라이언트가 꾸밀 수도 있으므로 손으로 코드를 친 것과 똑같이 검사한다
	if d and d.kind == "room" then
		byCode(p, d.code)
	elseif d and d.kind == "back" and type(d.info) == "table" and d.info.code then
		local code, e = fixCode(d.info.code), Episodes.byId[d.info.ep]
		if code and e and rooms[code] then
			byCode(p, code)
		elseif code and e and e.ready then
			create(p, e.id, code)
		end
	end
end
function Party.gone(p: Player)
	leave(p, true)
	here[p], playing[p], budget[p], working[p] = nil, nil, nil, nil
end
Party.room = view
Party.of = of
return Party
