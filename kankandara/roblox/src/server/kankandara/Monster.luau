--!nonstrict
-- 칸칸다라의 머리. 첫째 밤은 나무와 줄을 타고(mode 1), 둘째 밤은 미끄러져 다닌다(mode 2).
-- 웹판 src/sim/monster.js를 옮겼다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local clamp, dist2, turnTo, yawTo, wrapPi, fwd, lerp, polyDist, hypot =
	M.clamp, M.dist2, M.turnTo, M.yawTo, M.wrapPi, M.fwd, M.lerp, M.polyDist, M.hypot
local abs, sign, min, max, ceil, sin, pi = math.abs, math.sign, math.min, math.max, math.ceil, math.sin, math.pi
local r2 = M.round2

local BUSY = { grab = true, drag = true, retreat = true, held = true, scream = true, call = true, lunge = true, cling = true }
local ALERT = { patrol = true, suspicious = true, search = true, rush = true }

local Monster = {}
Monster.__index = Monster

function Monster.new(sim)
	local self = setmetatable({}, Monster)
	self.sim, self.w = sim, sim.w
	self.on, self.mode, self.x, self.y, self.z, self.yaw, self.v = false, 0, 0, 0, -60, 0, 0
	self.st, self.tg, self.t = "hide", -1, 0
	self.a0, self.a1, self.k = { 0, 0, -60, 0 }, { 0, 0, -60, 0 }, 1
	self.path, self.holdT, self.memo, self.wait = {}, 0, nil, 0
	return self
end
function Monster:set(st, extra)
	if self.st ~= st then
		self.st, self.t = st, 0
	end
	if extra then
		for k, v in extra do
			self[k] = v
		end
	end
end

-- ── 첫째 밤 ──
function Monster:peek(tree)
	self.on, self.mode = true, 1
	self.x, self.z = tree.x, tree.z
	self.y = self.w:ground(tree.x, tree.z) + 1.5
	self.a0 = { self.x, self.y, self.z, tree.r }
	self.a1, self.k = self.a0, 1
	self:set("peek")
end
function Monster:startChase(route)
	self.route = route
	local _, s = polyDist(route, self.x, self.z)
	self.s = max(0, s)
	self:set("chase1")
	self.side = 1
	self:leap()
end
local function along(route, x, z): number
	local _, s = polyDist(route, x, z)
	return s
end
function Monster:leap()
	local S, w = self.sim, self.w
	local c, fz, hold = S.D.monster.n1, w.map.climb.z, S:snagHold()
	self.a0 = { self.x, self.y, self.z, self.a1[4] or 0 }
	self.toF = false
	local best, bs = nil, -1e9
	local tg = S:lastRunner()
	local ts = if tg then along(self.route, tg.x, tg.z) else self.s + 9
	local near = tg and ts - self.s < 6
	if not near then
		for _, t in w.map.trees do
			local d = dist2(t.x, t.z, self.x, self.z)
			if d < c.leapMin or d > c.leapMax or t.z > fz - 2 then
				continue
			end
			local qd, qs, qx = polyDist(self.route, t.x, t.z)
			if qd > 7 or qs < self.s + 1.4 or qs > ts - 1 then
				continue
			end
			local sd = sign(t.x - qx)
			if sd == 0 then
				sd = 1
			end
			local sc = qs - self.s - qd * 0.35 + (if sd == self.side then -1.5 else 1)
			if sc > bs then
				bs, best = sc, t
			end
		end
	end
	if not tg and self.z > fz - 6.5 then
		-- 모두 넘어갔으면 울타리로 뛰어들어 매달린다. 울타리는 넘지 못한다
		local x = self:clingX()
		self.a1 = { x, w:ground(x, fz - 0.47) + 1.5, fz - 0.47, 0 }
		self.toF = true
	elseif best then
		self.side = -self.side
		local h = lerp(c.height[1], c.height[2], S.R.next())
		self.a1 = { best.x, w:ground(best.x, best.z) + h, best.z, best.r }
	else
		local step = if near and not hold then 1.6 else 2.6
		local px, pz = self:rAt(self.s + step)
		if near and tg then
			px, pz = tg.x, tg.z
		end
		local d = dist2(px, pz, self.x, self.z)
		if d == 0 then
			d = 1
		end
		local m = min(1, step / d)
		local x, z = self.x + (px - self.x) * m, min(fz - 1.2, self.z + (pz - self.z) * m)
		self.a1 = { x, w:ground(x, z) + 0.85, z, 0 }
	end
	-- 친구가 걸려 있는 동안은 멈칫멈칫 다가온다: 시간이 다 될 때 닿는다
	if hold and tg then
		local n = ceil(max(0, dist2(self.x, self.z, tg.x, fz - 1.2)) / 2.6)
		self.wait = if n < 1 then 0.4 else clamp((S.snagEnd - 0.4 - S.T) / n - 0.64, 0, 2.6)
	end
	self.k = 0
	local dx, dy, dz = self.a1[1] - self.a0[1], self.a1[2] - self.a0[2], self.a1[3] - self.a0[3]
	self.kd = max(0.3, math.sqrt(dx * dx + dy * dy + dz * dz))
