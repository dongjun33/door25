--!nonstrict
-- 컷신: 카메라와 배우 자리(웹판 src/client/cuts.js). 대사가 나올 때마다 말하는 사람 쪽으로 화면을 바꾼다.
-- 배우 이름: 1 스스무, 2 히로시, 3 유타카, 나머지는 글자(mother, fumi, man1, man2)
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local S = require("../lib/Space")
local clamp, lerp, smooth = M.clamp, M.lerp, M.smooth
local v3, sin, cos, pi = Vector3.new, math.sin, math.cos, math.pi
local Cuts = {}
Cuts.__index = Cuts
local CUT = {}
function Cuts.new(g)
	return setmetatable({ g = g, cur = nil, act = {}, sh = nil, st = 0 }, Cuts)
end
function Cuts:y(x: number, z: number): number
	return self.g:gy(x, z)
end
function Cuts:put(k, x: number, z: number, yaw: number, st: string?, o)
	local h = self.g.ch[k]
	if not h then
		return
	end
	local a = { h = h, x = x, z = z, yaw = yaw, st = st or "free", vz = 0 } :: any
	for q, v in o or {} do
		a[q] = v
	end
	self.act[k] = a
end
function Cuts:head(k): Vector3
	local a = self.act[k] or self.g:actorAt(k)
	if not a then
		return v3(0, 1.5, 0)
	end
	return S.yaw(a.yaw + pi) * a.h:head() + v3(a.x, self:y(a.x, a.z) + 0.06, a.z)
end
-- 말하는 사람을 잡는 화면. side: 얼굴 정면에서 벗어난 각
function Cuts:face(k, dist: number?, side: number?, up: number?, fov: number?)
	local a = self.act[k] or self.g:actorAt(k)
	if not a then
		return function()
			return nil
		end
	end
	local H, sd, d = self:head(k), side or 0.5, dist or 1.15
	local w = a.yaw + pi + sd
	local p = H + v3(sin(w) * d, up or 0.04, cos(w) * d)
	if self.g.kind == "house" then
		p = v3(clamp(p.X, -2.5, 2.5), p.Y, clamp(p.Z, -2.05, 2.05))
	end
	local dr = if sd > 0 then 1 else -1
	return function(t)
		return { p = p + v3(cos(w) * dr * t * 0.018, sin(t * 0.5) * 0.006, -sin(w) * dr * t * 0.018), l = self:head(k):Lerp(H, 0.8), fov = fov or 38 }
	end
end
-- 화면을 정한다. 숲에서는 나무에 가리지 않는 각도로 조금 돌린다
function Cuts:shot(f)
	self.sh, self.st, self.off = f, 0, nil
	if self.g.kind ~= "out" then
		return
	end
	local v = f(0)
	if not v then
		return
	end
	local W = self.g.W
	local function bad(x, z)
		local b = 0
		W:near(x, z, 3, function(q)
			local d = M.dist2(q.x, q.z, x, z)
			if d < q.r + 0.75 then
				b += 2 + (q.r + 0.75 - d)
			end
		end)
		for i = 1, 13 do
			local k = i / 14 * 0.93
			local X, Z = lerp(x, v.l.X, k), lerp(z, v.l.Z, k)
			W:near(X, Z, 1, function(q)
				if M.dist2(q.x, q.z, X, Z) < q.r + 0.22 then
					b += 1
				end
			end)
		end
		return b
	end
	local dx, dz = v.p.X - v.l.X, v.p.Z - v.l.Z
	local best, bs = 0, bad(v.p.X, v.p.Z)
	for _, a in { 0.18, -0.18, 0.36, -0.36, 0.55, -0.55, 0.8, -0.8 } do
		if bs <= 0 then
			break
		end
		local s = bad(v.l.X + dx * cos(a) + dz * sin(a), v.l.Z - dx * sin(a) + dz * cos(a)) + math.abs(a) * 0.3
		if s < bs then
			bs, best = s, a
		end
	end
	if best ~= 0 then
		self.off = best
	end
