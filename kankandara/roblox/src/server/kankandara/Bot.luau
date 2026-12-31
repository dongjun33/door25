--!nonstrict
-- 자동 플레이어. 사람이 받는 정보(snapshot)만 보고 움직인다. 시험용이다. 실제 놀이에는 쓰지 않는다.
-- 웹판 src/sim/bot.js를 옮겼다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Sim = require("./Sim")
local dist2, yawTo, clamp, polyDist = M.dist2, M.yawTo, M.clamp, M.polyDist
local abs, sign = math.abs, math.sign

local Bot = {}
Bot.__index = Bot
-- plan: 'A' 정석, 'B' 아래를 본다, 'C' 두고 나간다, 'D' 두 번 잡힌다, 'pain' 시간 끌기, 'wrong' 계속 틀리기,
--       'nopull' 친구를 당기지 않는다, 'slow' 첫째 밤에 멈춰 서 있다, 'noisy' 줄을 다 건드린다
function Bot.new(w, D, i, plan, layout)
	return setmetatable({ w = w, D = D, i = i, plan = plan or "A", layout = layout, path = {}, re = 0, cool = 0, dirTry = { 0, 0, 0, 0, 0, 0 } }, Bot) :: any
end
function Bot:think(s, me, dt)
	local o = { mx = 0, mz = 0, run = false, slow = false, yaw = me.yaw, pitch = 0, light = false, acts = {} }
	local W, D = self.w, self.D
	local function act(a)
		if self.cool <= 0 then
			table.insert(o.acts, a)
			self.cool = 0.35
		end
	end
	self.cool -= dt
	self.re -= dt
	local p = Sim.P(s.p[self.i])
	if p.state == "grabbed" or p.state == "snag" then
		self.m = (self.m or 0) - dt
		if self.m <= 0 then
			table.insert(o.acts, { a = "mash" })
			self.m = 0.16
		end
		return o
	end
	if p.state == "bed" then
		act({ a = "dream", id = "white" })
		return o
	end
	if p.state == "eyes" or p.taken then
		local m = s.m
		if m and s.c2 == 1 and s.hc <= 0 then
			act({ a = "hold" })
		elseif m and s.bc[self.i] <= 0 then
			for i, a in s.p do
				local q = Sim.P(a)
				if i ~= s.B and not q.hidden then
					if dist2(q.x, q.z, m.x, m.z) < 14 then
						for _, b in W.map.bells do
							if dist2(b.x, b.z, q.x, q.z) > 28 then
								act({ a = "ring", id = b.id })
								break
							end
						end
					end
					break
				end
			end
		end
		return o
	end
	if p.ck >= 0 then
		return o
	end
	local function go(x, z, opt)
		opt = opt or {}
		local d = dist2(me.x, me.z, x, z)
		if d < (opt.stop or 0.4) then
			return true
		end
		local gx, gz = x, z
		if me.side == "in" and d > 2.5 then
			local key = `{x},{z}`
			if self.re <= 0 or #self.path == 0 or self.gk ~= key then
				self.path = W:path("p", me.x, me.z, x, z)
				table.remove(self.path, 1)
				self.re, self.gk = 1.2, key
			end
			while #self.path > 1 and dist2(self.path[1][1], self.path[1][2], me.x, me.z) < 0.6 do
				table.remove(self.path, 1)
			end
			if #self.path > 0 then
				gx, gz = self.path[1][1], self.path[1][2]
			end
		elseif me.side == "out" and d > 4 then
			local a, b = W:trailS(me.x, me.z), W:trailS(x, z)
			gx, gz = W:trailAt(a + sign(b - a) * 3)
		elseif me.side == "house" then
			local q = self:houseVia(me, x, z)
			gx, gz = q[1], q[2]
		end
		local L = dist2(me.x, me.z, gx, gz)
		if L == 0 then
			L = 1
		end
		o.mx, o.mz = (gx - me.x) / L, (gz - me.z) / L
		o.yaw = yawTo(o.mx, o.mz)
		o.run, o.slow = opt.run == true, opt.slow == true
		return false
	end
	local c, ph = W.map.climb, s.ph
	if ph == "trail" or ph == "fence" then
		if me.side == "in" then
			go(0, 10)
		elseif go(clamp(me.x, -3, 3), c.z + 0.9, { stop = 0.8 }) then
			act({ a = "climb" })
		end
	elseif ph == "approach" then
		if go(0, -31.5, { stop = 0.8 }) then
			act({ a = "open" })
		end
	elseif ph == "box" then
		o.yaw = 0
		if s.sub == "touch" and self.i == 2 then
			act({ a = "touch" })
		end
	elseif ph == "peek" then
		o.yaw = 0
	elseif ph == "chase1" then
		if s.sn >= 1 and s.sn ~= self.i and me.side == "out" then
			local q = Sim.P(s.p[s.sn])
			if go(q.x, c.z + 1, { stop = 1.3, run = true }) then
				o.yaw = 0
				self.m = (self.m or 0) - dt
				if self.m <= 0 and self.plan ~= "nopull" then
					table.insert(o.acts, { a = "pull" })
					self.m = 0.2
				end
			end
		elseif self.plan == "slow" and me.side == "in" then
			return o
		elseif me.side == "in" then
			if go(self.i - 2, c.z - 0.9, { stop = 0.8, run = true }) then
				act({ a = "climb" })
			end
		else
			go(0, 152, { run = true })
		end
	elseif ph == "house" then
		if s.sub == "explore" then
			local seq = if self.plan == "A" then { "kettle", "noren", "tansu" } else { "tansu" }
			local id = seq[(self.hi or 0) % #seq + 1]
			for _, q in D.house.things do
				if q.id == id then
					local nx, nz = self:houseNear(q.p)
					if go(nx, nz, { stop = 0.35 }) or dist2(me.x, me.z, q.p[1], q.p[3]) < 1.25 then
						act({ a = "look", id = id })
						if #o.acts > 0 then
							self.hi = (self.hi or 0) + 1
						end
					end
				end
			end
		elseif s.sub == "show" then
			if go(1.4, 0.1, { stop = 0.5 }) then
				act({ a = "show" })
			end
		end
	elseif ph == "night2" then
		self:night2(s, me, p, o, go, act, dt)
	end
	return o
end
function Bot:houseNear(p)
	local x, z = p[1], p[3]
	local r = self.D.house.rooms[1]
	for _, q in self.D.house.rooms do
		if x >= q[1] - 0.1 and x <= q[3] + 0.1 and z >= q[2] - 0.1 and z <= q[4] + 0.1 then
			r = q
			break
		end
	end
	return clamp(x, r[1] + 0.75, r[3] - 0.75), clamp(z, r[2] + 1.05, r[4] - 1.05)
end
function Bot:houseVia(me, x, z)
	local k = `{x},{z}`
	if self.hk ~= k or self.re <= 0 then
		self.hk, self.re = k, 2
		self.path = self.w:housePath(me.x, me.z, x, z)
	end
	while #self.path > 1 and dist2(self.path[1][1], self.path[1][2], me.x, me.z) < 0.3 do
		table.remove(self.path, 1)
	end
	return self.path[1] or { x, z }
end
function Bot:night2(s, me, p, o, go, act, dt)
	local W, m, plan = self.w, s.m, self.plan
	local c = W.map.climb
	if me.side == "out" and s.c2 == 0 and s.lo == 0 and not self.leaving then
		if go(clamp(me.x, -3, 3), c.z + 0.9, { stop = 0.8 }) then
			act({ a = "climb" })
		end
		return
	end
	if plan == "C" and m then
		self.t0 = self.t0 or s.T
		if s.T - self.t0 > 8 then
			self.leaving = true
		end
	end
	if s.lo == 1 or self.leaving or s.c2 == 1 then
		if me.side == "in" then
			if go(clamp(me.x, -3, 3), c.z - 0.9, { stop = 0.9, run = p.arm == 0 }) then
				act({ a = "climb" })
			end
		else
			go(0, 152, { run = true })
		end
		return
	end
	if plan == "D" and m then
		o.light = true
		go(m.x, m.z, { stop = 0.8 })
		return
	end
	if plan == "B" and m and not self.saw then
		table.insert(o.acts, { a = "seen" })
		self.saw = true
	end
	-- 피하기
	local d = if m then dist2(m.x, m.z, me.x, me.z) else 99
	if m and ((m.st == "chase" and d < 13) or (m.st == "rush" and d < 7)) then
		local best, bs = nil, -1e9
		for _, n in W.map.nodes do
			local e = dist2(n[1], n[2], m.x, m.z) * 1.2 - dist2(n[1], n[2], me.x, me.z) * 0.5
			if e > bs then
				bs, best = e, n
			end
		end
		go(best[1], best[2], { run = true })
		return
	end
	local left = {}
	for k, q in s.st do
		if q[4] == 0 then
			table.insert(left, { q = q, d = dist2(q[2], q[3], me.x, me.z), k = k })
		end
	end
	table.sort(left, function(a, b)
		return if a.d == b.d then a.k < b.k else a.d < b.d
	end)
	self:ropeStep(me, o)
	if #left > 0 and plan ~= "pain" then
		local q = nil
		for _, l in left do
			if l.q[1] == self.sk then
				q = l.q
				break
			end
		end
		if not q then
			local hum = 0
			for i, a in s.p do
				if a[13] == 1 and i ~= s.B then
					hum += 1
				end
			end
			local spread = if hum > 1 and #left > 1 then 1 else 0
			q = left[((self.i - 1) % #left) * spread % #left + 1].q
		end
		self.sk = q[1]
		o.light = p.arm == 0 and not (m and d < 26)
		if go(q[2], q[3], { stop = 1.3 }) then
			act({ a = "pick", id = q[1] })
		end
		self:ropeStep(me, o)
		return
	end
	if plan == "pain" then
		return
	end
	if go(if self.i == 2 then -0.5 else 0.6, -31.6, { stop = 0.7 }) then
		o.yaw = 0
		if not self.dep or p.sticks > 0 then
			act({ a = "boxin" })
			self.dep = true
			return
		end
		self.pl = (self.pl or 0) - dt
		if self.pl > 0 or (m and m.st == "rush" and d < 12) then
			return
		end
		self.pl = 1.6
		local empty, k = 0, nil
		for _, v in s.b.s do
			if v == 0 then
				empty += 1
			end
		end
		for i, v in s.b.s do
			if v == 0 and (self.i ~= 3 or i % 2 == 0 or empty < 3) then
				k = i
				break
			end
		end
		if not k or s.b.t < 1 then
			return
		end
		local dir = self.layout[k]
		if plan == "wrong" and self.dirTry[k] < 8 then
			dir = self.dirTry[k]
			self.dirTry[k] += 1
		end
		act({ a = "place", s = k, d = dir })
	else
		self:ropeStep(me, o)
	end
end
function Bot:ropeStep(me, o)
	if self.plan == "noisy" then
		return
	end
	for _, r in self.w.map.ropes do
		if dist2((r.a[1] + r.b[1]) / 2, (r.a[2] + r.b[2]) / 2, me.x, me.z) > 4.5 then
			continue
		end
		if polyDist({ r.a, r.b }, me.x, me.z) < 1.3 then
			o.slow, o.run = true, false
		end
	end
end
return Bot
