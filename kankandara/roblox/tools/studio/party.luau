-- 파티와 서버 이동 시험. 세 사람이 코드로 모여 시작하는 과정을 서버 코드 그대로 돌리고, 이상한 값도 보내 본다.
-- lune run party.luau <장소 파일> <stay|move|match>
local process = require("@lune/process")
local roblox = require("@lune/roblox")
local F = require("./fake")
local game = F.open(process.args[1])
local mode = process.args[2] or "stay"
local bad, n = 0, 0
local function ok(what, v)
	n += 1
	if not v then
		bad += 1
	end
	print((if v then "좋음  " else "나쁨  ") .. what)
end
local shared = game:GetService("ReplicatedStorage").Shared
local Config = F.run(shared.Config, "server")
local all, box, data = {}, {}, {}
F.place = { PlaceId = if mode == "stay" then 0 else 55, JobId = "job-1", PrivateServerId = if mode == "match" then "방-guid" else "", PrivateServerOwnerId = 0 }
F.method("RunService", "IsStudio", function() return mode == "stay" end)
F.method("Players", "GetPlayers", function() return table.clone(all) end)
F.method("Player", "GetJoinData", function(p) return { TeleportData = data[p.UserId] } end)
F.method("HttpService", "GenerateGUID", function() return "guid-1" end)
-- 다른 서버와 나눠 쓰는 표
local mem, moves, failing = {}, {}, 0
local function map(name)
	mem[name] = mem[name] or {}
	local t = mem[name]
	return {
		GetAsync = function(_, k) return t[k] end,
		SetAsync = function(_, k, v, life) assert(life); t[k] = v end,
		UpdateAsync = function(_, k, f, life) assert(life); local v = f(t[k]); if v ~= nil then t[k] = v end; return v end,
		RemoveAsync = function(_, k) t[k] = nil end,
	}
end
F.method("MemoryStoreService", "GetHashMap", function(_, name) return map(name) end)
local sent = {}
F.method("TeleportOptions", "SetTeleportData", function(o, d) sent[1] = d end)
F.method("TeleportService", "TeleportAsync", function(_, place, list, opt)
	if failing > 0 then
		failing -= 1
		error("일부러 실패")
	end
	local ok1, r = pcall(function() return opt.ReservedServerId end)
	local ok2, j = pcall(function() return opt.ServerInstanceId end)
	table.insert(moves, { place = place, list = list, data = sent[1], reserved = ok1 and r or "", job = ok2 and j or "" })
end)
for _, c in { "RemoteEvent", "UnreliableRemoteEvent" } do
	F.method(c, "FireClient", function(r, p, ...)
		box[p.UserId] = box[p.UserId] or {}
		table.insert(box[p.UserId], { r.Name, ... })
	end)
end
local function run(sec)
	for _ = 1, math.ceil(sec * 30) do
		F.step(1 / 30)
	end
end
local Net
local function send(p, name, ...)
	local a = table.pack(...)
	F.side = "server"
	F.store(Net[name])
	F.store(Net[name]).OnServerEvent:Fire(p, table.unpack(a, 1, a.n))
end
local function join(id, d)
	local p = roblox.Instance.new("Player")
	p.Name, p.UserId, p.DisplayName = "P" .. id, id, "사람" .. id
	p.Parent = game:GetService("Players")
	data[id] = d
	table.insert(all, p)
	F.fire(game:GetService("Players"), "PlayerAdded", p)
	return p
end
local function quit(p)
	table.remove(all, table.find(all, p))
	F.fire(game:GetService("Players"), "PlayerRemoving", p)
	p.Parent = nil
end
local function last(p, name)
	local l = box[p.UserId] or {}
	for i = #l, 1, -1 do
		if l[i][1] == name then
			return l[i][2], l[i]
		end
	end
end
if mode == "match" then
	mem.door25_match = { ["방-guid"] = { ep = "kankandara", code = "ACDEF", members = { 1, 2, 3 } } }