end
function Monster:clingX() -- 기둥을 피해 줄 사이에 매달린다
	local fz, b, d = self.w.map.climb.z, 0, 1e9
	for _, p in self.sim.P do
		if not p.human or p.taken or p.side ~= "out" then
			continue
		end
		local e = dist2(p.x, p.z, 0, fz)
		if e < d then
			d, b = e, p.x
		end
	end
	return (if b < 0 then -1 else 1) * clamp(abs(b), 1.15, 2.7)
end
-- 울타리 안쪽에 매달려 흔든다
function Monster:cling()
	self:set("cling", { path = {}, v = 0, holdT = 0 })
	self.z = self.w.map.climb.z - 0.47
	self.y = self.w:ground(self.x, self.z) + (if self.mode == 1 then 1 else 0)
	self.a0 = { self.x, self.y, self.z, 0 }
	self.a1 = self.a0
	self.sim:ev({ t = "slam", x = self.x })
end
function Monster:clingStep(dt)
	self.v = 0
	self.yaw = turnTo(self.yaw, pi, 8 * dt)
	self.x += clamp(self:clingX() - self.x, -0.35 * dt, 0.35 * dt)
end
function Monster:rAt(s): (number, number)
	local p = self.route
	for i = 1, #p - 1 do
		local a, b = p[i], p[i + 1]
		local L = dist2(a[1], a[2], b[1], b[2])
		if s <= L or i + 1 == #p then
			local t = clamp(s / L)
			return lerp(a[1], b[1], t), lerp(a[2], b[2], t)
		end
		s -= L
	end
	return p[1][1], p[1][2]
end
function Monster:step1(dt)
	local S = self.sim
	local c = S.D.monster.n1
	self.t += dt
	if self.st == "cling" then
		self:clingStep(dt)
		return
	end
	if self.st ~= "chase1" then
		return
	end
	if S.redo then
		self.v = 0
		return
	end
	local tg = S:lastRunner()
	local sp = c.speed
	self.s = max(self.s, along(self.route, self.x, self.z) - 0.5)
	local gap = if tg then along(self.route, tg.x, tg.z) - self.s else 0
	if not tg then
		sp = 7
	elseif gap > c.rubberFar then
		sp *= 1.45
	elseif not S:snagHold() and gap < c.rubberNear then
		sp *= if tg.human then 0.9 else 0.6
	end
	if self.wait > 0 then
		self.wait -= dt
		self.v = 0
		if tg or self.wait > 90 then
			return
		end
		self.wait = 0
	end
	self.k = min(1, self.k + sp * dt / self.kd)
	local k = self.k
	local e, arc = k * k * (3 - 2 * k), sin(pi * k) * min(0.7, self.kd * 0.12)
	local ox, oz, a0, a1 = self.x, self.z, self.a0, self.a1
	self.x, self.z = lerp(a0[1], a1[1], e), lerp(a0[3], a1[3], e)
	self.y = lerp(a0[2], a1[2], e) + arc
	local dx, dz = a1[1] - a0[1], a1[3] - a0[3]
	if hypot(dx, dz) > 0.1 then
		self.yaw = turnTo(self.yaw, yawTo(dx, dz), 5 * dt)
	end
	self.v = hypot(self.x - ox, self.z - oz) / dt
	if k >= 1 then
		if self.toF then
			self:cling()
			return
		end
		self:leap()
	end
	if
		tg
		and tg.human
		and tg.side == "in"
		and not tg.climb
		and tg.state == "free"
		and not S:snagHold()
		and dist2(self.x, self.z, tg.x, tg.z) < c.grab
	then
		S:softCatch(tg)
	end
end

-- ── 둘째 밤 ──
function Monster:start2(x, z)
	self.on, self.mode, self.x, self.z = true, 2, x, z
	self.y = self.w:ground(x, z)
	self.path = {}
	self:set("patrol")
	self.goal = nil
