--!nonstrict
-- 서버의 시작점. 예약된 개인 서버면 한 판만 열고, 아니면 로비를 연다.
local Players = game:GetService("Players")
local Config = require("@game/ReplicatedStorage/Shared/Config")
local Episodes = require("@game/ReplicatedStorage/Shared/Episodes")
local Net = require("@game/ReplicatedStorage/Shared/Net")
local LobbyFloor = require("./LobbyFloor")
local Match = require("./Match")
local Party = require("./Party")
local Teleport = require("./Teleport")
Players.CharacterAutoLoads = false
Match.start()

local function spawnIn(p: Player)
	task.spawn(function()
		local ok, err = pcall(function()
			p:LoadCharacterAsync()
		end)
		if not ok then
			warn("[Character]", err)
		end
	end)
end
local function hideBody(list: { Player })
	for _, p in list do
		if p.Character then
			p.Character:Destroy()
			p.Character = nil
		end
	end
end

local function waitSeen(p: Player)
	local t = os.clock()
	while p.Parent and os.clock() - t < Config.gatherTime do
		local ok, on = pcall(function()
			return (p :: any).Presence == Enum.PlayerPresence.Connected
		end)
		if on or not ok then
			return
		end
		task.wait(0.2)
	end
end

local function lobby()
	LobbyFloor.build()
	Party.onLobby = spawnIn
	-- 옮기지 않고 같은 서버에서 시작할 때(Studio 시험)
	Party.onStart = function(list, info)
		hideBody(list)
		Match.open(list, info, Party.back)
	end
	Match.quit = function(p)
		Match.gone(p)
		Party.back({ p })
	end
	Party.start()
	Net.Hello.OnServerEvent:Connect(Party.hello)
	local function added(p)
		p.CharacterAdded:Connect(function(c)
			local h = c:WaitForChild("Humanoid", 10)
			if h then
				h.Died:Once(function()
					task.wait(2)
					if p.Parent and p.Character == c then
						spawnIn(p)
					end
				end)
			end
		end)
		spawnIn(p)
	end
	Players.PlayerAdded:Connect(added)
	for _, p in Players:GetPlayers() do
		added(p)
	end
	Players.PlayerRemoving:Connect(function(p)
		Match.gone(p)
		Party.gone(p)
	end)
end

local function reserved()
	local info = Teleport.matchInfo()
	local ready, order, opened, began = {}, {}, false, os.clock()
	local function check(i): boolean
		return type(i) == "table" and Episodes.byId[i.ep] ~= nil and type(i.members) == "table" and #i.members <= Config.partyMax
	end
	local function send(p: Player)
		Net.State:FireClient(p, { view = "leaving" })
		Teleport.toLobby({ p }, nil)
	end
	Match.quit = function(p)
		Match.gone(p)
		send(p)
	end
	local function open()
		if opened or not check(info) then
			return
		end
		local list = {}
		for _, id in info.members do
			for p in ready do
				if p.UserId == id and p.Parent then
					table.insert(list, p)
				end
			end
		end
		if #list == 0 then
			return
		end
		opened = true
		Match.open(list, info, function(left)
			for _, p in left do
				Net.State:FireClient(p, { view = "leaving" })
			end
			Teleport.toLobby(left, { ep = info.ep, code = info.code })
		end)
	end
	Net.Hello.OnServerEvent:Connect(function(p)
		if ready[p] then
			return
		end
		if not check(info) then
			local d = Teleport.dataOf(p)
			if d and d.kind == "match" and check(d.info) then
				info = d.info
			end
		end
		-- 파티 사람이 아니거나 이미 시작했으면 로비로 돌려보낸다
		if not check(info) or opened or not table.find(info.members, p.UserId) then
			return send(p)
		end
		-- 휴대폰에서는 불러오는 동안 광고가 나올 수 있다. 다 끝나고 화면이 보일 때까지 기다린다
		waitSeen(p)
		if ready[p] or not p.Parent then
			return
		elseif opened then
			return send(p)
		end
		ready[p] = true
		table.insert(order, p)
		if #order >= #info.members then
			open()
		else
			for _, q in order do
				Net.State:FireClient(q, { view = "wait", n = #order, m = #info.members })
			end
		end
	end)
	Players.PlayerRemoving:Connect(function(p)
		ready[p] = nil
		local i = table.find(order, p)
		if i then
			table.remove(order, i)
		end
		Match.gone(p)
	end)
	while not opened do
		task.wait(1)
		if os.clock() - began > Config.gatherTime then
			open()
		end
	end
end

if game.PrivateServerId ~= "" and game.PrivateServerOwnerId == 0 then
	reserved()
else
	lobby()
end
