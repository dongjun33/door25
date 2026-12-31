--!nonstrict
-- 칸칸다라 한 판의 서버 쪽. 규칙(Sim)을 1/30초마다 돌리고, 지금 모습을 1초에 20번, 일어난 일은 빠짐없이 보낸다.
-- 클라이언트가 보낸 값은 여기서 모양·횟수·거리·상태를 확인한 다음에만 Sim에 넘긴다.
local RunService = game:GetService("RunService")
local Config = require("@game/ReplicatedStorage/Shared/Config")
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Net = require("@game/ReplicatedStorage/Shared/Net")
local Pack = require("@game/ReplicatedStorage/Shared/lib/Pack")
local World = require("@game/ReplicatedStorage/Shared/kankandara/World")
local Sim = require("./Sim")
local D = {
	rules = require("@game/ReplicatedStorage/Shared/kankandara/data/Rules"),
	monster = require("@game/ReplicatedStorage/Shared/kankandara/data/Monster"),
	story = require("@game/ReplicatedStorage/Shared/kankandara/data/Story"),
	house = require("@game/ReplicatedStorage/Shared/kankandara/data/House"),
	map = require("@game/ReplicatedStorage/Shared/kankandara/data/Map"),
}
local STEP, SNAP = 1 / 30, 1 / 20
local world -- 길찾기 격자를 만드는 데 시간이 걸려서 한 번만 만든다
local Host = {}
Host.__index = Host
Host.D = D

local function num(v, lim: number): boolean
	return type(v) == "number" and v == v and v > -lim and v < lim
end
local function whole(v, a: number, b: number): boolean
	return type(v) == "number" and v % 1 == 0 and v >= a and v <= b
end
-- 하는 일마다 함께 와야 하는 값
local SHAPE = {
	skip = {}, climb = {}, open = {}, touch = {}, pull = {}, mash = {}, show = {}, boxin = {}, hold = {}, seen = {},
	help = { i = function(v) return whole(v, 1, 3) end, on = function(v) return v == 0 or v == 1 end },
	look = { id = "string" }, dream = { id = "string" },
	pick = { id = function(v) return whole(v, 0, 99) end }, ring = { id = function(v) return whole(v, 0, 99) end },
	place = { s = function(v) return whole(v, 1, 6) end, d = function(v) return whole(v, 0, 7) end },
}

function Host.new(opt)
	local self = setmetatable({}, Host)
	world = world or World.new(D.map, D.house, D.rules)
	self.opt, self.seat, self.players = opt, {}, {}
	local seats = {}
	for i = 1, 3 do
		local p = opt.players[i]
		seats[i] = { human = p ~= nil, id = if p then p.UserId else nil, name = if p then p.DisplayName else nil }
		if p then
			self.seat[p], self.players[i] = i, p
		end
	end
	self.sim = Sim.new({ data = D, world = world, seats = seats, seed = opt.seed or Random.new():NextInteger(1, 2 ^ 31 - 1), save = opt.save })
	self.acc, self.snapT, self.rate, self.over = 0, 0, {}, false
	return self
end
function Host:start()
	local ids = {} -- 자리마다의 사용자(0은 AI). 아바타로 할 때 쓴다
	for i = 1, 3 do
		ids[i] = if self.players[i] then self.players[i].UserId else 0
	end
	for p, i in self.seat do
		Net.State:FireClient(p, { view = "match", ep = "kankandara", me = i, ids = ids, first = Pack.encode(self.sim:snapshot()) })
	end
	self.con = RunService.Heartbeat:Connect(function(dt)
		self:tick(dt)
	end)
end
function Host:tick(dt: number)
	self.acc = math.min(self.acc + dt, 0.25)
	while self.acc >= STEP and not self.over do
		self.acc -= STEP
		self.sim:step(STEP)
		self:flush()
	end
	self.snapT += dt
	if self.snapT >= SNAP and not self.over then
		self.snapT = math.min(self.snapT - SNAP, SNAP)
		local b = Pack.encode(self.sim:snapshot())
		for _, p in self.players do
			Net.Snap:FireClient(p, b)
		end
	end