end
function Monster:go(x, z, raw)
	self.path = self.w:path("m", self.x, self.z, x, z, raw)
	if not raw then
		table.remove(self.path, 1)
	end
	self.goal, self.repath = { x, z }, 0.6
end
-- 소리를 듣는다. 그 자리로 바로 달려온다.
function Monster:hear(x, z, range, why): boolean
	if not self.on or self.mode ~= 2 or self:busy() or self.sim.chase2 then
		return false
	end
	local d = dist2(x, z, self.x, self.z)
	if d > range then
		return false
	end
	if self.st == "chase" and why ~= "bell" then
		return false
	end
	if self.st == "chase" and d > 9 and self.tg >= 0 then
		local q = self.sim.P[self.tg]
		if dist2(q.x, q.z, self.x, self.z) < 8 then
			return false
		end
	end
	self:set("rush", { why = why })
	self:go(x, z)
	self.sim:ev({ t = "m", a = "hear", d = d })
	return true
end
function Monster:busy(): boolean
	return BUSY[self.st] == true or self.holdT > 0
end
function Monster:prey()
	local o = {}
	for _, p in self.sim.P do
		if p.human and p.role ~= "B" and not p.taken and p.state == "free" and p.side == "in" then
			table.insert(o, p)
		end
	end
	return o
end
function Monster:see(p): number -- 0 못 봄, 1 어렴풋이(불빛), 2 또렷이
	local c = self.sim.D.monster.n2
	local d = dist2(p.x, p.z, self.x, self.z)
	local bl = self.w:block(self.x, self.z, p.x, p.z)
	local a = abs(wrapPi(yawTo(p.x - self.x, p.z - self.z) - self.yaw))
	if p.light then
		if d < c.lightClose and bl < 0.9 then
			return 2
		end
		if d < c.lightRange and bl < 0.99 then
			return 1
		end
		if d < c.lightRange * 0.45 then
			return 1
		end
	end
	if d < c.seeDark and a < c.seeCone and bl < 0.9 then
		return 2
	end
	return if d < 1.9 then 2 else 0
end
function Monster:hold(t)
	if self.st == "lunge" or self.st == "cling" then
		return
	end
	self.holdT = max(self.holdT, t)
	self.v = 0
	self.sim:ev({ t = "m", a = "held", d = t })
end
function Monster:goGoal(away)
	local n = self:patrolGoal(away)
	self:go(n[1], n[2])