end
F.spawn("server", function()
	F.run(game:GetService("ServerScriptService").Server.Main, "server")
end)
Net = F.run(shared.Net, "server")
F.side = "server"
local a, b, c = join(1), join(2), join(3)
if mode == "match" then
	local x = join(9)
	send(a, "Hello"); send(x, "Hello"); run(1)
	ok("파티가 아닌 사람은 로비로", #moves == 1 and moves[1].list[1] == x)
	ok("먼저 온 사람은 기다린다", last(a, "State").view == "wait")
	send(b, "Hello"); run(1)
	ok("둘째도 기다린다", last(b, "State").n == 2)
	run(45)
	ok("한 사람이 안 와도 시간이 지나면 시작", last(a, "State").view == "match" and last(b, "State").me == 3)
	ok("빈자리는 AI", last(a, "State").ids[1] == 0)
	send(c, "Hello"); run(1)
	ok("늦게 온 사람은 로비로", moves[#moves].list[1] == c)
	send(a, "Act", { a = "quit" }); run(1)
	ok("나가면 로비로", moves[#moves].list[1] == a and moves[#moves].data.kind == "back")
	send(b, "Act", { a = "quit" }); run(1)
	ok("마지막 사람도 로비로", moves[#moves].list[1] == b)
else
	send(b, "Party", { a = "solo", ep = "kankandara" }); run(0.2)
	ok("화면이 준비되기 전의 요청은 무시", #(box[2] or {}) == 0)
	for _, p in { a, b, c } do send(p, "Hello") end
	run(0.2)
	send(a, "Party", { a = "create", ep = "없는편" }); run(0.2)
	ok("없는 에피소드는 무시", last(a, "State").room == nil)
	send(a, "Party", { a = "create", ep = "kankandara" }); run(0.2)
	local r = last(a, "State").room
	ok("방 만들기, 다섯 자리 코드 " .. tostring(r and r.code), r and #r.code == 5)
	for _, v in { 5, "", "?????", string.rep("A", 5000), {}, "ACDEF" } do
		send(b, "Party", { a = "join", code = v }); run(0.5)
	end
	ok("틀린 코드로는 못 들어간다", last(b, "State").room == nil and last(b, "State").msg ~= nil)
	send(b, "Party", { a = "join", code = string.lower(r.code) }); run(0.5)
	send(c, "Party", { a = "join", code = " " .. r.code }); run(0.5)
	ok("셋이 모였다", #last(a, "State").room.members == 3 and #last(c, "State").room.members == 3)
	local d = join(4); send(d, "Hello"); run(0.2); send(d, "Party", { a = "join", code = r.code }); run(0.5)
	ok("넷째는 가득 찼다", last(d, "State").room == nil and string.find(last(d, "State").msg, "가득") ~= nil)
	send(b, "Party", { a = "start" }); run(0.3)
	ok("방장이 아니면 시작 못 한다", last(b, "State").view == "lobby")
	send(a, "Party", { a = "start" }); run(0.3)
	ok("준비 전에는 시작 못 한다", last(a, "State").view == "lobby" and last(a, "State").msg ~= nil)
	send(b, "Party", { a = "ready", on = true }); send(c, "Party", { a = "ready", on = true }); run(0.3)
	if mode == "move" then
		failing = 2
		send(a, "Party", { a = "start" }); run(6)
		local m = moves[1]
		ok("두 번 실패해도 다시 해서 셋이 함께 옮긴다", m and #m.list == 3 and m.reserved == "guid-1")
		ok("판 정보는 서버끼리 쓰는 표에 있다", mem.door25_match["guid-1"].members[3] == 3)
		run(26)
		ok("이동이 안 된 사람은 로비 화면으로 돌아온다", last(a, "State").view == "lobby" and last(a, "State").room.busy == false)
		mem.door25_rooms["ACDEF"] = { job = "job-2" }
		send(d, "Party", { a = "join", code = "ACDEF" }); run(1)
		ok("다른 서버의 방이면 그 서버로", moves[#moves].job == "job-2" and moves[#moves].list[1] == d)
		local e = join(5, { kind = "back", info = { ep = "kankandara", code = "HHHHH" } }); send(e, "Hello"); run(1)
		ok("한 판 뒤에는 같은 코드의 방으로", last(e, "State").room.code == "HHHHH")
		quit(e); run(1)
		ok("빈 방의 코드는 지워진다", mem.door25_rooms["HHHHH"] == nil)
	else
		send(a, "Party", { a = "start" }); run(1)
		ok("셋이 한 판을 시작", last(a, "State").view == "match" and last(b, "State").view == "match" and last(c, "State").view == "match")
		ok("배역이 다르다", last(a, "State").me == 2 and last(b, "State").me == 3 and last(c, "State").me == 1)
		-- 이상한 값
		local nan, inf = 0 / 0, math.huge
		for _, v in { { nan, 0, 0, 0, 0, true, 0 }, { inf, 0, 0, 0, 0, true, 0 }, { "a" }, {}, { 0, -30, 0, 0, 1e9, true, 0 }, { 0, -30, 0, 0, 5, true, 0 } } do
			send(a, "Input", table.unpack(v, 1, 7))
		end
		for _, v in { 1, "x", {}, { a = 5 }, { a = "없는일" }, { a = "place", s = 99, d = 0 }, { a = "place", s = 1.5, d = 0 }, { a = "seen" }, { a = "open" }, { a = "touch" }, { a = "boxin" }, { a = "look", id = string.rep("a", 9999) }, { a = "help", i = 9, on = 1 } } do
			send(b, "Act", v)
		end
		run(1)
		local Pack = F.run(shared.lib.Pack, "server")
		local s = Pack.decode(select(1, last(a, "Snap")))
		local me = s.p[2]
		local z = if me.z then me.z else me[2]
		ok("한 번에 멀리 갔다는 값은 받아들이지 않는다 (z=" .. tostring(z) .. ")", z > 100)
		ok("진행은 그대로 (" .. tostring(s.ph) .. ")", s.ph == "trail")
		send(c, "Act", { a = "quit" }); run(1)
		ok("한 사람이 나가면 로비로, 나머지는 계속", last(c, "State").view == "lobby" and last(a, "State").view == "match")
		quit(b); run(1)
		ok("접속이 끊겨도 방장은 계속", last(a, "State").view == "match")
		send(a, "Act", { a = "quit" }); run(1)
		ok("모두 나가면 끝나고 로비", last(a, "State").view == "lobby")
	end
	for _ = 1, 100 do send(a, "Party", { a = "create", ep = "kankandara" }) end
	run(1)
	quit(a); quit(c)
	run(1)
end
ok("서버 오류 없음", #F.errors == 0)
for _, l in F.logs do
	if string.find(l, "%[Party%]") then
		ok("파티 오류 " .. l, false)
	end
end
print(mode, "검사", n, "나쁨", bad)
process.exit(if bad > 0 then 1 else 0)
