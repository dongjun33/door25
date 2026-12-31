--!nonstrict
-- 진행 관리. 화면을 모른다. 입력을 받아 상태와 사건(events)을 낸다. 서버에서만 돈다.
-- 웹판 src/sim/sim.js를 옮겼다. 다른 점: 사람 번호와 막대 자리 번호가 1부터 시작한다.
-- 막대 방향(0~7)과 흩어진 막대·방울·줄의 id는 웹판 숫자 그대로다.
-- "본 사람"(P[i].seen)은 이 표 안에만 있다. snapshot에도 넣지 않는다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Monster = require("./Monster")
local Friend = require("./Friend")
local rng, clamp, dist2, yawTo, wrapPi, fwd, polyDist, fillText = M.rng, M.clamp, M.dist2, M.yawTo, M.wrapPi, M.fwd, M.polyDist, M.fillText
local abs, atan2, min, max, sin, cos, pi = math.abs, math.atan2, math.min, math.max, math.sin, math.cos, math.pi
local r2 = M.round2

local function cross(ax, az, bx, bz, cx, cz, dx, dz): boolean
	local d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx)
	if abs(d) < 1e-9 then
		return false
	end
	local t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d
	local u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d
	return t >= 0 and t <= 1 and u >= 0 and u <= 1
end
local function filter(a, f)
	local o = {}
	for i, v in a do
		if f(v, i) then
			table.insert(o, v)
		end
	end
	return o
end
local function find(a, f)
	for i, v in a do
		if f(v, i) then
			return v
		end
	end
	return nil
end
local function some(a, f): boolean
	for i, v in a do
		if f(v, i) then
			return true
		end
	end
	return false
end
local function every(a, f): boolean
	for i, v in a do
		if not f(v, i) then
			return false
		end
	end
	return true
end
local function reversed(a)
	local o = {}
	for i = #a, 1, -1 do
		table.insert(o, a[i])
	end
	return o
end
local function sleep(t: number)
	coroutine.yield(t)
end
local function untilTrue(f: () -> boolean)
	coroutine.yield(f)
end

local Sim = {}
Sim.__index = Sim

-- opt: data(rules, monster, story, house, map), world, seats({human,id,name} 셋), seed, save({ph,seed,B})
function Sim.new(opt)
	local self = setmetatable({}, Sim)
	local data, save = opt.data, opt.save
	self.D, self.w = data, opt.world
	self.seed = ((save and save.seed) or opt.seed) % 4294967296
	self.R = rng(self.seed)
	self.T, self.events, self.says, self.sayEnd, self.dist = 0, {}, {}, 0, {}
	self.P = {}
	for i, s in opt.seats do
		self.P[i] = {
			i = i, human = s.human == true, id = s.id, name = s.name or data.story.names[i], role = nil,
			x = 0, z = 150, yaw = 0, pitch = 0, spd = 0, light = false, side = "out", state = "free", climb = nil,
			arm = 0, caught = 0, taken = false, seen = false, escaped = false, sticks = 0, tele = 0, safe = 0, mash = 0,
			hidden = false, skip = false,
		} :: any
	end
	self.F = {}
	for i, p in self.P do
		self.F[i] = Friend.new(self, p)
	end
	self.M = Monster.new(self)
	local L, n = rng(bit32.bxor(self.seed, 0x5bd1)), data.rules.sticks -- 막대 모양: 판마다 다르다
	repeat
		self.layout = {}
		local kinds, seen = 0, {}
		for i = 1, n.count do
			local base = if i % 2 == 0 then { 1, 2, 3 } else { 7, 6, 5 }
			local d = if L.next() < 0.72 then L.pick(base) else L.int(8)
			self.layout[i] = d
			if not seen[d] then
				seen[d] = true
				kinds += 1
			end
		end
	until kinds >= n.minDifferent
	local mix = L.shuffle({ 1, 2, 3, 4, 5, 6 })
	self.known = {}
	for i = 1, n.known do
		self.known[i] = mix[i]
	end
	table.sort(self.known)
	self.box = self:newBox(false, 0)
	self.loose, self.pain, self.lost, self.goal, self.ph, self.sub, self.night2T = {}, 0, false, nil, "wait", "", 0
	self.chase2, self.bellCd, self.holdCd, self.B, self.restored, self.dec, self.silent, self.fails = false, {}, 0, -1, false, {}, false, 0
	self.snagged, self.pull, self.redo, self.exit, self.empty, self.ck, self.visit, self.nearSaid = nil, 0, false, false, {}, {}, {}, {}
	if save then
		self:setB(save.B, true)
	end
	self.saved = (save and save.ph) or "night1"
	self.gen = coroutine.create(function()
		self:script(self.saved)
	end)
	self.waitFor = 0
	return self
end

-- ── 도구 ──
function Sim:newBox(open, tray)
	return { open = open, slots = { 0, 0, 0, 0, 0, 0 }, tray = tray, wrong = 0, last = -1, always = false }
end
function Sim:ev(e)
	table.insert(self.events, e)
end
function Sim:humans()
	return filter(self.P, function(p)
		return p.human
	end)
end
function Sim:setB(i, quiet)
	self.B = i
	for k, p in self.P do
		p.role = if k == i then "B" else "O"
	end
	local o = {}
	for k = 1, 3 do
		if k ~= i then
			table.insert(o, k)
		end
	end
	self.O1 = find(o, function(k)
		return not self.P[k].human
	end) or o[1]
	self.O2 = find(o, function(k)
		return k ~= self.O1
	end)
	if not quiet then
		self:ev({ t = "B", i = i })
	end
end
function Sim:names(x)
	local n = { A = self.P[1].name, B = if self.B >= 1 then self.P[self.B].name else "" } :: any
	if x then
		for k, v in x do
			n[k] = v
		end
	end
	return n
