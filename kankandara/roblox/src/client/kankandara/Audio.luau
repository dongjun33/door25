--!nonstrict
-- 소리(웹판 src/client/audio.js). 방울·발소리는 자리에서 들리고, 침묵은 일부러 만든다. 큰 소리는 한 판에 세 번까지만.
-- 웹판의 변형 파일(bell_m0, bell_m1 …)은 한 파일의 재생 속도를 바꿔 대신한다. 아직 없는 소리는 조용히 넘어간다.
local SoundService = game:GetService("SoundService")
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Units = require("@game/ReplicatedStorage/Shared/Units")
local Sounds = require("@game/ReplicatedStorage/Shared/kankandara/data/Sounds")
local A = require("../lib/Assets")
local clamp, smooth, damp, dist2 = M.clamp, M.smooth, M.damp, M.dist2
local K, random = Units.K, math.random
-- 부르는 이름 → { 파일, 크기 }
local NM = {
	low = { "low", 0.8 }, cloth = { "cloth", 0.7 }, phone = { "ring", 0.6 }, wood = { "stick", 0.5 }, truck = { "truck", 0.8 }, bellone = { "bell_m", 0.35 },
	stick = { "stick", 0.8 }, lid = { "lid", 0.8 }, snag = { "snag", 1 }, land = { "land", 0.7 }, grabfar = { "moan", 0.8 }, takenfar = { "scream_far", 1 },
	pick = { "stick", 0.6 }, set = { "set", 0.9 }, drop = { "drop", 0.9 }, click = { "click", 0.35 }, strain = { "strain", 0.6 }, drawer = { "drawer", 0.6 },
	tv = { "static", 0.4 }, tick = { "tick", 0.8 }, clink = { "clink", 0.4 }, paper = { "paper", 0.5 }, tock = { "stick", 0.35 },
}
-- 한 파일로 대신하는 이름 → { 파일, 재생 속도, 고음 자르기 }
local AS = { scream_far = { "scream", 0.97, 2600 }, moan2 = { "moan", 0.8 } }
local AMB = { "amb_night1", "amb_day", "amb_dusk", "amb_night2", "dread", "tense", "scale", "chase1", "chase2", "truck" }
local Audio = {}
Audio.__index = Audio
function Audio.new(set, world)
	local self = setmetatable({ S = set, W = world, loops = {}, loudN = 0, cold = 0, v = 0, t = 0, fs = { 0, 0, 0 }, g = {}, tok = 0 }, Audio)
	local out = Instance.new("SoundGroup")
	out.Name = "Kankandara"
	out.Parent = SoundService
	self.out = out
	for _, n in { "sfx", "amb", "mus", "cling", "dry" } do
		local g = Instance.new("SoundGroup")
		g.Name, g.Volume = n, 1
		g.Parent = out
		self.g[n] = g
		if n ~= "dry" then -- 차가워지거나 괴물의 눈일 때 멀게 들린다
			local e = Instance.new("EqualizerSoundEffect")
			e.LowGain, e.MidGain, e.HighGain, e.Enabled = 0, 0, 0, false
			e.Parent = g
			self.g[n .. "Eq"] = e
		end
	end
	self.home = Instance.new("Folder")
	self.home.Name = "KankandaraSounds"
	self.home.Parent = workspace
	self:setVol()
	return self
end
function Audio:setVol()
	self.out.Volume = self.S.vol
end
-- 고음 자르기를 이퀄라이저로 흉내 낸다. f: 자르는 높이(Hz)
local function gains(f: number): (number, number)
	local hi = clamp(-24 * math.log(12000 / math.max(200, f), 2) / 2, -60, 0)
	local mid = clamp(-24 * math.log(2200 / math.max(100, f), 2) / 2, -40, 0)
	return mid, hi
end
local function muffler(s: Sound, f: number)
	local e = s:FindFirstChildOfClass("EqualizerSoundEffect") or Instance.new("EqualizerSoundEffect")
	e.LowGain, e.MidGain, e.HighGain = 0, gains(f)
	e.Parent = s
end
function Audio:make(name: string): (Sound?, any)
	local t = A.sound(name)
	if not t then
		return nil, nil
	end
	return t:Clone(), Sounds[name]
end
function Audio:spot(p: Vector3): Part
	local q = Instance.new("Part")
	q.Name, q.Size, q.Transparency, q.Anchored = "Spot", Vector3.one * 0.05, 1, true
	q.CanCollide, q.CanTouch, q.CanQuery, q.CastShadow = false, false, false, false
	q.CFrame = CFrame.new(p * K)
	q.Parent = self.home
	return q