end
function Monster:step2(dt)
	local S = self.sim
	local c = S.D.monster.n2
	if self.holdT > 0 then
		self.holdT -= dt
		self.v = 0
		return
	end
	self.t += dt
	local boost = 1 + min(4, S.box.wrong) * c.wrongBoost
	local got = 0
	for _, s in S.loose do
		if s.got then
			got += 1
		end
	end
	local walk = lerp(c.patrol, c.patrolMax, if (S.total or 0) > 0 then got / S.total else 0)
	local sp = 0
	local prey = self:prey()
	local bestP, bestV, bd = nil, 0, 1e9
	if not self:busy() and S.night2T > 6 then
		for _, p in prey do
			local v, d = self:see(p), dist2(p.x, p.z, self.x, self.z)
			if v > bestV or (v == bestV and d < bd) then
				bestP, bestV, bd = p, v, d
			end
		end
	end
	local st = self.st
	if st == "patrol" then
		sp = walk * boost
		if #self.path == 0 then
			self:goGoal()
		end
	elseif st == "suspicious" then
		sp = max(c.suspicious, walk) * boost
		if #self.path == 0 then
			self:set("search")
		end
	elseif st == "rush" then
		sp = c.rush * min(1.12, boost)
		if #self.path == 0 then
			self:set("search")
		end
	elseif st == "search" then
		self.yaw = wrapPi(self.yaw + sin(self.t * 1.3) * 1.1 * dt)
		if self.t > c.search then
			self:set("patrol")
			self:goGoal(true)
		end
	elseif st == "chase" then
		local p = S.P[self.tg]
		sp = c.chase * boost
		if not p or p.taken or p.state ~= "free" or p.side ~= "in" then
			self:set("search")
		else
			if self:see(p) == 2 then
				self.lost, self.memo = 0, { p.x, p.z }
			else
				self.lost = (self.lost or 0) + dt
				if p.light or p.spd > 3 then
					self.memo = { p.x, p.z }
				end
			end
			self.repath -= dt
			if self.repath <= 0 and self.memo then
				self:go(self.memo[1], self.memo[2])
				self.repath = 0.4
			end
			if self.lost > c.lose then
				self:set("search")
			end
		end
	elseif st == "grab" then
		local p = S.P[self.tg]
		self.v = 0
		if p then
			self.yaw = turnTo(self.yaw, yawTo(p.x - self.x, p.z - self.z), 6 * dt)
		end
		return
	elseif st == "drag" then
		sp = 2.6
		if #self.path == 0 or self.t > 5 then
			self:set("retreat")
		end
	elseif st == "retreat" then
		sp = 2.6
		if #self.path == 0 then
			self:goGoal(true)
		end
		if self.t > (if S.chase2 then 3.5 else c.retreat) then
			self:set(if S.chase2 then "final" else "patrol")
		end
	elseif st == "scream" then
		self.v = 0
		if self.t > 3.2 then
			self:set("final")
		end
		return
	elseif st == "call" then
		sp = 6
	elseif st == "lunge" then
		self.v = 0
		local k, fz = clamp(self.t / 0.5), self.w.map.climb.z
		self.x = lerp(self.fx0, self.fx1, k)
		self.z = lerp(self.fz0, fz - 0.47, k * k)
		self.y = self.w:ground(self.x, self.z)
		self.yaw = turnTo(self.yaw, pi, 9 * dt)
		if k >= 1 then
			self:cling()
		end
		return
	elseif st == "cling" then
		self:clingStep(dt)
		return
	elseif st == "final" then
		local p, fz = self:finalTarget(), self.w.map.climb.z
		self.repath = (self.repath or 0) - dt
		if not p then -- 모두 넘어갔다: 울타리까지만 쫓아온다
			if self.z > fz - 4.4 and abs(self.x) < 5 then
				self:set("lunge", { fx0 = self.x, fz0 = self.z, fx1 = self:clingX(), path = {} })
				return
			end
			sp = 9.3
			if self.repath <= 0 then
				self:go(0, fz - 2)
				self.repath = 1
			end
		else
			local d = dist2(p.x, p.z, self.x, self.z)
			sp = c.final * (if d > 24 then 1.35 elseif d > 14 then 1.12 elseif d < 5 then 0.93 else 1)
			if p.climb and d > 6 then
				sp = 7
			end
			if self.repath <= 0 then
				self:go(p.x, p.z)
				self.repath = 0.35
			end
			if d < c.grab and p.state == "free" and not p.climb then
				S:grab(p)
				return
			end
		end
	end
	-- 새로 알아챈 것
	if ALERT[self.st] and bestP then
		if bestV == 2 then
			self.notice = (self.notice or 0) + dt * (if bd < 3 then 3 else 1)
			if self.notice > c.minNotice then
				self.notice = 0
				self:set("chase", { tg = bestP.i, lost = 0, memo = { bestP.x, bestP.z }, repath = 0 })
				S:ev({ t = "m", a = "chase", p = bestP.i })
			end
		elseif bestV == 1 and self.st ~= "rush" then
			self.notice = max(0, (self.notice or 0) - dt)
			self.lit = (self.lit or 0) + dt
			if self.lit > 1.6 then
				local due = self.st ~= "suspicious"
				if not due then
					self.repath -= dt
					due = self.repath <= 0
				end
				if due then
					self:set("suspicious")
					self:go(bestP.x, bestP.z)
					self.repath = 1.4
				end
			end
		end
	else
		self.lit = max(0, (self.lit or 0) - dt)
		self.notice = max(0, (self.notice or 0) - dt * 0.5)
	end
	if (self.st == "chase" or self.st == "rush") and not S.chase2 then
		for _, p in prey do
			if dist2(p.x, p.z, self.x, self.z) < c.grab and not p.climb and p.safe <= 0 then
				S:grab(p)
				return
			end
		end
	end
	self:advance(sp, dt)
end
-- 시간이 다 됐을 때: 달아날 길을 막지 않는 자리로 물러났다가 거기서 비명을 지른다
function Monster:call()
	if not self.on or self.st == "grab" or self.st == "drag" then
		return
	end
	local P, fz, b, bs = self:prey(), self.w.map.climb.z, nil, -1e9
	for _, n in self.w.map.nodes do
		local sc = -dist2(n[1], n[2], self.x, self.z) * 0.3
		for _, p in P do
			local d = dist2(n[1], n[2], p.x, p.z)
			local q = polyDist({ { p.x, p.z }, { 0, -12 }, { 0, fz } }, n[1], n[2])
			sc -= max(0, 20 - d) * 1.6 + max(0, d - 34) * 0.6 + max(0, 15 - q) * 1.4
		end
		if sc > bs then
			bs, b = sc, n
		end
	end
	self:set("call", { tg = -1, holdT = 0 })
	if b then
		self:go(b[1], b[2])
	end