end
-- 대사의 사람 표시를 사람 번호로 바꾼다. 데이터의 0,1,2는 여기서 1,2,3이 된다.
function Sim:who(k)
	if type(k) == "number" then
		return k + 1
	elseif k == "B" then
		return self.B
	elseif k == "O1" then
		return self.O1
	elseif k == "O2" then
		return self.O2
	elseif k == "ST" then
		return self.snagged or self.O2
	elseif k == "FR" then
		local f = find(self.P, function(p)
			return not p.human and p.role ~= "B" and not p.taken
		end)
		if f then
			return f.i
		end
		return (find(self.P, function(p)
			return p.role ~= "B" and not p.taken
		end) or self.P[1]).i
	elseif k == "X" then
		local c = filter(self.P, function(p)
			return not p.human
		end)
		return (if #c > 0 then c[self.R.int(#c) + 1] else self.P[self.R.int(3) + 1]).i
	elseif k == "T" then
		return self.tk or 1
	elseif k == "W" then
		return self.wk or 1
	end
	return k
end
function Sim:line(l, x)
	local w = self:who(l.who)
	local t = l.t or l.cap
	if l.v then
		t = (type(w) == "number" and l.v[tostring(w - 1)]) or l.v["0"] or l.v["1"] or l.v["2"]
	end
	local text = fillText(t, self:names(x))
	return {
		t = "say",
		who = if l.cap then "cap" else w,
		name = if type(w) == "number" then self.P[w].name else ((w and self.D.story.people[w]) or ""),
		text = text,
		d = if l.d then l.d else max(1.7, 1.15 + (utf8.len(text) or #text / 3) * 0.085),
		far = l.far or 0, card = l.card or 0, pic = l.pic or 0,
	} :: any
end
-- 겹치지 않게 줄 세워 말한다. now: 하던 말을 끊는다
function Sim:say(key, opt)
	opt = opt or {}
	local src = if type(key) == "table" then key else self.D.story.lines[key]
	local ls = if opt.one then { src[self.R.int(#src) + 1] } else src
	if opt.now then
		table.clear(self.says)
		self.sayEnd = self.T
	elseif opt.one and #self.says > 0 then
		return
	end
	for _, l in ls do
		local e = self:line(l, opt.x)
		e.to = opt.to
		table.insert(self.says, e)
	end
end
function Sim:once(k, cd): boolean
	if (self.dec[k] or -1) > self.T then
		return false
	end
	self.dec[k] = self.T + (cd or 1e9)
	return true
end
function Sim:hush() -- 하던 말을 모두 끊는다
	table.clear(self.says)
	self.sayEnd = self.T
end
function Sim:pump()
	while #self.says > 0 and self.T >= self.sayEnd do
		local e = table.remove(self.says, 1) :: any
		self:ev(e)
		self.sayEnd = self.T + e.d + 0.15
	end
end
function Sim:quiet(): boolean
	return #self.says == 0 and self.T >= self.sayEnd - 0.1
end
function Sim:setGoal(k, x)
	local g, o = nil, self.goal
	if k then
		g = { k = k, text = self.D.story.goals[k], n = x and x.n, m = x and x.m }
	end
	if g and o and g.k == o.k and g.n == o.n and g.m == o.m then
		return
	end
	self.goal = g
end
function Sim:phase(p)
	self.ph, self.sub = p, ""
	self:ev({ t = "ph", ph = p })
end
function Sim:place(i, x, z, yaw, side)
	local p = self.P[i]
	p.x, p.z, p.yaw, p.side, p.spd, p.climb, p.state, p.pitch = x, z, yaw, side, 0, nil, "free", 0
	p.tele += 1
	self.F[i].path = {}
end
function Sim:cut(id, dur, key, x)
	for _, p in self.P do
		p.skip = false
	end
	self.cutId = id
	local e = { t = "cut", id = id, d = dur } :: any
	if x and x.args then
		for k, v in x.args do
			e[k] = v
		end
	end
	self:ev(e)
	local t0 = self.T
	if key then
		self:say(key, { now = true, x = x and x.names })
	end
	untilTrue(function()
		if every(self:humans(), function(p)
			return p.skip
		end) then
			self:hush()
			return true
		end
		return self.T - t0 >= dur and self:quiet()
	end)
	self:ev({ t = "cutend", id = id })
	self.cutId = nil
end
function Sim:checkpoint(ph)
	self.saved = ph
	self:ev({ t = "save", s = { ph = ph, seed = self.seed, B = self.B, wrong = 0 } })
end

-- ── 이야기 ──
function Sim:script(from)
	if from == "night1" then
		self:night1()
		from = "day"
	end
	if from == "day" then
		self:day()
	end
	self:night2()
	self:ending()
end

local X = { -1.1, 0.1, 1.2 }

function Sim:night1()
	local N, W = self.D.rules.night1, self.w
	local function H()
		return self:humans()
	end
	local function lead(): number
		local m = -math.huge
		for _, p in H() do
			m = max(m, W:trailS(p.x, p.z))
		end
		return m
	end
	self:phase("trail")
	self:checkpoint("night1")
	for i, p in self.P do
		self:place(i, X[i], 151 + (if i == 2 then 1.4 else 0), 0, "out")
		p.light = false
	end
	self:cut("intro", 14, "intro", { args = { card = "night1" } })
	self:setGoal("trail")
	for _, p in self.P do
		if not p.human then
			p.light = true
		end
	end
	self:ev({ t = "tut" })
	-- 울타리까지 걷는 시간이 50초 남짓이 되도록, 오르막 중간에서 시작한다
	for i in self.P do
		local qx, qz, qa = W:trailAt(N.start + (if i == 2 then 0 else 1.3))
		local x, z = W:move("out", qx + X[i], qz, 0, 0)
		self:place(i, x, z, qa, "out")
	end
	untilTrue(function()
		return lead() > N.trail1
	end)
	self:say("trail1")
	untilTrue(function()
		return lead() > N.drag1
	end)
	untilTrue(function()
		return self:quiet()
	end)
	self:dragSfx(1)
	sleep(1.8)
	self:say("drag1")
	untilTrue(function()
		return lead() > N.drag2
	end)
	untilTrue(function()
		return self:quiet()
	end)
	self:dragSfx(2)
	sleep(2)
	self:say("drag2")
	untilTrue(function()
		return some(H(), function(p)
			return p.z < 33 or p.side == "in"
		end)
	end)
	self.ph = "fence"
	self:setGoal("fence")
	table.clear(self.says)
	self:say("fence")
	untilTrue(function()
		return some(self.P, function(p)
			return p.side == "in"
		end)
	end)
	self.silent = true
	self:ev({ t = "silence" })
	sleep(2.2)
	self:say("silence", { now = true })
	untilTrue(function()
		return every(H(), function(p)
			return p.side == "in"
		end)
	end)
	self.ph = "approach"
	self:setGoal("approach")
	untilTrue(function()
		return some(H(), function(p)
			return p.z < -9
		end)
	end)
	self:say("shrine")
	untilTrue(function()
		return some(H(), function(p)
			return dist2(p.x, p.z, 0, -31.5) < 6.5
		end)
	end)
	self:setGoal("open")
	self.sub = "open"
	untilTrue(function()
		return self.box.open
	end)
	self.ph = "box"
	for i, d in self.layout do
		self.box.slots[i] = 1 + d
	end
	for _, p in H() do
		p.spd = 0
	end
	self:cut("box", N.boxLook, "box")
	self:setGoal("touch")
	self.sub = "touch"
	local ai = nil
	for _, i in { 1, 3, 2 } do
		if not self.P[i].human then
			ai = self.P[i]
			break
		end
	end
	if ai then
		sleep(3.2)
		self.F[ai.i]:go(0.5, -31.6)
		local t0 = self.T
		untilTrue(function()
			return dist2(ai.x, ai.z, 0.5, -31.6) < 0.9 or self.T - t0 > 6
		end)
		self:touch(ai.i)
	else
		local n = self.T + N.nagEvery
		while self.B < 1 do
			sleep(0.3)
			if self.T > n then
				self:say("nag", { one = true })
				n = self.T + N.nagEvery
			end
		end
	end
	self:setGoal(nil)
	self:say("touch", { now = true })
	sleep(1.5)
	self.ph = "peek"
	self:ev({ t = "panicbell", x = 0, z = -92 })
	table.clear(self.says)
	sleep(2.4)
	self:say("peek", { now = true })
	local pt = self:peekTree()
	self.M:peek(pt)
	self:ev({ t = "peek", x = pt.x, z = pt.z })
	sleep(N.peekHold)
	self.ph = "chase1"
	self:setGoal("run")
	self:say("run", { now = true })
	self:ev({ t = "chase", n = 1 })
	self.box.slots = { 0, 0, 0, 0, 0, 0 }
	self.box.spill = true
	self.route = { { 0, -31 }, { 1.5, -25 } }
	for _, q in reversed(W.map.paths[1].pts) do
		table.insert(self.route, q)
	end
	table.insert(self.route, { 0, 21 })
	for _, q in reversed(W.map.trail) do
		table.insert(self.route, q)
	end
	-- 울타리에서 걸릴 사람
	self.snagPlan = nil
	for _, i in { self.O2, self.O1, self.B } do
		if not self.P[i].human then
			self.snagPlan = i
			break
		end
	end
	-- 두 번 붙잡히거나 친구를 못 빼내면 사당에서 다시 달아난다
	while not self:flee(N) do
		self:again()
	end
	self:lastLook(H)
	self.silent = false
	self:phase("rescue")
	for i in self.P do
		self:place(i, X[i], 149, pi, "out")
	end
	self:cut("rescue", 12, "rescue")
end
function Sim:flee(N): boolean
	self.redo, self.snagged, self.pull = false, nil, 0
	for i, f in self.F do
		if not self.P[i].human then
			f:go(if i == self.O2 then 1.6 else -1.8, 21.1, true)
			self.P[i].light = true
		end
	end
	sleep(N.chaseGrace)
	self.M:startChase(self.route)
	self:snagScene(N)
	if self.redo then
		return false
	end
	untilTrue(function()
		return self.redo or every(self:humans(), function(p)
			return p.side == "out" and not p.climb
		end)
	end)
	return not self.redo
end
function Sim:again()
	self.fails += 1
	self:hush()
	self:setGoal(nil)
	self:ev({ t = "black" })
	sleep(1.7)
	self.snagged, self.pull = nil, 0
	local bx = { -1.3, 0.15, 1.5 }
	for i, p in self.P do
		self:place(i, bx[i], -28 + (if i == 2 then -0.7 else 0), pi, "in")
		p.stumble = 0
	end
	self.M.wait = 0
	local pt = self:peekTree()
	self.M:peek(pt)
	self.dist = {}
	self:ev({ t = "retry" })
	self:setGoal("run")
	self:say("run", { now = true })
end
function Sim:down(p, m): boolean
	return p.side == "out" and not p.climb and self.w:trailS(p.x, p.z) < self.w.trailLen - m
end
-- 울타리를 넘은 뒤: 괴물은 안쪽에서 매달려 흔들고, 사람은 산길로 5초쯤 내려간다
function Sim:lastLook(H)
	local N, W, t0 = self.D.rules.night1, self.w, self.T
	local wx, wz = W:trailAt(W.trailLen - 11)
	local fx, fz = W:trailAt(W.trailLen - 34)
	self:setGoal("down")
	local skip = if self.ph == "night2" then self.B else -1
	local ai = filter(self.F, function(_, i)
		return not self.P[i].human and i ~= skip
	end)
	for k, f in ai do
		f:go(wx + (if k > 1 then 1.1 else -1.1), wz + (k - 1) * 0.8, true)
	end
	untilTrue(function()
		return self.M.st == "cling" or self.T - t0 > 13
	end)
	local t1 = self.T
	sleep(1)
	self:say("behind", { now = true })
	local told, gone = false, false
	untilTrue(function()
		if not told and self.T - t1 > 4.2 then
			told = true
			self:say("down")
		end
		if not gone and some(H(), function(p)
			return self:down(p, 9)
		end) then
			gone = true
			for k, f in ai do
				f:go(fx + (if k > 1 then 1 else -1), fz, true)
			end
		end
		local function far(p)
			return self:down(p, N.downRun)
		end
		return self.T - t1 > 3 and (every(H(), far) or (self.T - t1 > 25 and some(H(), far)))
	end)
	table.clear(self.says)
	self:ev({ t = "clingend" })
	self:setGoal(nil)
	sleep(1.3)
	self.M:set("hide", { on = false })
	self:ev({ t = "chaseend" })
end
function Sim:snagScene(N)
	local pl = self.snagPlan
	if pl then
		local p = self.P[pl]
		untilTrue(function()
			return self.redo or some(self:humans(), function(h)
				return h.side == "out" or h.climb ~= nil
			end)
		end)
		if self.redo then
			return
		end
		-- 걸릴 친구는 사람이 넘을 때 바로 뒤에 붙는다
		if dist2(p.x, p.z, 1.6, 21) > 4 then
			local h = find(self:humans(), function(q)
				return q.side == "out" or q.climb ~= nil
			end)
			self:place(pl, clamp(h.x + 1.5, -4, 4), 20.9, pi, "in")
		end
		self:climb(p)
		sleep(1.65)
		if self.redo then
			return
		end
		self:snag(p)
	else
		local order = {}
		untilTrue(function()
			local hs = self:humans()
			for _, h in hs do
				if (h.climb or h.side == "out") and not table.find(order, h.i) then
					table.insert(order, h.i)
				end
			end
			return self.redo or #order >= 3 or #hs < 3
		end)
		if self.redo then
			return
		end
		local p = self.P[order[3] or 1]
		if #order >= 3 and p.human and p.climb then
			untilTrue(function()
				return not p.climb or p.climb.k > 0.6
			end)
			self:snag(p)
		end
	end
	if not self.snagged then
		return
	end
	local t0, easy = self.T, self.fails >= 2
	self.snagEnd = t0 + (if easy then N.snagEasy else N.snagTime)
	self:setGoal("pull")
	self:say("snag", { now = true })
	local h, at, key = 0, { 4.2, 8.6 }, { "hurry1", "hurry2" }
	untilTrue(function()
		if h < 2 and self.T - t0 > at[h + 1] then
			h += 1
			self:say(key[h], { now = true })
		end
		return self.redo or self.pull >= N.pullNeed or self.T > self.snagEnd
	end)
	if self.redo then
		return
	end
	local p = self.P[self.snagged]
	if self.pull < N.pullNeed and not easy then
		self:dragIn(p)
		self.redo = true
		return
	end
	p.state = "free"
	local cd = self.D.rules.night2.climb
	local ct = cd - 1.16
	p.climb = { t = ct, d = cd, from = "in", x = p.x, k = ct / cd }
	p.yaw = pi
	self:ev({ t = "freed", i = p.i, t0 = ct, help = self.pull >= N.pullNeed })
	self:say("pulled", { now = true })
	untilTrue(function()
		return not p.climb
	end)
	self.snagged = nil
	if not p.human then
		local qx, qz = self.w:trailAt(self.w.trailLen - 11)
		self.F[p.i]:go(qx + 1.1, qz, true)
	end
end
-- 못 빼냈다: 안쪽으로 끌려간다
function Sim:dragIn(p)
	local Mo, t0, z0 = self.M, self.T, p.z
	local mx, mz = Mo.x, min(Mo.z, 21)
	self:ev({ t = "snagfail", i = p.i, x = p.x })
	self:say("snagfail", { now = true })
	p.state, p.mash = "grabbed", 0
	Mo.wait = 99
	untilTrue(function()
		local t = self.T - t0
		local e, k = clamp(t / 0.35), clamp((t - 0.3) / 1.2)
		p.z = z0 - 5 * k * k
		Mo.x = mx + (p.x - mx) * e
		Mo.z = mz + (z0 - 1.1 - mz) * e - 5 * k * k
		Mo.y = self.w:ground(Mo.x, Mo.z) + 0.95
		Mo.yaw, Mo.v = pi, 2
		Mo.a0 = { Mo.x, Mo.y, Mo.z, 0 }
		Mo.a1 = Mo.a0
		return k >= 1
	end)
end
function Sim:snag(p)
	self.snagged, self.pull = p.i, 0
	p.climb, p.state, p.side, p.z, p.spd = nil, "snag", "in", self.w.map.climb.z, 0
	self:ev({ t = "snag", i = p.i, x = p.x })
end
function Sim:snagHold(): boolean
	return self.snagged ~= nil
end
-- 사람이 볼 자리와 나무 사이에 친구가 서 있으면 그 나무는 피한다
function Sim:crowd(x, z): number
	local e = 0
	for _, h in self:humans() do
		local a = atan2(x - h.x, z - h.z)
		for _, q in self.P do
			if q ~= h then
				local d = dist2(q.x, q.z, h.x, h.z)
				if d > 6 then
					continue
				end
				local k = abs(a - atan2(q.x - h.x, q.z - h.z)) % 6.2832
				if k > 3.1416 then
					k = 6.2832 - k
				end
				if k < atan2(0.55, max(0.3, d)) + 0.12 then
					e += 9
				end
			end
		end
	end
	return e
end
-- 사당 지붕과 기둥에 가리는 방향도 피한다
function Sim:shrineCut(x, z): number
	local e = 0
	for _, h in self:humans() do
		for i = 1, 39 do
			local k = i / 40
			local a, b = h.x + (x - h.x) * k, h.z + (z - h.z) * k
			if abs(a) < 2.3 and abs(b + 33.6) < 2.3 then
				e += 14
				break
			end
		end
	end
	return e
end
function Sim:peekTree()
	local c = self.w.map
	local b, s, h = c.trees[4], 1e9, self:humans()[1]
	for _, t in c.trees do
		if t.r < 0.27 then
			continue
		end
		local d = dist2(t.x, t.z, h.x, h.z)
		if t.z > -36 or d > 20 or d < 8.5 then
			continue
		end
		local e = abs(d - 10.5) + self.w:block(h.x, h.z, t.x, t.z) * 12 + abs(t.x) * 0.1 + self:crowd(t.x, t.z) + self:shrineCut(t.x, t.z)
		if e < s then
			s, b = e, t
		end
	end
	return b
end
function Sim:dragSfx(n)
	local h, hs = nil, -math.huge
	for _, p in self:humans() do
		local s = self.w:trailS(p.x, p.z)
		if s >= hs then
			h, hs = p, s
		end
	end
	local fx, fz = fwd(h.yaw)
	local sd, r = if n == 1 then 1 else -1, if n == 1 then 24 else 13
	self:ev({ t = "drag", n = n, x = h.x + fx * 5 - fz * r * sd, z = h.z + fz * 5 + fx * r * sd, dx = fx, dz = fz })
end
function Sim:touch(i)
	if self.B >= 1 then
		return
	end
	self:setB(i)
	self:ev({ t = "touch", i = i })
end
-- 괴물이 쫓는 사람: 걸린 친구, 아직 안쪽에 있는 사람, 아직 안쪽에 있는 친구 차례. 아무도 없으면 nil
function Sim:lastRunner()
	if self:snagHold() then
		return self.P[self.snagged]
	end
	local inn = filter(self.P, function(p)
		return p.side == "in"
	end)
	local hu = filter(inn, function(p)
		return p.human
	end)
	local b, s = nil, 1e9
	for _, p in if #hu > 0 then hu else inn do
		local _, q = polyDist(self.route, p.x, p.z)
		if q < s then
			s, b = q, p
		end
	end
	return b
end
-- 첫째 밤: 한 번은 넘어졌다 일어나고, 두 번째는 사당에서 다시. 두 번 되돌아간 뒤로는 봐준다
function Sim:softCatch(p)
	p.stumble = (p.stumble or 0) + 1
	if p.stumble >= 2 and self.fails < 2 then
		self.redo = true
		self.M.v = 0
		self:ev({ t = "soft", i = p.i, back = 1 })
		return
	end
	if self.fails >= 2 and p.z > 19.5 then
		self.M.wait = 3
		self:climb(p)
		return
	end
	local W, m = self.w, self.M
	local _, s = polyDist(self.route, p.x, p.z)
	local qx, qz = m:rAt(max(s, m.s) + 9)
	local side = if qz > 22.9 then "out" else "in"
	if p.side == "in" and side == "out" then
		qx, qz, side = clamp(qx, -3, 3), 20.6, "in"
	end
	if p.side == "out" then
		side = "out"
	end
	local x, z = W:move(side, qx, qz, 0, 0)
	local nx, nz = m:rAt(s + 14)
	self:place(p.i, x, z, if side == "in" and z > 20 then pi else yawTo(nx - x, nz - z), side)
	local back = max(0, s - self.D.monster.n1.setBack)
	m.x, m.z = m:rAt(back)
	m.y = W:ground(m.x, m.z) + 1
	m.s, m.wait, m.a1 = back, 2.2, { m.x, m.y, m.z, 0 }
	m:leap()
	m.k = 0
	self:ev({ t = "soft", i = p.i })
	if self:once("c1", 8) then
		self:say("caught1")
	end
end

function Sim:day()
	local H, R = self.D.house, self.D.rules.house
	if self.B < 1 then
		local f = find(self.P, function(p)
			return not p.human
		end)
		self:setB(if f then f.i else 1)
	end
	self:phase("home")
	self:checkpoint("day")
	self:setGoal(nil)
	self.M.on = false
	for _, p in self.P do
		p.light, p.hidden = false, false
	end
	self:cut("home", 24, "home", { args = { card = "day" } })
	self:phase("house")
	self.sub = "talk"
	local k = 0
	for i, p in self.P do
		if i == self.B then
			self:place(i, H.bed[1], H.bed[2], 0, "house")
			p.state = "bed"
		else
			k += 1
			local s = H.spawn[k]
			self:place(i, s[1], s[2], s[3], "house")
		end
	end
	self.g = { st = "sit" }
	self.sub = "grandma1"
	self:cut("grandma1", 13, "grandma1")
	self.g.st = "phone"
	self.sub = "explore"
	self:setGoal("explore")
	self.found = false
	local t0 = self.T
	sleep(2)
	self:say("phone")
	local hinted, dream = false, false
	local f = find(self.F, function(_, i)
		return not self.P[i].human and i ~= self.B
	end)
	local spots, fi, ft = { { 1.6, -1.2 }, { 1.2, -3.4 }, { -1.7, 1.2 }, { 1.8, 1.2 } }, 0, self.T + 9
	while not self.found do
		sleep(0.25)
		local t = self.T - t0
		if f and self.T > ft then
			ft = self.T + 13
			local s = spots[fi % #spots + 1]
			fi += 1
			f:go(s[1], s[2])
		end
		if not dream and t > R.nightmareAfter and not self.P[self.B].human then
			dream = true
			self:say("nightmareB")
		end
		if not hinted and t > R.hintAfter then
			hinted = true
			self:say("hintself")
		end
	end
	self:say("found", { now = true })
	self.g.st = "back"
	self:setGoal("showit")
	self.sub = "show"
	self.shown = false
	if f then
		f:go(1.5, 0.9)
	end
	untilTrue(function()
		return self.shown
	end)
	self.g.st = "sit"
	self.sub = "truth"
	self:setGoal(nil)
	self:cut("confront", 11, "confront")
	self:cut("truth", 49, "truth")
	self:paper()
	self:cut("drawing", 30, "drawing")
	self.P[self.B].state = "free"
end

function Sim:night2()
	local N, W, Mo = self.D.rules.night2, self.w, self.M
	local FP = filter(self.P, function(p)
		return p.i ~= self.B
	end)
	local hum = filter(FP, function(p)
		return p.human
	end)
	self:phase("night2")
	self:checkpoint("night2")
	self.sub = "enter"
	self.silent = false
	local b = self.P[self.B]
	b.state, b.hidden, b.light, b.x, b.z, b.side = "eyes", true, false, 0, -40, "in"
	for k, p in FP do
		self:place(p.i, if k > 1 then 1.2 else -1, 28 + (k - 1) * 0.6, 0, "out")
		p.arm, p.caught, p.taken, p.escaped, p.sticks, p.hidden, p.light = 0, 0, false, false, 0, false, false
	end
	for _, f in self.F do
		f:follow()
	end
	local cnt = if #hum == 1 and #self:humans() == 1 then N.scatterSolo else N.scatterParty
	local SR, ids = rng(bit32.bxor(self.seed, 0x77a1)), {}
	for i, l in W.map.landmarks do
		ids[i] = l.id
	end
	local mix, lms = SR.shuffle(ids), {}
	for i = 1, cnt do
		lms[i] = mix[i]
	end
	self.loose = {}
	for k, id in lms do
		local s = SR.pick(filter(W.map.spots, function(s)
			return s.lm == id
		end))
		self.loose[k] = { id = k - 1, x = s.x, z = s.z, lm = id, lm0 = id, got = false }
	end
	self.empty, self.ck, self.visit, self.nearSaid, self.exit = {}, {}, {}, {}, false
	for k, id in SR.shuffle(filter(ids, function(id)
		return not table.find(lms, id)
	end)) do
		self.empty[id] = 1 + (k - 1) % 2
	end
	self.box = self:newBox(true, 6 - cnt)
	self.total, self.pain, self.lost, self.restored, self.chase2, self.night2T = cnt, 0, false, false, false, 0
	self:paper()
	self:cut("night2", 7, nil, { args = { card = "night2" } })
	self:say("night2")
	self:setGoal("enter")
	untilTrue(function()
		return some(FP, function(p)
			return p.side == "in" and not p.climb
		end)
	end)
	Mo:start2(-8, -84)
	self.sub = "hunt"
	self:ev({ t = "hunt" })
	self:say("begin")
	local function act()
		return filter(FP, function(p)
			return p.human and not p.taken
		end)
	end
	local function followAll()
		for i, f in self.F do
			if not self.P[i].human then
				f:follow()
			end
		end
	end
	while true do
		sleep(0.1)
		local a = act()
		if #a == 0 then
			return
		end
		if self.chase2 then
			if every(a, function(p)
				return p.side == "out" and not p.climb
			end) then
				self:lastLook(act)
				return
			end
		elseif every(a, function(p)
			return p.escaped
		end) then
			return
		end
		if self.restored and not self.chase2 then
			self.chase2 = true
			self.sub = "escape"
			self:setGoal("escape")
			self:ev({ t = "chase", n = 2 })
			Mo:set("scream", { path = {} })
			self:say("restored", { now = true })
			self.exit = true
			sleep(1.2)
			if not self.lost then
				self:say("chase2")
			end
			self:say("exitlight")
			followAll()
		end
		-- 시간이 다 됐다: 마지막 말이 끝나면 비명을 지르고 쫓아온다
		if self.lost and not self.chase2 and self.T - self.lostT > 1 and self:quiet() then
			self.chase2, self.holds, self.sub, self.exit = true, 9, "escape", true
			self:ev({ t = "chase", n = 2 })
			if Mo.st ~= "grab" and Mo.st ~= "drag" then
				Mo:set("scream", { path = {} })
			end
			followAll()
			sleep(1.4)
			self:say("exitlight")
		end
		self:night2Goal()
	end
end
function Sim:count()
	local got, set = 0, 0
	for _, s in self.loose do
		if s.got then
			got += 1
		end
	end
	for _, s in self.box.slots do
		if s > 0 then
			set += 1
		end
	end
	return got, set
end
function Sim:night2Goal()
	if self.chase2 then
		self:setGoal(if self.restored then "escape" else "leave")
		return
	end
	if self.lost or self.sub == "enter" then
		return
	end
	local got, set = self:count()
	if got < self.total and (self.box.tray == 0 or set == 0) then
		self:setGoal("sticks", { n = got, m = self.total })
	else
		self:setGoal("place", { n = set, m = 6 })
	end
end
function Sim:ending()
	local hum = filter(self.P, function(p)
		return p.i ~= self.B and p.human
	end)
	local allTaken = every(hum, function(p)
		return p.taken
	end)
	local e = "C"
	if allTaken then
		e = "D"
	elseif self.restored then
		e = if some(self.P, function(p)
			return p.seen
		end) then "B" else "A"
	end
	local res, gone, seen = {}, {}, {}
	for i, p in self.P do
		local lost = p.seen
		if e == "D" then
			lost = true
		elseif e == "C" then
			lost = p.i == self.B or p.seen or p.taken
		end
		res[i] = { i = p.i, name = p.name, seen = p.seen, taken = p.taken, lost = lost }
		if lost then
			table.insert(gone, p.name)
		end
		if p.seen then
			table.insert(seen, p.name)
		end
	end
	self.finish = { e = e, res = res }
	self.M.on = false
	self:setGoal(nil)
	local nm = { S = table.concat(seen, ", "), M = table.concat(gone, ", ") }
	self:phase("ending")
	self:ev({ t = "end", e = e, res = res })
	sleep(2.2)
	local ls = table.clone(self.D.story.endings[e].lines)
	if e == "B" and self.P[self.B].seen then
		ls[1] = { cap = "상자는 다시 닫혔다. 막대는 여섯 개 모두 제자리였다." }
	end
	self:cut("end" .. e, 16, ls, { names = nm, args = { res = res } })
	self:cut("final", 15, self.D.story.final, { args = { e = e } })
	self.ph = "result"
	self:ev({ t = "result", e = e, res = res })
	untilTrue(function()
		return false
	end)
end

-- ── 한 틱 ──
function Sim:step(dt)
	self.T += dt
	local w = self.waitFor
	if type(w) == "number" then
		self.waitFor = w - dt
		if self.waitFor <= 0 then
			self:next()
		end
	elseif w() then
		self:next()
	end
	self:pump()
	local live = not self.cutId
	for i, p in self.P do
		p.safe = max(0, p.safe - dt)
		if p.climb then
			self:climbStep(p, dt)
		end
		if not p.human and live and p.state == "free" then
			self.F[i]:step(dt)
			if self.ph == "night2" then
				local L = self.F[i]:leader()
				if L then
					p.light = L.light
				end
			end
		end
	end
	if self.ph == "chase1" then
		for i, p in self.P do
			if not p.human and p.side == "in" and not p.climb and p.state == "free" and i ~= self.snagPlan and p.z > 20.2 then
				self:climb(p)
				local qx, qz = self.w:trailAt(self.w.trailLen - 11)
				self.F[i]:go(qx - 1.1, qz + 0.8, true)
			end
		end
	end
	if self:snagHold() then
		self.pull = max(0, self.pull - dt * self.D.rules.night1.pullDecay)
	end
	if live and self.M.on then
		if self.M.mode == 1 then
			self.M:step1(dt)
		else
			self.night2T += dt
			self.M:step2(dt)
			self:night2Step(dt)
		end
	end
	if live and self.ph == "night2" then
		for _, p in self.P do
			if p.human and p.side == "in" then
				self:crossRope(p, "p")
			end
		end
	end
end
function Sim:next()
	local ok, v = coroutine.resume(self.gen)
	if not ok then
		error(debug.traceback(self.gen, tostring(v)))
	end
	if coroutine.status(self.gen) == "dead" then
		self.waitFor = function()
			return false
		end
	else
		self.waitFor = if v == nil then 0 else v
	end
end
function Sim:night2Step(dt)
	local N, Mo, B = self.D.rules.night2, self.M, self.P[self.B]
	if not self.lost and not self.chase2 then
		self:addPain(dt / N.painTime)
	end
	for _, p in self.P do
		if p.role == "B" or p.taken then
			continue
		end
		if p.human and p.state == "free" and p.side == "in" and p.spd > 3 and self:once("run" .. p.i, 0.6) then
			Mo:hear(p.x, p.z, self.D.monster.n2.hearRun, "run")
		end
		if p.state == "grabbed" then
			p.gt += dt
			if
				some(self.P, function(q)
					return q ~= p
						and q.role ~= "B"
						and not q.taken
						and q.state == "free"
						and dist2(q.x, q.z, p.x, p.z) < 2.4
						and (not q.human or q.helping == p.i)
				end)
			then
				p.mash += dt * N.friendHelp
			end
			if p.mash >= N.grabMash or p.gt > N.grabTime then
				self:free(p)
			end
		end
		if
			p.human
			and not p.escaped
			and p.side == "out"
			and not p.climb
			and not self.chase2
			and not self.lost
			and self.sub ~= "enter"
			and self:down(p, N.leaveRun)
		then
			p.escaped = true
			self:ev({ t = "escaped", i = p.i })
		end
	end
	if not self.chase2 and not self.lost then
		self:places(dt)
	end
	-- B의 도움(AI)
	if not B.human and not self.lost then
		self:aiB(dt)
	end
	-- 친구의 말
	local near = find(self.P, function(p)
		return p.human and not p.taken and p.role ~= "B" and dist2(p.x, p.z, Mo.x, Mo.z) < 12
	end)
	if near and not self.chase2 and #self.says == 0 and self:once("scared", 34) then
		self:say("scared", { one = true })
	end
end
-- 표식 일곱 자리: 다가간 사람이 말하고, 빈 자리는 둘러보면 종이가 떨어진다
function Sim:places(dt)
	local N, st = self.D.rules.night2, self.M.st
	local calm = not (st == "chase" or st == "rush" or st == "grab" or st == "drag")
	local left = some(self.loose, function(s)
		return not s.got
	end)
	for _, l in self.w.map.landmarks do
		if self.ck[l.id] then
			continue
		end
		local em = self.empty[l.id]
		if not em and every(self.loose, function(s)
			return s.lm0 ~= l.id or s.got
		end) then
			self.ck[l.id] = true
			continue
		end
		for _, p in self.P do
			if not p.human or p.role == "B" or p.taken or p.side ~= "in" or p.state ~= "free" or p.climb then
				continue
			end
			local d = dist2(p.x, p.z, l.x, l.z)
			if left and calm and not self.nearSaid[l.id] and d < N.nearR and abs(wrapPi(yawTo(l.x - p.x, l.z - p.z) - p.yaw)) < 0.8 and self:quiet() then
				self.nearSaid[l.id] = true
				self.wk = p.i
				self.nk = ((self.nk or self.R.int(4)) + 1) % 4
				self:say({ self.D.story.lines.lmnear[self.nk + 1] })
			end
			if em and d < N.lookR then
				local v = (self.visit[l.id] or 0) + dt
				self.visit[l.id] = v
				if v > N.lookT and ((calm and self:quiet()) or v > 9) then
					self.ck[l.id], self.nearSaid[l.id], self.wk = true, true, p.i
					self:ev({ t = "empty", id = l.id })
					if calm and left then
						local n = self.D.story.lines[if em == 1 then "lmcrest" else "lmbox"]
						local k = (self["e" .. em] or -1) + 1
						self["e" .. em] = k
						self:say({ n[k % #n + 1] })
					end
					break
				end
			end
		end
	end
end
function Sim:aiB(_dt)
	local N, Mo = self.D.rules.night2, self.M
	local pr = Mo:prey()
	if #pr == 0 then
		return
	end
	local p, d = pr[1], 1e9
	for _, q in pr do
		local e = dist2(q.x, q.z, Mo.x, Mo.z)
		if e < d then
			d, p = e, q
		end
	end
	if self.chase2 then
		if Mo.st == "final" and d < 4.6 and Mo.holdT == 0 and self.holds < 3 and self:once("aihold", 9) then
			self.holds += 1
			Mo:hold(N.holdTime)
			self:say("hold", { now = true })
		end
		return
	end
	if self.night2T < 12 then
		return
	end
	if p.light and Mo.st == "suspicious" and d < 26 and self:once("lw", 45) then
		self:say("lightwarn")
	elseif d < 13 and Mo.st ~= "chase" and Mo.st ~= "rush" and not Mo:busy() and self:once("aibell", 40) then
		local b, bd = nil, 1e9
		for _, q in self.w.map.bells do
			local e = dist2(q.x, q.z, Mo.x, Mo.z)
			if dist2(q.x, q.z, p.x, p.z) > 26 and e > 14 and e < bd then
				b, bd = q, e
			end
		end
		if b then
			self:ring(b.id)
			self:say("bellhint")
		end
	elseif d < 9 and self:once("nearw", 30) then
		self:say("near")
	end
end
function Sim:paper()
	local k = {}
	for n, i in self.known do
		k[n] = { i, self.layout[i] }
	end
	self:ev({ t = "paper", k = k })
end
function Sim:addPain(v)
	local a = self.pain
	self.pain = min(1, a + v)
	local function x(k)
		return a < k and self.pain >= k
	end
	if x(0.5) then
		self:say("pain50")
	end
	if x(0.8) then
		self:say("pain80")
	end
	if x(1) then
		self.lost, self.lostT = true, self.T
		self:ev({ t = "lost" })
		if not self.chase2 and not self.restored then
			self:say("lost", { now = true })
			self.M:call()
		end
	end
end
function Sim:ring(id)
	local b = self.w.map.bells[id + 1]
	self:ev({ t = "bell", x = b.x, z = b.z, id = id })
	self.M:hear(b.x, b.z, 200, "bell")
end
function Sim:crossRope(o, kind) -- 줄을 건드렸는가
	local k = kind .. tostring(o.i or "M")
	local a, x, z = self.dist[k], o.x, o.z
	self.dist[k] = { x, z }
	if not a or dist2(a[1], a[2], x, z) > 3 or abs(a[1] - x) + abs(a[2] - z) < 1e-5 then
		return
	end
	for _, r in self.w.map.ropes do
		if not cross(a[1], a[2], x, z, r.a[1], r.a[2], r.b[1], r.b[2]) then
			continue
		end
		if kind == "p" then
			if o.spd < self.D.rules.night2.ropeSlow then -- 천천히 걸으면 소리가 나지 않는다
				continue
			end
			if not self:once("rp" .. r.id .. "_" .. o.i, 1.5) then
				continue
			end
			self:ev({ t = "rope", id = r.id, by = o.i, x = x, z = z })
			self.M:hear(x, z, self.D.monster.n2.hearRope, "rope")
			if self:once("ropesay", 20) then
				self:say("rope", { now = true })
			end
		elseif self:once("rm" .. r.id, 3) then
			self:ev({ t = "rope", id = r.id, by = -1, x = self.M.x, z = self.M.z })
		end
	end
end
function Sim:climb(p)
	if p.climb or p.state ~= "free" then
		return
	end
	local N = self.D.rules.night2
	local help = some(self.P, function(q)
		return q ~= p and not q.taken and q.state == "free" and not q.hidden and dist2(q.x, q.z, p.x, p.z) < 4.5
	end)
	local hurt = p.arm > 0
	local d = if hurt then (if help then N.climbHelped else N.injuredClimb) else N.climb
	p.climb = { t = 0, d = d, from = p.side, x = clamp(p.x, -4.6, 4.6), k = 0 }
	p.spd = 0
	self:ev({ t = "climb", i = p.i, d = d, from = p.side, help = if hurt and help then 1 else 0 })
end
function Sim:climbStep(p, dt)
	local c, z = p.climb, self.w.map.climb.z
	c.t += dt
	c.k = clamp(c.t / c.d)
	local s = if c.from == "out" then 1 else -1
	p.x = c.x
	p.z = z + s * 0.8 * (1 - 2 * c.k)
	p.yaw = if s > 0 then 0 else pi
	if c.k >= 1 then
		p.side = if c.from == "out" then "in" else "out"
		p.climb = nil
		p.z = z - s * 0.85
		p.tele += 1
		self.dist["p" .. p.i] = nil
		self:ev({ t = "landed", i = p.i, side = p.side })
		if self.ph == "night2" and p.side == "out" and not self.restored and not self.lost and self.sub == "hunt" and p.human and self:once("leave", 60) then
			self:say("leave")
		end
	end
end
function Sim:grab(p)
	p.caught += 1
	p.gt, p.mash, p.light = 0, 0, false
	if p.caught == 1 then
		p.state = "grabbed"
		self.M:set("grab", { tg = p.i, path = {}, v = 0 })
		self:ev({ t = "grab", i = p.i })
		self:say("grab1", { now = true })
		if p.sticks > 0 then
			self:dropSticks(p)
		end
		local f = find(self.F, function(_, i)
			return not self.P[i].human and i ~= self.B
		end)
		if f then
			if dist2(f.p.x, f.p.z, p.x, p.z) > 6 then
				f:catchUp(p, true)
			end
			f:go(p.x + 1.2, p.z + 0.4, true)
		end
	else
		p.state, p.taken = "taken", true
		self.tk = p.i
		if p.sticks > 0 then
			self:dropSticks(p)
		end
		self.M:set("drag", { tg = p.i })
		self.M:goGoal(true)
		self:ev({ t = "taken", i = p.i })
		self:say("taken", { now = true, x = { T = p.name } })
		if not self.lost then
			self:say("takenB")
		end
	end
end
function Sim:free(p)
	p.state, p.arm, p.safe = "free", 1, 5
	self.M:set("retreat", { path = {}, tg = -1 })
	self:ev({ t = "armfree", i = p.i })
	if p.human then
		self:say("freed", { now = true, to = p.i })
	end
	for i, f in self.F do
		if not self.P[i].human and i ~= self.B then
			f:follow()
		end
	end
	if self:once("frh") then
		self:say("frhelp")
	end
end
function Sim:dropSticks(p)
	for k = 0, p.sticks - 1 do
		local s = find(self.loose, function(s)
			return s.got and s.by == p.i
		end)
		if not s then
			break
		end
		local x, z = self.w:move("in", p.x + cos(k * 2.1) * 0.7, p.z + sin(k * 2.1) * 0.7, 0, 0)
		s.got, s.by, s.x, s.z = false, nil, x, z
		s.lm = self.w:landmarkNear(x, z).id
	end
	p.sticks = 0
end
function Sim:helper(p)
	return find(self.P, function(q)
		return q ~= p and not q.human and q.i ~= self.B and not q.taken and dist2(q.x, q.z, p.x, p.z) < 14
	end)
end

-- ── 사람의 입력 ──
-- d: x,z 자리, w 방향, p 고개, s 빠르기, l 손전등, e 순간이동 번호. 숫자인지는 부르는 쪽(Host)이 먼저 확인한다.
function Sim:input(i, d)
	local p = self.P[i]
	if not p or not p.human then
		return
	end
	p.pitch = d.p
	if p.state == "eyes" then
		p.yaw = d.w
		return
	end
	if d.e ~= p.tele then
		return
	end
	if not p.climb and p.state == "free" and not self.cutId then
		-- 인터넷이 잠깐 끊겼다 이어지면 그 사이 움직인 만큼은 받아 준다. 그래도 너무 멀면 되돌려 놓는다
		if dist2(d.x, d.z, p.x, p.z) < 6 + 7 * (self.T - (p.lt or self.T)) then
			p.x, p.z, p.lt = d.x, d.z, self.T
		else
			p.tele += 1
			p.lt = self.T
			return
		end
		p.spd = d.s
	else
		p.lt = self.T
	end
	if not p.climb then
		p.yaw = d.w
	end
	if d.l and p.arm > 0 and p.sticks > 0 then
		self:dropSticks(p)
	end
	if p.state == "free" then
		p.light = d.l == true
	end
end
function Sim:act(i, a)
	local p, W = self.P[i], self.w
	if not p or not p.human then
		return
	end
	local free = p.state == "free" and not p.climb and not self.cutId
	local N, k = self.D.rules.night2, a.a
	local ghost = (p.state == "eyes" or p.taken) and not self.lost and self.ph == "night2"
	if k == "skip" then
		p.skip = true
	elseif k == "climb" then
		if free and abs(p.z - W.map.climb.z) < 2.6 and self:canClimb(p) then
			self:climb(p)
		end
	elseif k == "open" then
		if self.sub == "open" and free and dist2(p.x, p.z, 0, -32) < 3.4 then
			self.box.open = true
			self:ev({ t = "open", i = i })
		end
	elseif k == "touch" then
		if self.sub == "touch" and free and #self:humans() == 3 then
			self:touch(i)
		end
	elseif k == "pull" then
		if self:snagHold() and i ~= self.snagged and p.side == "out" and dist2(p.x, p.z, self.P[self.snagged].x, W.map.climb.z) < 3.4 then
			self.pull += self.D.rules.night1.pullTap * (if self.fails >= 2 then 2 else 1)
		end
	elseif k == "mash" then
		if p.state == "grabbed" then
			p.mash += 1
		elseif p.state == "snag" then
			self.pull += self.D.rules.night1.pullSelf
		end
	elseif k == "help" then
		p.helping = if a.on then a.i else -1
	elseif k == "look" then
		if self.ph ~= "house" or p.state ~= "free" then
			return
		end
		local t = find(self.D.house.things, function(t)
			return t.id == a.id
		end)
		if a.id == "tansu" and not self.found then
			self.found = true
		elseif t and t.decoy and self:once("decoy" .. i, 25) then
			self:say("decoy", { to = i })
		end
	elseif k == "show" then
		if self.sub == "show" then
			self.shown = true
		end
	elseif k == "dream" then
		if p.state == "bed" then
			local s = find(self.D.story.nightmare.say, function(s)
				return s.id == a.id
			end)
			if s and self:once("dream" .. a.id, 6) then
				self:say({ { who = i - 1, t = s.line, far = 1 } })
			end
		end
	elseif k == "pick" then
		local s = find(self.loose, function(s)
			return s.id == a.id and not s.got
		end)
		if not s or not free or dist2(p.x, p.z, s.x, s.z) > 2.4 then
			return
		end
		s.got = true
		local hurt = p.arm > 0
		local h = if hurt then self:helper(p) else nil
		local who = h or p
		if hurt and not h then
			p.light = false
		end
		s.by = who.i
		who.sticks += 1
		self:ev({ t = "pick", i = i, by = who.i, id = s.id, forceDark = if hurt and not h then 1 else 0 })
		self:say(if every(self.loose, function(q)
			return q.got
		end) then "pickall" else "pick")
	elseif k == "boxin" then
		if self.ph ~= "night2" or not free or dist2(p.x, p.z, 0, -32) > 3.4 then
			return
		end
		local n = 0
		for _, q in self.P do
			if q == p or (not q.human and q.sticks > 0) then
				n += q.sticks
				q.sticks = 0
			end
		end
		if n > 0 then
			for _, s in self.loose do
				local by = s.by and self.P[s.by]
				if s.got and (s.by == i or not (by and by.human)) then
					s.by = -1
				end
			end
			self.box.tray += n
			self:ev({ t = "deposit", n = n })
		end
	elseif k == "place" then
		self:tryPlace(p, a.s, a.d)
	elseif k == "ring" then
		if ghost and (self.bellCd[i] or 0) <= self.T and W.map.bells[a.id + 1] then
			self.bellCd[i] = self.T + N.bellCool
			self:ring(a.id)
			self:addPain(N.bellPain)
		end
	elseif k == "hold" then
		if ghost and self.holdCd <= self.T and self.M.on then
			self.holdCd = self.T + N.holdCool
			self.M:hold(N.holdTime)
			self:addPain(N.holdPain)
		end
	elseif k == "seen" then
		if self.ph == "night2" then
			p.seen = true -- 누구에게도 알리지 않는다
		end
	end
end
function Sim:canClimb(p): boolean
	if abs(p.x) > 5.2 then
		return false
	end
	local ph = self.ph
	if ph == "fence" or ph == "trail" then
		return p.side == "out"
	elseif ph == "chase1" then
		return p.side == "in"
	end
	return ph == "night2"
end
-- 상자의 자리 s(1~6)에 방향 d(0~7)로 막대를 놓아 본다
function Sim:tryPlace(p, s, d)
	local B = self.box
	if self.ph ~= "night2" or self.lost or self.restored or p.state ~= "free" or dist2(p.x, p.z, 0, -32) > 3.6 then
		return
	end
	if not self.layout[s] or B.slots[s] ~= 0 or B.tray < 1 then
		return
	end
	if self.layout[s] == d then
		B.slots[s] = 1 + d
		B.tray -= 1
		B.last = -1
		self:ev({ t = "set", s = s, d = d, i = p.i })
		if every(B.slots, function(v)
			return v > 0
		end) then
			self.restored, self.holds = true, 0
		end
		return
	end
	B.wrong += 1
	B.last = s
	self:ev({ t = "wrong", s = s, d = d, n = B.wrong, i = p.i })
	self:ev({ t = "bell", x = 0, z = -34, id = -1 })
	self.M:hear(0, -31, 200, "box")
	if B.wrong == 1 or B.wrong % 3 == 0 then
		self:say("wrong", { now = true })
	end
	local st = self.D.story
	if B.wrong == 2 then
		if self.P[self.B].human then
			self:ev({ t = "flash", to = self.B, l = table.clone(self.layout) })
		else
			self:say("hint2", { x = { N = st.slots[s], D = st.dirs[self.layout[s] + 1] } })
		end
	elseif B.wrong == 3 then
		self:ev({ t = "glow", s = s, d = self.layout[s] })
	elseif B.wrong >= 4 then
		B.always = true
	end
end
-- 사람이 나가면 AI가 잇는다
function Sim:leave(i)
	local p = self.P[i]
	if not p.human then
		return
	end
	p.human, p.id, p.skip, p.light = false, nil, true, false
	self:ev({ t = "left", i = i, name = p.name })
	if p.state == "grabbed" then
		self:free(p)
	end
	if p.state == "taken" then
		p.hidden = true
	end
	if self.B >= 1 then
		self:setB(self.B, true)
	end
	if self.ph == "chase1" and self.snagged ~= i then
		local out = p.side == "out"
		self.F[i]:go(if out then 0 else 1.2, if out then 34 else 21, true)
	else
		self.F[i]:follow()
	end
	if self.ph == "box" and self.sub == "touch" and self.B < 1 then
		self:touch(i)
	end
	if self.ph == "night2" and i ~= self.B and not some(self.P, function(q)
		return q.human and q.i ~= self.B and not q.taken
	end) then
		p.state = "free"
	end
end

-- 모두에게 보내는 지금 모습. 본 사람(seen)은 넣지 않는다. 막대 모양(layout)은 네 번 틀린 뒤에만 넣는다.
function Sim:snapshot()
	local P, st, lm, bc, slots = {}, {}, {}, {}, table.clone(self.box.slots)
	for i, p in self.P do
		P[i] = {
			r2(p.x), r2(p.z), r2(p.yaw), r2(p.pitch), r2(p.spd), if p.light then 1 else 0, p.side, p.state,
			if p.climb then r2(p.climb.k) else -1, p.arm, p.sticks, p.tele, if p.human then 1 else 0,
			if p.hidden or p.taken then 1 else 0, if p.taken then 1 else 0, r2(p.mash),
		} :: { any }
		bc[i] = r2(max(0, (self.bellCd[p.i] or 0) - self.T))
	end
	for k, s in self.loose do
		st[k] = { s.id, r2(s.x), r2(s.z), if s.got then 1 else 0 }
	end
	for k, l in self.w.map.landmarks do
		lm[k] = (self.empty[l.id] or 0) * 2 + (if self.ck[l.id] then 1 else 0)
	end
	local b = self.box
	return {
		T = r2(self.T), ph = self.ph, sub = self.sub, g = self.goal, B = self.B, si = if self.silent then 1 else 0,
		sn = self.snagged or -1, pl = r2(self.pull), p = P, m = self.M:snap(),
		b = {
			o = if b.open then 1 else 0, s = slots, t = b.tray, w = b.wrong, l = b.last, a = if b.always then 1 else 0,
			h = if b.always then table.clone(self.layout) else nil, x = if b.spill then 1 else 0,
		},
		st = st, pn = r2(self.pain), lo = if self.lost then 1 else 0, c2 = if self.chase2 then 1 else 0,
		ga = if self.g then self.g.st else "", ex = if self.exit then 1 else 0, lm = lm,
		hc = r2(max(0, self.holdCd - self.T)), bc = bc,
	}
end
-- snapshot의 사람 한 줄을 읽기 쉬운 표로 바꾼다(Shared/kankandara/Snap과 같은 순서)
function Sim.P(a)
	return {
		x = a[1], z = a[2], yaw = a[3], pitch = a[4], spd = a[5], light = a[6] == 1, side = a[7], state = a[8], ck = a[9],
		arm = a[10], sticks = a[11], tele = a[12], human = a[13] == 1, hidden = a[14] == 1, taken = a[15] == 1, mash = a[16],
	}
end
return Sim
