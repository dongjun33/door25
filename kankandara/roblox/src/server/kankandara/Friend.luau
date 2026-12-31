--!nonstrict
-- AI 친구. 잡히지 않고 괴물을 부르지도 않는다. 길을 막지 않고, 멀어지면 화면 밖에서 따라붙는다.
-- 웹판 src/sim/friend.js를 옮겼다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local clamp, dist2, turnTo, yawTo, wrapPi, fwd, hypot = M.clamp, M.dist2, M.turnTo, M.yawTo, M.wrapPi, M.fwd, M.hypot
local sin, cos, abs, sign, min, max, pi = math.sin, math.cos, math.abs, math.sign, math.min, math.max, math.pi

local Friend = {}
Friend.__index = Friend

function Friend.new(sim, p)
	local self = setmetatable({}, Friend)
	self.sim, self.p, self.w = sim, p, sim.w
	self.path, self.re, self.stuck, self.goal, self.mode = {}, 0, 0, nil, "follow"
	self.off = sim.R.range(-1, 1)
	self.wob = sim.R.next() * 9
	return self
end
function Friend:go(x, z, run)
	self.mode, self.goal, self.run, self.re = "goto", { x, z }, run == true, 0
end
function Friend:follow()
	self.mode, self.goal = "follow", nil
end
function Friend:leader()
	local p, S, b, d = self.p, self.sim, nil, 1e9
	for _, q in S.P do
		if not q.human or q.taken or (q.role == "B" and S.ph == "night2") then
			continue
		end
		local e = dist2(p.x, p.z, q.x, q.z)
		if e < d then
			d, b = e, q
		end
	end
	return b
end
function Friend:seenBy(x, z): boolean -- 사람 시야 안인가
	for _, q in self.sim.P do
		if
			q.human
			and not q.taken
			and dist2(q.x, q.z, x, z) < 45
			and abs(wrapPi(yawTo(x - q.x, z - q.z) - q.yaw)) < 1.05
			and self.w:block(q.x, q.z, x, z) < 0.95
		then
			return true
		end
	end
	return false
end

function Friend:step(dt)
	local p, S, W = self.p, self.sim, self.w
	if p.state ~= "free" or p.climb or p.hidden then
		p.spd = 0
		return
	end
	if p.side == "house" then
		self:houseStep(dt)
		return
	end
	local L = self:leader()
	local tx, tz, stop, run = 0, 0, 0.5, self.run
	if self.mode == "goto" then
		tx, tz = self.goal[1], self.goal[2]
	else
		if not L then
			p.spd = 0
			return
		end
		local d = dist2(p.x, p.z, L.x, L.z)
		if L.side ~= p.side then -- 따라 넘는다
			local c = W.map.climb
			tx = clamp(L.x + 1.3 * sign(self.off), -4.2, 4.2)
			tz = if p.side == "out" then c.z + 0.9 else c.z - 0.9
			run = true
			if dist2(p.x, p.z, tx, tz) < 1.1 then
				S:climb(p)
				return
			end
		else
			local fx, fz = fwd(L.yaw)
			local side = if self.off > 0 then 1.25 else -1.25
			tx, tz = L.x - fx * 1.5 + fz * -side, L.z - fz * 1.5 + fx * side
			stop = 0.7
			run = d > 5.5 or (L.spd > 3 and d > 2.2)
			if d < 2.7 and L.spd < 0.3 then
				stop = 3.1
			end
		end
	end
	local gx, gz = tx, tz
	local D = dist2(p.x, p.z, tx, tz)
	if self.mode == "goto" and D < 0.6 then
		p.spd = 0
		self:idle(dt, L)
		return
	end
	-- 길 고르기: 안쪽은 격자 길, 산길은 선을 따라
	if p.side == "in" and D > 3 then
		self.re -= dt
		if self.re <= 0 or #self.path == 0 then
			self.path = W:path("p", p.x, p.z, tx, tz)
			table.remove(self.path, 1)
			self.re = 0.8
		end
		while #self.path > 1 and dist2(self.path[1][1], self.path[1][2], p.x, p.z) < 0.8 do
			table.remove(self.path, 1)
		end
		if #self.path > 0 then
			gx, gz = self.path[1][1], self.path[1][2]
		end
	elseif p.side == "out" and D > 4 then
		local a, b = W:trailS(p.x, p.z), W:trailS(tx, tz)
		if abs(a - b) > 3 then
			local qx, qz = W:trailAt(a + sign(b - a) * 3)
			gx, gz = qx + self.off * 0.9, qz
		end
	end
	local dx, dz = gx - p.x, gz - p.z
	local d = hypot(dx, dz)
	local far = if self.mode == "goto" then D elseif L then dist2(p.x, p.z, L.x, L.z) else 0
	local sp = 0
	if D > stop then
		sp = if run then (if far > 9 then 5.0 else 4.4) else clamp(D * 1.1, 0.8, 2.3)
	end
	p.spd += (sp - p.spd) * min(1, dt * 6)
	local vx, vz = 0, 0
	if d > 0.01 then
		vx, vz = dx / d * p.spd, dz / d * p.spd
	end
	-- 사람에게 길을 비켜 준다
	for _, q in S.P do
		if q ~= p and not q.taken and not q.hidden then
			local e = dist2(p.x, p.z, q.x, q.z)
			if e < 1.05 and e > 0.001 then
				local m = (1.05 - e) * (if q.human then 4.5 else 2.5)
				vx += (p.x - q.x) / e * m
				vz += (p.z - q.z) / e * m
			end
		end
	end
	local ox, oz = p.x, p.z
	p.x, p.z = W:move(p.side, p.x, p.z, vx * dt, vz * dt)
	local mv = dist2(ox, oz, p.x, p.z) / dt
	p.spd = min(p.spd, mv + 0.3)
	if sp > 0.8 and mv < sp * 0.25 then
		self.stuck += dt
	else
		self.stuck = max(0, self.stuck - dt * 2)
	end
	if self.stuck > 1.2 then
		self.off, self.path, self.re = -self.off, {}, 0
	end
	if mv > 0.25 then
		p.yaw = turnTo(p.yaw, yawTo(p.x - ox, p.z - oz), 7 * dt)
	else
		self:idle(dt, L)
	end
	-- 뒤처지면 화면 밖에서 따라붙기
	if L and self.mode == "follow" and (far > 17 or self.stuck > 2.5) and not self:seenBy(p.x, p.z) then
		self:catchUp(L)
	elseif L and far > 40 then
		self:catchUp(L, true)
	end