end
function Monster:finalTarget()
	local b, d = nil, 1e9
	for _, p in self.sim.P do
		if not p.human or p.role == "B" or p.taken or p.side ~= "in" then
			continue
		end
		local e = dist2(p.x, p.z, self.x, self.z)
		if e < d then
			d, b = e, p
		end
	end
	return b
end
function Monster:advance(sp, dt)
	local c, W = self.sim.D.monster.n2, self.w
	while #self.path > 0 and dist2(self.path[1][1], self.path[1][2], self.x, self.z) < 0.55 do
		table.remove(self.path, 1)
	end
	if #self.path == 0 then
		self.v = max(0, self.v - 6 * dt)
		return
	end
	local tx, tz = self.path[1][1], self.path[1][2]
	local want = yawTo(tx - self.x, tz - self.z)
	local off = abs(wrapPi(want - self.yaw))
	self.yaw = turnTo(self.yaw, want, c.turn * (1 + sp * 0.35) * dt)
	local tv = sp * clamp(1.25 - off * 0.8, 0.12, 1)
	self.v += clamp(tv - self.v, -8 * dt, 3.4 * dt)
	local fx, fz = fwd(self.yaw)
	local nx, nz = self.x + fx * self.v * dt, self.z + fz * self.v * dt
	if W:blocked("m", nx, nz) then
		local d = dist2(tx, tz, self.x, self.z)
		if d == 0 then
			d = 1
		end
		nx, nz = self.x + (tx - self.x) / d * self.v * dt, self.z + (tz - self.z) / d * self.v * dt
		self.yaw = turnTo(self.yaw, want, 5 * dt)
		if W:blocked("m", nx, nz) then
			local q = W:cellPos(W:freeCell("m", nx, nz))
			local e = dist2(q[1], q[2], self.x, self.z)
			if e == 0 then
				e = 1
			end
			local m = min(1, max(0.6, self.v) * dt / e)
			nx, nz = self.x + (q[1] - self.x) * m, self.z + (q[2] - self.z) * m
		end
	end
	-- 제자리걸음이면 칸 하나하나를 따라가는 길로 바꾼다
	self.stT = (self.stT or 0) + dt
	if not self.stP then
		self.stP = { self.x, self.z }
	end
	if self.stT > 0.8 then
		if sp > 0.5 and dist2(nx, nz, self.stP[1], self.stP[2]) < 0.25 and #self.path > 0 then
			local e = self.goal or self.path[#self.path]
			self:go(e[1], e[2], true)
			if #self.path > 0 then
				local q = self.path[1]
				nx += (q[1] - nx) * 0.25
				nz += (q[2] - nz) * 0.25
			end
		end
		self.stT, self.stP = 0, { nx, nz }
	end
	self.x, self.z = nx, nz
	self.y = W:ground(nx, nz)
	-- 방울 줄을 지나면 괴물도 방울을 울린다(위치를 짐작할 단서)
	self.sim:crossRope(self, "m")
end
-- 어슬렁거릴 곳. 사람과 너무 멀지도, 바로 앞도 아니게 고른다.
function Monster:patrolGoal(away)
	local S, P, nodes = self.sim, self:prey(), self.w.map.nodes
	local best, bs = nodes[1], -1e9
	local want = if S.night2T < S.D.rules.night2.peacefulStart or away then 48 else 21
	for _, n in nodes do
		local d = dist2(n[1], n[2], self.x, self.z)
		if d < 9 then
			continue
		end
		local near = 60
		for _, p in P do
			near = min(near, dist2(n[1], n[2], p.x, p.z))
		end
		local sc = -abs(near - want) - d * 0.08 + S.R.next() * 14
		if sc > bs then
			bs, best = sc, n
		end
	end
	return best
end
-- 화면으로 보내는 모습
function Monster:snap()
	if not self.on then
		return nil
	end
	local o = { m = self.mode, x = r2(self.x), y = r2(self.y), z = r2(self.z), w = r2(self.yaw), v = r2(self.v), st = self.st, tg = self.tg, h = if self.holdT > 0 then 1 else 0 } :: any
	if self.mode == 1 then
		local a, b = self.a0, self.a1
		o.a0 = { r2(a[1]), r2(a[2]), r2(a[3]), r2(a[4]) }
		o.a1 = { r2(b[1]), r2(b[2]), r2(b[3]), r2(b[4]) }
		o.k = r2(self.k)
	end
	return o
end
return Monster