end
-- 한 번 내는 소리. o: g 크기, p 자리(m), r 속도, ref 크게 들리는 거리(m), bus, when 늦추기, lp 고음 자르기
function Audio:play(n: string, o)
	o = o or {}
	local as = AS[n]
	local s, d = self:make(if as then as[1] else n)
	if not s then
		return
	end
	local r = o.r or 1
	if as then
		r *= as[2]
	elseif d and d.rate then
		r *= d.rate[1] + random() * (d.rate[2] - d.rate[1])
	end
	s.Looped, s.Volume, s.PlaybackSpeed, s.SoundGroup = false, o.g or 1, r, self.g[o.bus or "sfx"]
	local far = 0
	local host: Instance = self.home
	if o.p then
		local q = self:spot(o.p)
		host = q
		s.RollOffMode = Enum.RollOffMode.Inverse
		s.RollOffMinDistance, s.RollOffMaxDistance = (o.ref or 3) / (o.roll or 1) * K, 400 * K
		if self.lpos then
			far = (o.p - self.lpos).Magnitude
		end
	end
	local f = o.lp or (as and as[3]) or 19000 / (1 + far / 14)
	if f < 11000 then
		muffler(s, math.max(900, f))
	end
	s.Parent = host
	local function clean()
		s:Destroy()
		if host ~= self.home then
			host:Destroy()
		end
	end
	s.Ended:Once(clean)
	if o.when and o.when > 0 then
		local k = self.tok
		task.delay(o.when, function()
			if k == self.tok and s.Parent then
				s:Play()
			else
				clean()
			end
		end)
	else
		s:Play()
	end
	task.delay(30 + (o.when or 0), clean)
end
-- 이어지는 소리. g 크기로 t초에 걸쳐 바뀐다
function Audio:loop(n: string, g: number, o)
	o = o or {}
	local l = self.loops[n]
	if not l then
		if g <= 0 then
			return
		end
		local s = self:make(n)
		if not s then
			return
		end
		s.Looped, s.Volume, s.SoundGroup = true, 0, self.g[o.bus or "amb"]
		l = { s = s, g = 0, k = 1 }
		if o.p then
			l.q = self:spot(o.p)
			s.RollOffMode = Enum.RollOffMode.Inverse
			s.RollOffMinDistance, s.RollOffMaxDistance = (o.ref or 4) / (o.roll or 1) * K, 400 * K
		end
		s.Parent = l.q or self.home
		if o.at ~= 0 and s.TimeLength > 0 then
			s.TimePosition = random() * s.TimeLength
		end
		s:Play()
		self.loops[n] = l
	end
	l.g, l.k = g, 1 / math.max(0.01, o.t or 0.8)
	if o.lp then
		muffler(l.s, o.lp)
	end
	if l.q and o.p then
		l.q.CFrame = CFrame.new(o.p * K)
	end
end
function Audio:step(dt: number)
	self.t += dt
	for n, l in self.loops do
		l.s.Volume = damp(l.s.Volume, l.g, l.k, dt)
		if l.g <= 0 and l.s.Volume < 0.003 then
			l.s:Destroy()
			if l.q then
				l.q:Destroy()
			end
			self.loops[n] = nil
		end
	end
end
function Audio:stopAll(t: number?)
	self.tok += 1
	for n in self.loops do
		self:loop(n, 0, { t = t or 0.5 })
	end
end
function Audio:loud(n: string, o)
	self.loudN += 1
	local q = table.clone(o or {})
	q.g, q.bus = (q.g or 1) * (if self.loudN <= 3 then 1 else 0.4), "dry"
	self:play(n, q)
end
function Audio:sfx(n: string, p: Vector3?)
	local q = NM[n] or { n, 0.7 }
	self:play(q[1], { g = q[2], p = p, ref = 2.6 })
end
function Audio:ui(n: string)
	self:play(n, { g = 0.35, bus = "dry" })
end
-- ── 로비 ──
function Audio:titleOn()
	if self.tOn then
		return
	end
	self.tOn = true
	self:stopAll(1.2)
	self:loop("title", 0.62, { bus = "mus", at = 0, t = 1.5 })
	self:loop("amb_night1", 0.30, { t = 2 })
end
function Audio:titleOff()
	self.tOn, self.loudN = false, 0
	self:stopAll(0.5)
end
function Audio:titleBell(p: Vector3)
	self:play("bell_m", { g = 0.4, p = p, ref = 6, lp = 5000 })
end
function Audio:leave()
	self:stopAll(0.6)
	self.sc, self.chT, self.sil, self.hush, self.mp = nil, false, false, false, nil
