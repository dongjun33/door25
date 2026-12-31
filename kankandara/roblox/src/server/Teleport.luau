--!nonstrict
-- 서버 사이를 옮기는 일. 실제 이동은 Studio에서 되지 않으므로, 옮길 수 없으면 "here"를 돌려주고 부른 쪽이 같은 서버에서 시작한다.
-- 폐기 예정인 ReserveServer, TeleportToPrivateServer, ShouldReserveServer는 쓰지 않는다.
local HttpService = game:GetService("HttpService")
local MemoryStoreService = game:GetService("MemoryStoreService")
local RunService = game:GetService("RunService")
local TeleportService = game:GetService("TeleportService")
local Config = require("@game/ReplicatedStorage/Shared/Config")
local T = {}
T.canMove = not RunService:IsStudio() and not Config.stayHere and game.PlaceId ~= 0

-- MemoryStore의 표. 못 쓰는 곳(Studio, 올리지 않은 장소)에서는 nil을 돌려준다
local maps = {}
function T.store(name: string, f: (any) -> any): (boolean, any)
	if RunService:IsStudio() or game.PlaceId == 0 then
		return false, nil
	end
	local ok, r = pcall(function()
		maps[name] = maps[name] or MemoryStoreService:GetHashMap(name)
		return f(maps[name])
	end)
	if not ok then
		warn("[MemoryStore]", name, r)
	end
	return ok, r
end

local tries = {} :: { [Player]: number }
local function go(placeId: number, players: { Player }, opt: TeleportOptions): boolean
	for k = 1, 4 do
		local list = {}
		for _, p in players do
			if p.Parent then
				table.insert(list, p)
			end
		end
		if #list == 0 then
			return false
		end
		local ok, err = pcall(function()
			return TeleportService:TeleportAsync(placeId, list, opt)
		end)
		if ok then
			return true
		end
		warn("[Teleport]", k, err)
		task.wait(k)
	end
	return false
end
T.onFail = nil :: ((Player) -> ())?
TeleportService.TeleportInitFailed:Connect(function(player, result, message, placeId, opt)
	warn("[Teleport]", player.UserId, result.Name, message)
	local n = (tries[player] or 0) + 1
	tries[player] = n
	if n <= 4 and result ~= Enum.TeleportResult.GameEnded and result ~= Enum.TeleportResult.Unauthorized then
		task.wait(if result == Enum.TeleportResult.Flooded then 15 else n)
		if player.Parent then
			go(placeId, { player }, opt :: any)
		end
	elseif T.onFail then
		tries[player] = nil
		T.onFail(player)
	end
end)
game:GetService("Players").PlayerRemoving:Connect(function(p)
	tries[p] = nil
end)

-- 파티를 예약된 개인 서버로 보낸다. info: { ep, code, members = {UserId} }
function T.toMatch(players: { Player }, placeId: number?, info): string
	if not T.canMove then
		return "here"
	end
	local id = HttpService:GenerateGUID(false)
	-- 믿을 수 있는 정보는 MemoryStore에 둔다. TeleportData는 그것을 못 읽을 때만 쓴다
	T.store("door25_match", function(m)
		return m:SetAsync(id, info, 900)
	end)
	local opt = Instance.new("TeleportOptions")
	opt.ReservedServerId = id
	opt:SetTeleportData({ kind = "match", info = info })
	return if go(placeId or game.PlaceId, players, opt) then "moved" else "failed"
end
-- 예약 서버에서: 누가 무엇을 하러 왔는가
function T.matchInfo(): any
	local ok, info = T.store("door25_match", function(m)
		return m:GetAsync(game.PrivateServerId)
	end)
	return if ok then info else nil
end
-- 한 판이 끝나고 로비로. 같이 온 사람들은 같은 방으로 돌아간다
function T.toLobby(players: { Player }, info): boolean
	if #players == 0 then
		return true
	end
	local opt = Instance.new("TeleportOptions")
	opt:SetTeleportData({ kind = "back", info = info })
	return go(Config.lobbyPlaceId or game.PlaceId, players, opt)
end
-- 다른 로비 서버에 있는 방으로
function T.toRoom(player: Player, jobId: string, code: string): boolean
	local opt = Instance.new("TeleportOptions")
	opt.ServerInstanceId = jobId
	opt:SetTeleportData({ kind = "room", code = code })
	return go(game.PlaceId, { player }, opt)
end
function T.dataOf(player: Player): any
	local ok, d = pcall(function()
		return player:GetJoinData().TeleportData
	end)
	return if ok and type(d) == "table" then d else nil
end
return T