end

function Friend:catchUp(L, force)
	local p, W = self.p, self.w
	for i = 0, 9 do
		local a, r = L.yaw + pi + self.sim.R.range(-0.9, 0.9), 7 + i * 0.4
		local x, z = W:move(L.side, L.x - sin(a) * r, L.z - cos(a) * r, 0, 0)
		if L.side == "in" and W:blocked("p", x, z) then
			continue
		end
		if not force and self:seenBy(x, z) then
			continue
		end
		if dist2(x, z, L.x, L.z) < 4 then
			continue
		end
		p.x, p.z, p.side, p.yaw = x, z, L.side, L.yaw
		p.tele += 1
		self.stuck, self.path = 0, {}
		return true
	end
	return false
end

function Friend:idle(dt, L)
	local p, Mo = self.p, self.sim.M
	self.wob += dt
	p.spd *= 0.8
	local y = if L then yawTo(L.x - p.x, L.z - p.z) else p.yaw
	if Mo.on and dist2(Mo.x, Mo.z, p.x, p.z) < 25 then
		y = yawTo(Mo.x - p.x, Mo.z - p.z)
	else
		y += sin(self.wob * 0.5) * 0.9
	end
	p.yaw = turnTo(p.yaw, y, 2.6 * dt)
end

function Friend:houseStep(dt)
	local p, W = self.p, self.w
	if self.mode ~= "goto" then
		p.spd = 0
		local L = self:leader()
		if L and dist2(L.x, L.z, p.x, p.z) < 1 then
			p.x, p.z = W:move("house", p.x, p.z, (p.x - L.x) * dt * 3, (p.z - L.z) * dt * 3)
		end
		self:idle(dt, L)
		return
	end
	local goal = self.goal
	if self.hg ~= goal then
		self.hg = goal
		self.path = W:housePath(p.x, p.z, goal[1], goal[2])
	end
	while #self.path > 1 and dist2(p.x, p.z, self.path[1][1], self.path[1][2]) < 0.3 do
		table.remove(self.path, 1)
	end
	local G = self.path[1] or goal
	local dx, dz = G[1] - p.x, G[2] - p.z
	local d = hypot(dx, dz)
	if dist2(p.x, p.z, goal[1], goal[2]) < 0.35 or d < 0.1 then
		p.spd = 0
		self:idle(dt, nil)
		return
	end
	local s = min(1.5, d * 3)
	local ox, oz = p.x, p.z
	p.x, p.z = W:move("house", p.x, p.z, dx / d * s * dt, dz / d * s * dt)
	p.spd = dist2(ox, oz, p.x, p.z) / dt
	if p.spd > 0.2 then
		p.yaw = turnTo(p.yaw, yawTo(p.x - ox, p.z - oz), 7 * dt)
	end
	if p.spd < 0.2 then
		self.stuck += dt
		if self.stuck > 2 then
			self.mode, self.stuck = "follow", 0
		end
	end
end
return Friend