end
-- ── 장면 ──
function Audio:scene(_kind: string, m: string)
	self.sc, self.sil, self.chT, self.hush = m, false, false, false
	local now = ({
		night1 = { amb_night1 = { 0.62 } }, day = { amb_day = { 0.75 } }, house = { amb_day = { 0.34, 720 } }, night2 = { amb_night2 = { 0.8 } },
		dawn = { amb_dusk = { 0.4 } }, grey = { amb_night2 = { 0.5, 2400 } }, classm = { amb_day = { 0.16, 900 } },
	})[m] or {}
	for _, n in AMB do
		if not now[n] and self.loops[n] then
			self:loop(n, 0, { t = 0.5 })
		end
	end
	for n, v in now do
		self:loop(n, v[1], { t = 0.9, lp = v[2] })
	end
	self.hT = 0
end
function Audio:cut(id: string)
	self.hush = false
	if id == "truth" then
		self:loop("dread", 0.22, { bus = "mus", t = 3 })
	elseif id == "home" then
		self:play("low", { g = 0.25, when = 1.5 })
	elseif id == "night2" then
		self:play("low", { g = 0.55 })
	elseif id == "intro" then
		self:play("bell_b", { g = 0.12, lp = 2500, when = 0.6 })
	elseif id == "grandma1" then
		self:play("door_slide", { g = 0.6 })
	elseif id == "rescue" then
		self:loop("chase1", 0, { t = 0.8 })
	end
	if id == "endA" then
		self:loop("end_warm", 0.7, { bus = "mus", at = 0, t = 0.2 })
	elseif string.sub(id, 1, 3) == "end" then
		self:loop("end_cold", 0.75, { bus = "mus", at = 0, t = 0.2 })
	end
	if id == "endC" then
		self:play("ring", { g = 0.16, lp = 900, when = 0.4 })
	end
end
function Audio:cutend(id: string)
	if id == "truth" then
		self:loop("dread", 0, { t = 2 })
	end
end
function Audio:drag(e)
	self:play("drag", { g = 1.5, p = Vector3.new(e.x, self.W:ground(e.x, e.z) + 0.3, e.z), ref = 7, roll = 0.8 })
end
function Audio:silence()
	self.sil = true
	self:loop("amb_night1", 0, { t = 0.025 })
	local k = self.tok
	task.delay(7, function()
		if self.sil and self.sc == "night1" and k == self.tok then
			self:loop("dread", 0.20, { bus = "mus", t = 6 })
		end
	end)
end
function Audio:panic(e)
	self:loop("dread", 0, { t = 0.3 })
	self:play("panic", { g = 2.6, p = Vector3.new(e.x, self.W:ground(e.x, e.z) + 1.4, e.z), ref = 14, roll = 0.7 })
end
function Audio:peek()
	self:play("low", { g = 0.7, when = 0.3 })
	self:loop("tense", 0.16, { bus = "mus", t = 1.6 })
end
function Audio:chase(n: number, quiet: boolean?)
	self:loop("tense", 0, { t = 0.4 })
	self:loop("dread", 0, { t = 0.5 })
	if not quiet then
		self:loud("scream", { g = 0.8 })
	end
	self:loop("chase" .. n, if n == 2 then 0.62 else 0.58, { bus = "mus", at = 0, t = 0.15 })
	self.chT = true
	if n == 2 then
		self.sil = false
	end
end
function Audio:chaseend()
	self.chT = false
	self:loop("chase1", 0, { t = 1.6 })
	self:loop("chase2", 0, { t = 1.6 })
	if self.sc == "night1" and not self.hush then
		self.sil = false
		local k = self.tok
		task.delay(1.5, function()
			if self.sc == "night1" and k == self.tok then
				self:loop("amb_night1", 0.5, { t = 3 })
			end
		end)
	end
end
-- 울타리에 부딪쳐 매달린다. 방울이 미친 듯이 울리다가 clingend에서 뚝 끊긴다
function Audio:slam(p: Vector3)
	self.chT = false
	self:loop("chase1", 0, { t = 0.5 })
	self:loop("chase2", 0, { t = 0.5 })
	self.g.cling.Volume, self.hush = 1, false
	local function o(g, when)
		return { p = p, ref = 8, roll = 0.8, bus = "cling", g = g, when = when }
	end
	self:play("climb", o(2.2))
	self:play("panic", o(1.5))
	self:play("bell_b", o(1.8, 0.03))
	self:play("moan", o(1.3, 0.5))