end
function Host:flush()
	local ev = self.sim.events
	if #ev == 0 then
		return
	end
	self.sim.events = {}
	local fin, stop = nil, #ev
	for k, e in ev do
		if e.t == "result" then
			fin, stop = 60, k
		elseif Config.playUntil == "night1" and e.t == "cutend" and e.id == "rescue" then
			ev[k] = { t = "tobe" } -- 첫째 밤까지만: 산 입구를 벗어나면 끝
			fin, stop = 9, k
			break
		end
	end
	for i, p in self.players do
		local list = {}
		for k = 1, stop do
			local e = ev[k]
			-- 받을 사람이 정해진 일(본 사람 등)은 그 사람에게만 간다. save는 서버만 안다
			if (e.to == nil or e.to == i) and e.t ~= "save" then
				table.insert(list, e)
			end
		end
		if #list > 0 then
			Net.Event:FireClient(p, list, self.sim.T)
		end
	end
	if fin then
		self.over = true
		self.endT = task.delay(fin, function()
			self:stop()
		end)
	end
end
function Host:stop()
	if self.done then
		return
	end
	self.done, self.over = true, true
	if self.con then
		self.con:Disconnect()
	end
	if self.endT and coroutine.running() ~= self.endT then
		pcall(task.cancel, self.endT)
	end
	self.opt.onEnd()
end
function Host:leave(p: Player)
	local i = self.seat[p]
	if not i then
		return
	end
	self.seat[p], self.players[i] = nil, nil
	if next(self.players) == nil then
		self:stop()
	elseif not self.over then
		self.sim:leave(i)
	end
end
-- 1초에 보낼 수 있는 횟수
function Host:ok(p: Player, kind: string, per: number): boolean
	local k = kind .. p.UserId
	local b, now = self.rate[k], os.clock()
	if not b then
		b = { n = per, t = now }
		self.rate[k] = b
	end
	b.n = math.min(per, b.n + (now - b.t) * per)
	b.t = now
	if b.n < 1 then
		return false
	end
	b.n -= 1
	return true
end
function Host:input(p: Player, x, z, w, pitch, s, l, e)
	local i = self.seat[p]
	if not i or self.over or not self:ok(p, "in", 40) then
		return
	end
	if not (num(x, 400) and num(z, 400) and num(w, 100) and num(pitch, 2) and num(s, 20) and num(e, 1e6)) then
		return
	end
	self.sim:input(i, { x = x, z = z, w = M.wrapPi(w), p = pitch, s = math.clamp(s, 0, D.rules.player.run), l = l == true, e = e })
end
function Host:act(p: Player, a)
	local i = self.seat[p]
	local shape = SHAPE[a.a]
	if not i or not shape or self.over or not self:ok(p, "act", 14) then
		return
	end
	local clean = { a = a.a }
	for k, t in shape do
		local v = a[k]
		if type(t) == "string" then
			if type(v) ~= t or #v > 24 then
				return
			end
		elseif not t(v) then
			return
		end
		clean[k] = v
	end
	if a.a == "seen" and not self:couldSee(i) then
		return
	end
	if a.a == "help" then
		clean.on = a.on == 1
	end
	self.sim:act(i, clean)
end
-- 정말 볼 수 있는 자리에 있었는가. 화면 안에 들어왔는지는 클라이언트만 알지만 거리와 상태는 서버가 안다
function Host:couldSee(i: number): boolean
	local s = self.sim
	local q, m = s.P[i], s.M
	if s.ph ~= "night2" or not m.on or s.cutId then
		return false
	end
	if q.state == "eyes" or q.taken then
		return true
	end
	return q.state == "free" and M.dist2(q.x, q.z, m.x, m.z) < D.rules.gaze.maxDist + 4
end
return Host