end
function Cuts:start(id: string, d: number, e)
	self.g:closeBox()
	self.act, self.sh, self.off = {}, nil, nil
	self.cur = { id = id, d = d, e = e, t = 0, n = 0 }
	local B = self.g.s.B
	self.B, self.O = B, {}
	for i = 1, 3 do
		if i ~= B then
			table.insert(self.O, i)
		end
	end
	local c = CUT[id]
	if c and c.set then
		c.set(self, self.g, e)
	end
end
function Cuts:say(e)
	local c = self.cur
	if not c then
		return
	end
	c.n += 1
	local q = CUT[c.id]
	if q and q.say then
		q.say(self, e, c.n, self.g)
	end
end
function Cuts:finish()
	local c = self.cur
	if not c then
		return
	end
	local q = CUT[c.id]
	if q and q.fin then
		q.fin(self, self.g)
	end
	self.cur, self.act, self.sh = nil, {}, nil
	self.g.keyLight = nil
end
function Cuts:tick(dt: number)
	local c = self.cur
	if not c then
		return nil
	end
	c.t += dt
	self.st += dt
	local q = CUT[c.id]
	if q and q.tick then
		q.tick(self, dt, c.t, self.g)
	end
	for _, a in self.act do
		if a.mv then
			a.x += a.mv[1] * dt
			a.z += a.mv[2] * dt
		end
	end
	local v = self.sh and self.sh(self.st)
	if v and self.off then
		local a, W = self.off, self.g.W
		local dx, dz = v.p.X - v.l.X, v.p.Z - v.l.Z
		local y = W:ground(v.p.X, v.p.Z)
		local x, z = v.l.X + dx * cos(a) + dz * sin(a), v.l.Z - dx * sin(a) + dz * cos(a)
		v.p = v3(x, v.p.Y + W:ground(x, z) - y, z)
	end
	return v
end
-- 산길 위에서 z에 있는 x
local function tx(g, z: number): number
	return (g.W:trailAt(math.max(0, 160 - z)))
end
local function gr(g, x, z)
	return g.W:ground(x, z)
end
local function has(s: string, w: string): boolean
	return string.find(s, w, 1, true) ~= nil
end