end
function Audio:rattle(p: Vector3, a: number)
	local function o(g, when)
		return { p = p, ref = 6, roll = 1.15, bus = "cling", g = g, when = when }
	end
	self:play("bell_m", o(a))
	self:play("bell_s", o(a * 0.9, random() * 0.08))
	if random() < 0.35 then
		self:play("bell_b", o(a * 1.1))
	end
	if random() < 0.3 then
		self:play("climb", o(a * 0.8))
	end
	if random() < 0.10 then
		self:play("mbreath", o(1.3))
	end
end
function Audio:clingend()
	self.hush = true
	self.g.cling.Volume = 0
	self:stopAll(0.02)
end
-- 막대가 있는 자리에서 들리는 나무 부딪는 소리: 딱… 딱
function Audio:clack(p: Vector3)
	self:play("stick", { g = 1.5, p = p, ref = 4.5, roll = 0.9, r = 0.85 })
	self:play("stick", { g = 1.1, p = p, ref = 4.5, roll = 0.9, r = 0.82, when = 0.62 + random() * 0.2 })
end
-- 울타리 쪽으로 차례차례 울리는 방울
function Audio:lead(ps)
	for k, p in ps do
		self:play("bell_m", { g = 0.55 + (k - 1) * 0.12, p = p, ref = 6, roll = 0.8, when = (k - 1) * 0.26 + 0.01, r = 1 + (k - 1) * 0.05 })
	end
end
function Audio:grab(n: number)
	if n == 1 then
		self:play("grab", { g = 0.5 })
	else
		self:loud("grab", { g = 0.95 })
	end
end
function Audio:seen()
	self:play("seen", { g = 0.7, bus = "dry" })
end
function Audio:bells(p: Vector3, a: number, k: string)
	local big = k == "b"
	self:play("bell_" .. k, { g = a * (if big then 1.7 else 1.1), p = p, ref = if big then 9 else 4, roll = if big then 0.75 else 1 })
	if k ~= "s" then
		self:play("bell_m", { g = a * 0.5, p = p, ref = 5, when = 0.07 })
	end
end
function Audio:climb(p: Vector3)
	self:play("climb", { g = 0.9, p = p })
	self:play("bell_s", { g = 0.45, p = p, when = 0.15 })
	self:play("bell_m", { g = 0.3, p = p, when = 0.8 })
end
function Audio:monster(e)
	local p = self.mp
	if not p then
		return
	end
	if e.a == "hear" then
		self:play("tap", { g = 1.6, p = p, ref = 6 })
	elseif e.a == "held" then
		self:play("moan2", { g = 1.8, p = p, ref = 8 })
	elseif e.a == "chase" then
		self:play("scream_far", { g = 1.3, p = p, ref = 9 })
	end
end
function Audio:hunt()
	self:play("scream_far", { g = 0.55, lp = 1100, when = 1.2 })
end
function Audio:lost()
	self:play("low", { g = 1 })
	self:play("moan2", { g = 0.6, when = 0.5 })
end
function Audio:finish(e: string?)
	self.hush = false
	self:chaseend()
	self:loop("scale", 0, { t = 0.3 })
	self:loop("dread", 0, { t = 0.6 })
	self:loop("tense", 0, { t = 0.3 })
	if e == "C" or e == "D" then
		self:play("low", { g = 0.8 })
	end
end
function Audio:foot(v: number, s: string, p: Vector3?)
	local run = v > 3
	self:play(s, { g = (if run then 0.62 elseif v < 1.3 then 0.10 else 0.30) * (if p then 1.5 else 1), p = p, ref = 2 })
	if not p and run and s == "leaf" and random() < 0.10 then
		self:play("snap", { g = 0.16 })
	end
