--!nonstrict
-- 사람 동작 기록(Microsoft Rocketbox, MIT)을 뼈대에 옮긴다(웹판 src/client/mocap.js).
-- 속도에 맞는 걸음 두 개를 섞고 다리 길이에 맞춰 보폭을 잡는다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local World = require("@game/ReplicatedStorage/Shared/kankandara/World")
local S = require("../lib/Space")
local D = require("./data/Mocap")
local lerp, clamp = M.lerp, M.clamp
local ID, floor, readi16 = CFrame.identity, math.floor, buffer.readi16
local NB = #D.bones
local IX = {}
for i, b in D.bones do
	IX[b] = i
end
local clips = {}
for k, c in D.clips do
	clips[k] = { q = World.unbase64(c.q), n = c.n, p = c.p, dur = c.dur, stride = c.stride }
end
-- 걸음: 빠르기(다리 길이/초)와 동작. 빠른 걸음과 달리기는 섞으면 어색해서 좁은 틈에서 넘어간다
local G = { { "stroll", 0.87 }, { "walk", 1.76 }, { "fast", 2.6 }, { "fast", 3.35 }, { "run", 3.95 }, { "dash", 7.6 } }

local Mocap = {}
Mocap.__index = Mocap
function Mocap.new(rig, leg: number, seed: number)
	local self = setmetatable({ r = rig, L = leg, ph = seed % 1, ti = seed * 3.7, p = { 0, 0, 0 }, m = {}, a = {}, inv = {} }, Mocap)
	for i, b in D.bones do
		local e = rig.b["Bip01_" .. b]
		self.inv[i] = if e then e.rq:Inverse() else nil
		self.m[i] = ID
		self.a[i] = { 0, 0, 0, 0 }
	end
	return self
end
function Mocap:add(c, u: number, w: number, first: boolean)
	local n = c.n
	local f = (u % 1) * n
	local i = floor(f) % n
	local j, k, q = (i + 1) % n, f - floor(f), c.q
	for b = 1, NB do
		local a, d = (i * NB + b - 1) * 8, (j * NB + b - 1) * 8
		local x = lerp(readi16(q, a), readi16(q, d), k)
		local y = lerp(readi16(q, a + 2), readi16(q, d + 2), k)
		local z = lerp(readi16(q, a + 4), readi16(q, d + 4), k)
		local e = lerp(readi16(q, a + 6), readi16(q, d + 6), k)
		local m = self.a[b]
		if first then
			m[1], m[2], m[3], m[4] = x * w, y * w, z * w, e * w
		else
			local s = if m[1] * x + m[2] * y + m[3] * z + m[4] * e >= 0 then w else -w
			m[1] += x * s
			m[2] += y * s
			m[3] += z * s
			m[4] += e * s
		end
	end
	for a = 1, 3 do
		self.p[a] = (if first then 0 else self.p[a]) + w * lerp(c.p[i * 3 + a], c.p[j * 3 + a], k)
	end
end
-- v: 뼈대 기준 초속, go: 움직이는 정도(0~1)
function Mocap:step(dt: number, v: number, go: number)
	local s, i = v / self.L, 1
	while i < #G - 1 and s > G[i + 1][2] do
		i += 1
	end
	local k = clamp((s - G[i][2]) / (G[i + 1][2] - G[i][2]))
	local a, b = clips[G[i][1]], clips[G[i + 1][1]]
	self.ph = (self.ph + v * dt / (lerp(a.stride, b.stride, k) * self.L)) % 1
	self.ti += dt
	local idle = clips.idle1
	self:add(idle, self.ti / idle.dur, math.max(1e-4, 1 - go), true)
	if go > 0.001 then
		self:add(a, self.ph, go * (1 - k), false)
		if k > 0.001 then
			self:add(b, self.ph, go * k, false)
		end
	end
	for n = 1, NB do
		local q, inv = self.a[n], self.inv[n]
		local m = S.quat(q[1], q[2], q[3], q[4])
		self.m[n] = if inv then m * inv else m
	end
end
function Mocap:pel(H: number): Vector3
	return Vector3.new(self.p[1] * self.L, self.p[2] * self.L - H, self.p[3] * self.L)
end
-- 부모의 지금 자세 위에 기록의 관절 각도를 얹는다
function Mocap:base(b: string, w: number)
	local e, i = self.r.b["Bip01_" .. b], IX[b]
	if not e or not i then
		return
	end
	self.r:get(e)
	local q = self.m[i]
	if e.par then
		local j = IX[string.gsub(e.par.n, "Bip01_", "")]
		q = (if j then self.m[j]:Inverse() else ID) * q
	end
	if w < 1 then
		q = ID:Lerp(q, w)
	end
	e.d *= q
end
-- 기록 속의 방향 그대로. ch를 주면 지금 가슴에 맞춰 돌린다
function Mocap:abs(b: string, ch: CFrame?): CFrame
	local m = self.m[IX[b]]
	return if ch then ch * (self.m[IX.Spine2]:Inverse() * m) else m
end
-- 두 마디의 끝 자리와 굽는 쪽
function Mocap:chain(a: string, b: string, c: string, e, ch: CFrame?): (Vector3, Vector3)
	local r = self.r
	local B = self:abs(a, ch) * r.b["Bip01_" .. b].off + e.p
	local C = self:abs(b, ch) * r.b["Bip01_" .. c].off + B
	local pole = B - (e.p + C) * 0.5
	return C, if pole:Dot(pole) < 1e-5 then Vector3.zAxis else pole.Unit
end
function Mocap:leg(s: string, e): (Vector3, Vector3)
	return self:chain(s .. "_Thigh", s .. "_Calf", s .. "_Foot", e)
end
function Mocap:arm(s: string, e): (Vector3, Vector3)
	return self:chain(s .. "_UpperArm", s .. "_Forearm", s .. "_Hand", e, self.r:get("Bip01_Spine2").d)
end
return Mocap