CUT.intro = {
	set = function(self, g)
		local x = tx(g, 150)
		self:put(1, x - 0.5, 150.2, 0.5, "free", { lookY = -0.2 })
		self:put(2, x + 0.75, 150.7, 1.1)
		self:put(3, x + 0.15, 149.0, -2.6)
		self:shot(function(t)
			return { p = v3(x + 3.0 - t * 0.05, gr(g, x + 2, 156) + 0.75 + t * 0.05, 156.4 - t * 0.22), l = v3(x - 0.3, gr(g, x, 149) + 2.1 - t * 0.05, 146), fov = 46 }
		end)
	end,
	say = function(self, e, n, g)
		if n <= 2 then
			return
		elseif n == 3 then
			local x = tx(g, 150)
			self:shot(function(t)
				return { p = v3(x - 1.9 + t * 0.04, gr(g, x, 151) + 1.35, 151.9), l = v3(x + 0.1, gr(g, x, 149) + 1.4, 149.7), fov = 44 }
			end)
		elseif n == 5 then
			local x = tx(g, 146)
			for k, yaw in { 0, 0.1, -0.1 } do
				self.act[k].yaw, self.act[k].lookP = yaw, -0.12
			end
			self:shot(function(t)
				return { p = v3(x + 0.2, gr(g, x, 153) + 1.15 + t * 0.05, 153.4), l = v3(x, gr(g, x, 140) + 3.2 + t * 0.1, 138), fov = 50 }
			end)
		else
			self:shot(self:face(e.who, 1.25, ({ -0.55, 0.5, 0.6 })[e.who] or 0.5))
		end
	end,
}
CUT.box = {
	set = function(self, g)
		local y = g.St.sy
		g.boxLook = true
		self:shot(function(t)
			local k = smooth(2.3, 3.9, t)
			return {
				p = v3(0.52 - t * 0.05, y + 0.80, -31.65 - t * 0.06):Lerp(v3(0, y + 1.80, -32.70), k),
				l = v3(0.22, y + 0.63, -32.55):Lerp(v3(0, y + 0.5, -32.88), k),
				fov = lerp(40, 46, k) + (if t > 3.9 then -(t - 3.9) * 0.35 else 0),
			}
		end)
	end,
	fin = function(_, g)
		g.boxLook = false
	end,
}
CUT.rescue = {
	set = function(self, g)
		local x = tx(g, 151)
		self:put(1, x - 0.75, 149.6, pi, "free", { fear = 0.4 })
		self:put(2, x + 0.75, 149.9, pi, "free", { fear = 0.4 })
		self:put(3, x + 0.05, 149.0, pi, "free", { fear = 0.4 })
		self:put("man1", x - 0.55, 154.9, 0, "free", { vz = 1.3, mv = { 0, -1.3 }, hands = { R = { -0.30, 1.18, 0.34 } }, lamp = true })
		self:put("man2", x + 0.85, 155.7, 0, "free", { vz = 1.3, mv = { 0, -1.3 }, hands = { R = { -0.30, 1.16, 0.34 } }, lamp = true })
		self:shot(function(t)
			return { p = v3(x + 1.5, gr(g, x, 147) + 1.5, 146.8 + t * 0.12), l = v3(x - 0.1, gr(g, x, 155) + 1.35, 156), fov = 48 }
		end)
	end,
	tick = function(self)
		for k, stop in { man1 = 152.6, man2 = 153.4 } do
			local a = self.act[k]
			if a and a.z < stop then
				a.mv, a.vz = nil, 0
			end
		end
	end,
	say = function(self, e, n, g)
		if n == 1 then
			return
		end
		if e.who == self.B then
			local a = self.act[e.who]
			a.hands, a.lookP = { L = { 0.05, 0.95, 0.22 }, R = { 0.06, 0.98, 0.24 } }, 0.35
			self:shot(self:face(e.who, 1.05, 0.35))
		elseif n == 4 then
			local x = tx(g, 151)
			self:shot(function(t)
				return { p = v3(x - 0.2, gr(g, x, 155) + 1.7, 155.6), l = v3(x + 0.1, gr(g, x, 140) + 1.9 + t * 0.05, 140), fov = 42 - t * 0.8 }
			end)
		else
			self:shot(self:face(e.who, 1.35, if e.who == "man2" then 0.5 else -0.5))
		end
	end,
}
-- ── 여기부터는 이튿날과 둘째 밤, 엔딩. 옮겨 두기만 했고 아직 로블록스에서 다듬지 않았다 ──
CUT.home = {
	set = function(self, g)
		local x = tx(g, 150)
		local a, b = self.O[1], self.O[2]
		self:put(self.B, x + 0.1, 150.3, pi - 0.3, "free", { fear = 0.5, hands = { L = { -0.06, 0.98, 0.24 }, R = { 0.04, 0.90, 0.22 } } })
		self:put(a, x - 1.05, 149.6, pi - 0.7)
		self:put(b, x + 1.15, 149.4, pi + 0.6)
		self:put("mother", x + 0.6, 154.8, 0, "free", { vz = 1.5, mv = { -0.1, -1.45 } })
		self:shot(function(t)
			return { p = v3(x + 2.8 - t * 0.05, gr(g, x, 153) + 1.25, 153.2 - t * 0.06), l = v3(x - 0.1, gr(g, x, 149) + 1.15, 149.6), fov = 46 }
		end)
	end,
	tick = function(self, _, t)
		local m, b = self.act.mother, self.act[self.B]
		if m and m.z < 151.9 then
			m.mv, m.vz = nil, 0
		end
		if t > 1.6 and b then
			b.st, b.fear, b.hands = "fall", 0.8, nil
		end
	end,
	say = function(self, e, n, g)
		local m = self.act.mother
		if n == 1 or not m then
			return
		elseif n == 2 then
			m.lookP = 0.3
			self:shot(self:face("mother", 1.5, -0.45, -0.12))
		elseif n == 5 then
			m.lookP = 0.05
			local f = self:face("mother", 1.0, -0.12, 0, 34)
			self:shot(function(t)
				local q = f(t)
				q.fov = 34 - math.min(6, t * 1.6)
				return q
			end)
			g.A:sfx("low")
		elseif n == 4 then
			self:shot(self:face("mother", 1.25, 0.5))
		elseif e.who == "mother" then
			if has(e.text, "쪽지") then
				m.hands, m.lookP = { R = { -0.06, 1.12, 0.30 }, L = { 0.08, 1.10, 0.30 } }, 0.35
				self:shot(self:face("mother", 1.4, 0.45))
				task.delay(1.5, function()
					if self.cur and self.cur.id == "home" then
						g.ui:note(true)
					end
				end)
			end
		else
			self:shot(self:face(e.who, 1.2, if e.who == self.O[1] then 0.45 else -0.45))
		end
	end,
	fin = function(_, g)
		g.ui:note(false)
	end,
}
CUT.grandma1 = {
	set = function(self)
		self:put("fumi", 0, -1.22, pi, "sit", { hands = { L = { 0.06, 0.40, 0.28 } } })
		self:put(self.O[1], -0.78, 1.02, -0.25, "sit")
		self:put(self.O[2], 0.78, 1.04, 0.25, "sit")
		self:put(self.B, 0, 1.42, 0, "sit", { hunch = 0.7, fear = 0.5, lookP = 0.5 })
		self:shot(function(t)
			return { p = v3(1.95 - t * 0.06, 1.12, 1.95), l = v3(-0.25, 0.72, -1.1), fov = 52 }
		end)
	end,
	say = function(self, e, n)
		if n == 1 then
			return
		elseif n == 4 then
			self:shot(function(t)
				return { p = v3(-2.1 + t * 0.05, 0.95, -1.6), l = v3(0.3, 0.55, 1.3), fov = 50 }
			end)
		else
			local f = e.who == "fumi"
			self:shot(self:face(e.who, if f then 1.2 else 1.05, if f then (if n % 2 == 1 then 0.4 else -0.45) else -0.5, 0.02, 40))
		end
	end,
}
CUT.confront = {
	set = function(self)
		self:put("fumi", 0.30, -1.62, pi)
		self:put(self.O[1], -0.62, 0.80, -0.35)
		self:put(self.O[2], 0.52, 1.12, 0.08)
		self:shot(function(t)
			return { p = v3(-2.0, 1.38, 1.7 - t * 0.03), l = v3(0.35, 1.2, -1.2), fov = 48 }
		end)
	end,
	say = function(self, e, n, g)
		if e.sleeve or has(e.text, "소매") then
			self.act.fumi.hands = { L = { -0.10, 1.18, 0.20 } }
			local F = self:face("fumi", 1.5, -0.42, -0.12, 42)
			self:shot(function(t)
				local q = F(t)
				q.l -= v3(0, 0.22, 0)
				return q
			end)
			g.A:sfx("cloth")
		elseif n > 1 then
			self:shot(self:face(e.who, 1.1, if e.who == "fumi" then 0.4 else -0.45))
		end
	end,
}
CUT.truth = {
	set = function(self)
		self:put("fumi", 0, -1.22, pi, "sit", { hands = { L = { 0.06, 0.40, 0.28 } } })
		self:put(self.O[1], -0.78, 1.02, -0.25, "sit")
		self:put(self.O[2], 0.78, 1.04, 0.25, "sit")
		self:shot(self:face("fumi", 1.3, 0.3))
	end,
	fin = function(_, g)
		g.ui:inkCard(0)
	end,
}
CUT.drawing = {
	set = function(self)
		self:put("fumi", 0, -1.22, pi, "sit", { hands = { L = { 0.04, 0.44, 0.36 } }, lookP = 0.3 })
		self:put(self.O[1], -0.78, 1.02, -0.25, "sit", { lookP = 0.35 })
		self:put(self.O[2], 0.78, 1.04, 0.25, "sit", { lookP = 0.35 })
		self:shot(function(t)
			return { p = v3(1.2 - t * 0.04, 1.25, 0.95), l = v3(-0.05, 0.40, -0.35), fov = 48 }
		end)
	end,
	say = function(self, e, n, g)
		g.ui:showPaper(if e.pic then 2 else 0)
		if n == 1 or e.pic then
			return
		end
		if e.who == "fumi" then
			self.act.fumi.lookP = 0
			local c = has(e.text, "허리")
			self:shot(self:face("fumi", if c then 0.82 else 1.15, if c then 0.08 elseif n % 2 == 1 then 0.45 else -0.4, 0, if c then 34 else 40))
			if c then
				g.A:sfx("low")
			end
			if has(e.text, "저 애도") then
				self:shot(function(t)
					return { p = v3(1.55 - t * 0.03, 1.2, 0.9), l = v3(-0.9, 0.75, -0.7), fov = 44 }
				end)
			end
			if has(e.text, "해가") then
				self:shot(function(t)
					return { p = v3(1.1, 1.05, 0.9 + t * 0.02), l = v3(2.7, 1.1, 0), fov = 46 }
				end)
			end
		else
			self:shot(self:face(e.who, 1.05, 0.45))
		end
	end,
	fin = function(_, g)
		g.ui:showPaper(0)
	end,
}
CUT.night2 = {
	set = function(self, g)
		self:shot(function(t)
			return { p = v3(tx(g, 34) + 0.6 - t * 0.04, gr(g, 0, 33) + 1.3, 35.5 - t * 0.55), l = v3(0, gr(g, 0, 20) + 1.5 + t * 0.02, 18), fov = 54 }
		end)
	end,
}
CUT.endA = {
	set = function(self, g)
		self.wk = { -0.92, 0.06, 0.98 }
		for i, d in { 0.1, 0.7, 0 } do
			local z = 139.2 + d
			self:put(i, tx(g, z) + self.wk[i], z, pi, "free", { vz = 1.15, mv = { 0, 1.15 } })
		end
		self:shot(function(t)
			local z = 148.6 + t * 0.55
			return { p = v3(tx(g, z) + 0.25, gr(g, tx(g, z), z) + 1.22, z), l = v3(tx(g, 141), gr(g, tx(g, 141), 141) + 1.0, 141), fov = 40 }
		end)
	end,
	tick = function(self, _, _, g)
		for i = 1, 3 do
			local a = self.act[i]
			a.x = tx(g, a.z) + self.wk[i]
			a.yaw = pi + math.atan2(tx(g, a.z + 1) - tx(g, a.z), 1)
		end
	end,
	say = function(self, e, n, g)
		if n == 4 then
			for i, d in { 0.1, 0.6, 0 } do
				self.act[i].z, self.act[i].hands = 151.2 + d, nil
			end
			self:shot(function()
				return { p = v3(tx(g, 147.6) - 0.5, gr(g, tx(g, 147.6), 147.6) + 1.55, 147.6), l = v3(tx(g, 157), gr(g, tx(g, 157), 157) + 1.1, 157), fov = 40 }
			end)
		else
			self.act[self.B].hands = if e.who == self.B then { R = { -0.24, 1.16, 0.30 } } else nil
		end
	end,
}
CUT.endB = {
	set = function(self, g)
		g.H:shoes(true)
		self:shot(function(t)
			return { p = v3(2.35 + t * 0.03, 1.42, -2.7 - t * 0.05), l = v3(3.35, 0.86, -4.7), fov = 42 }
		end)
	end,
	say = function(self, _, n, g)
		if n == 3 then
			self:shot(function(t)
				return { p = v3(3.02, 1.06 - t * 0.006, -4.18 - t * 0.012), l = v3(3.41, 0.80, -4.78), fov = 38 }
			end)
			g.A:sfx("phone")
		elseif n == 4 then
			self:shot(function(t)
				return { p = v3(0.62 - t * 0.02, 0.42, 3.62), l = v3(0, -0.10, 2.74), fov = 40 }
			end)
		end
	end,
	fin = function(_, g)
		g.H:shoes(false)
	end,
}
CUT.endC = {
	set = function(self)
		self:shot(function(t)
			return { p = v3(-2.6 + t * 0.05, 1.35, 1.6), l = v3(0.4, 0.75, -0.6), fov = 46 }
		end)
	end,
	say = function(self, _, n)
		if n == 2 then
			self:shot(function(t)
				return { p = v3(1.7, 1.15, 0.95 - t * 0.03), l = v3(0.52, 0.74, -0.18), fov = 38 }
			end)
		elseif n == 3 then
			self:shot(function(t)
				return { p = v3(0.52, 1.55 - t * 0.012, 0.85), l = v3(0.52, 0.70, -0.16), fov = 36 }
			end)
		end
	end,
}
CUT.endD = {
	set = function(self, g)
		local y = g.St.sy
		self:put("fumi", -0.12, -31.75, 0, "free", { lookP = 0.55, hunch = 0.25, hands = { L = { 0.16, 0.92, 0.52 } } })
		g:nine(0)
		self:shot(function(t)
			return { p = v3(2.9 - t * 0.05, y + 1.35, -28.9), l = v3(-0.1, y + 1.0, -32.6), fov = 42 }
		end)
	end,
	tick = function(self, _, t)
		self.act.fumi.hands.L = { 0.16 + 0.05 * sin(t * 0.9), 0.90 + 0.05 * sin(t * 1.3), 0.54 }
	end,
	say = function(self, _, n, g)
		local y = g.St.sy
		if n == 2 then
			self:shot(self:face("fumi", 1.2, -0.7, -0.15))
		elseif n == 3 then
			g:nine(2)
			self.act.fumi.x = -0.9
			self:shot(function(t)
				return { p = v3(0, y + 1.72 - t * 0.01, -32.35), l = v3(0, y + 0.5, -32.9), fov = 44 }
			end)
			g.A:sfx("wood")
		elseif n == 4 then
			g:nine(3)
			g.A:sfx("wood")
			g.A:sfx("low")
		end
	end,
	fin = function(_, g)
		g:nine(0)
	end,
}
CUT.final = { -- 산길을 따라 마을 쪽으로 내려간다. ts = 산 입구까지 남은 길이
	set = function(self, g, e)
		local W, T0 = g.W, 50
		self.at = function(s)
			local x, z = W:trailAt(math.max(0.5, s))
			local ax, az = W:trailAt(math.max(0, s - 1.6))
			local bx, bz = W:trailAt(math.max(0.5, s) + 1.6)
			local d = v3(ax - bx, 0, az - bz)
			d = if d.Magnitude > 0 then d.Unit else Vector3.zAxis
			return x, z, d.X, d.Z
		end
		self.ts = T0
		g.St.truck.visible = true
		g.St:boxOnTruck(true)
		if e.e == "D" then
			g:nine(0)
		end
		g.A:sfx("truck")
		local ox, oz, fx, fz = self.at(T0)
		local cx, cz = ox - fx * 5.6 + fz * 1.5, oz - fz * 5.6 - fx * 1.5
		self:shot(function(t)
			local qx, qz = self.at(T0 - 2 - t * 1.6)
			return { p = v3(cx + t * 0.03, W:ground(cx, cz) + 1.5, cz), l = v3(qx, W:ground(qx, qz) + 0.95, qz), fov = 42 }
		end)
	end,
	tick = function(self, dt, t, g)
		self.ts -= dt * smooth(0.8, 5, t) * 3.1
		local x, z, fx, fz = self.at(self.ts)
		local W, k = g.W, smooth(0.8, 3, t)
		local y1, y0 = W:ground(x + fx * 1.3, z + fz * 1.3), W:ground(x - fx * 1.3, z - fz * 1.3)
		g.St.truck.cf = CFrame.new(x, (y0 + y1) / 2 + 0.02 + sin(t * 9) * 0.012 * k, z)
			* S.eul(math.atan((y1 - y0) / 2.6) + sin(t * 7) * 0.006 * k, math.atan2(-fx, -fz), sin(t * 5.3) * 0.01 * k)
		self.tf = { fx, fz }
	end,
	say = function(self, _, n, g)
		if n == 2 then
			self:shot(function(t)
				local p, f = g.St.truck.cf.Position, self.tf or { 0, 1 }
				return { p = v3(p.X - f[1] * 3.4, p.Y + 1.74 - t * 0.01, p.Z - f[2] * 3.4), l = v3(p.X - f[1] * 0.8, p.Y + 0.98, p.Z - f[2] * 0.8), fov = 36 }
			end)
			g.A:sfx("bellone")
		end
	end,
	fin = function(_, g)
		g.St.truck.visible = false
		g.St:boxOnTruck(false)
	end,
}
return Cuts