end
-- ── 매 화면 ── g: Game, S: 보간한 상태
function Audio:listen(pos: Vector3, dt: number, g, Sm)
	self.lpos = pos
	local s, m, t = Sm.s, Sm.m, self.t
	local cut, near, me, eyes = g.cuts.cur ~= nil, g.near, Sm.P[g.me], g:eyesOn(Sm)
	local f = if self.cold > 0.03 then 20000 * 0.032 ^ math.min(1, self.cold * 1.15) elseif eyes then 1500 else 20000
	self.lf = damp(self.lf or 20000, f, 14, dt)
	local mid, hi = gains(self.lf)
	for _, n in { "sfxEq", "ambEq", "musEq", "clingEq" } do
		local e = self.g[n]
		e.Enabled = self.lf < 11000
		e.MidGain, e.HighGain = mid, hi
	end
	-- 친구 발소리
	for i, p in Sm.P do
		if i ~= g.me and not p.hidden and p.spd >= 0.4 and not cut then
			self.fs[i] += p.spd * dt * (if p.spd > 3 then 0.72 else 0.88)
			if self.fs[i] > 1 then
				self.fs[i] = 0
				if dist2(p.x, p.z, pos.X, pos.Z) < 28 then
					self:foot(p.spd, g:floorAt(p.x, p.z), Vector3.new(p.x, g:gy(p.x, p.z) + 0.1, p.z))
				end
			end
		end
	end
	-- 숨
	if g.stam < 0.3 and me.state == "free" and not cut and t > (self.pT or 0) then
		self.pT = t + 3.9
		self:play("pant", { g = 0.28 })
	end
	if self.sc == "house" and t > (self.hT or 0) then
		self.hT = t + 1
		self:play("tick", { g = 0.85, p = Vector3.new(2.42, 1.6, -1.9), ref = 1.5 })
		if random() < 0.035 then
			self:play("furin", { g = 0.20, p = Vector3.new(3.9, 2, 0.4), ref = 2 })
		end
		if random() < 0.02 then
			self:play("creak", { g = 0.25, p = Vector3.new(-4, 2.4, -3), ref = 2 })
		end
	end
	-- 괴물
	local n2 = s.ph == "night2" and not cut
	if m and (n2 or s.ph == "chase1") and not self.hush then
		self.mp = Vector3.new(m.x, m.y + 0.5, m.z)
		local v = m.v or 0
		if m.m == 2 then
			self:loop("scale", clamp(0.12 + v * 0.55, 0, 2.2) * (if eyes then 0.35 else 1), { p = self.mp, ref = 5.5, roll = 1.05, t = 0.18, lp = clamp(20000 / (1 + near / 11), 700, 20000) })
			if v > 0.4 and random() < dt * (if v > 2.5 then 1.5 else 0.22) then
				self:play("snap", { g = if v > 2.5 then 1.3 else 0.9, p = self.mp, ref = 5 })
			end
			if t > (self.bT or 0) then
				self.bT = t + 4.5 + random() * 5
				if near < 16 or eyes then
					self:play("mbreath", { g = if eyes then 0.25 else 0.95, p = if eyes then nil else self.mp, ref = 3.2 })
				elseif m.st == "patrol" and random() < 0.5 then
					self:play("tap", { g = 1.2, p = self.mp, ref = 7 })
				elseif m.st == "search" and random() < 0.7 then
					self:play("moan", { g = 1.2, p = self.mp, ref = 7 })
				end
			end
		elseif v > 1 then
			self.tT = (self.tT or 0) + v * dt
			if self.tT > 2.1 then
				self.tT = 0
				self:play("tap", { g = 1.3, p = self.mp, ref = 5 })
				if random() < 0.5 then
					self:play("snap", { g = 1, p = self.mp, ref = 5 })
				end
				if random() < 0.3 then
					self:play("leaf", { g = 1.2, p = self.mp, ref = 4 })
				end
			end
			if t > (self.bT or 0) then
				self.bT = t + 3
				self:play("mbreath", { g = 1, p = self.mp, ref = 4 })
			end
		end
	else
		if self.loops.scale then
			self:loop("scale", 0, { t = 0.3 })
		end
		self.mp = nil
	end
	if n2 and not self.hush then
		local st = if m then m.st else ""
		local hot = st == "rush" or st == "chase" or st == "search" or st == "grab" or st == "final"
		local nr = if m then near else 99
		self.v = damp(self.v, 1 - smooth(7, 30, nr), 1.2, dt)
		if t > (self.uT or 0) then
			self.uT = t + 0.2
			local ch = if self.chT then 0.25 else 1
			self:loop("dread", (0.10 + 0.55 * self.v) * ch, { bus = "mus", t = 0.6 })
			self:loop("tense", (if hot and nr < 26 then 0.10 + 0.28 * self.v else 0) * ch, { bus = "mus", t = 0.7 })
			self:loop("amb_night2", 0.8 * (1 - 0.75 * self.v) * (if eyes then 0.4 else 1), { t = 0.7 })
			self:loop("amb_night1", if eyes then 0 else 0.13 * smooth(19, 31, nr), { t = if nr < 20 then 0.12 else 2.5, lp = 5200 })
		end
		if nr < 11 and not eyes and me.state == "free" and t > (self.hbT or 0) then
			self.hbT = t + 0.95 + nr * 0.07
			self:play("heart", { g = 0.9 * (1 - nr / 13), bus = "dry" })
		end
		if eyes and s.pn > 0.6 and t > (self.hbT or 0) then
			self.hbT = t + 1.7 - s.pn * 0.6
			self:play("heart", { g = 0.5 * s.pn })
		end
	end
end
return Audio
