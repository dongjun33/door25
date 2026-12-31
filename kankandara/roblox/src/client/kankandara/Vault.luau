--!nonstrict
-- 울타리 넘기와 걸리기(웹판 src/client/vault.js). 밧줄 자리에 손발을 붙이고 몸이 그 위로 올라간다.
-- c = { t 시작한 뒤 초, d 전체 초, z 울타리에서 앞으로의 거리, y 울타리 밑 땅 - 몸 밑 땅, r 밧줄 셋의 {높이, 앞쪽 거리}, y1 내려설 땅 }
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local lerp, clamp, smooth = M.lerp, M.clamp, M.smooth
local sin, cos, pi, max = math.sin, math.cos, math.pi, math.max
local FALL, UP = 0.86, 1.98 -- 뛰어내리는 데 걸리는 초(늘 같다), 오르는 동작의 기준 초

-- 여러 점을 부드럽게 잇는다
local function cr(k, t: number, i: number): number
	local n = 1
	while n < #k - 1 and t > k[n + 1][1] do
		n += 1
	end
	local a, b, c, d = k[max(1, n - 1)], k[n], k[n + 1], k[math.min(#k, n + 2)]
	local h = c[1] - b[1]
	local u = clamp((t - b[1]) / h)
	local function m(p, q)
		return if q[1] == p[1] then 0 else (q[i] - p[i]) / (q[1] - p[1]) * h
	end
	local m0 = if n > 1 then m(a, c) else 0
	local m1 = if n < #k - 1 then m(b, d) else 0
	local u2 = u * u
	local u3 = u2 * u
	return (2 * u3 - 3 * u2 + 1) * b[i] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * c[i] + (u3 - u2) * m1
end
-- 손발의 길: { 떠나는 때, 닿는 때, x, y, z, 들어 올림, 뒤로 뺌, 발끝 각도 } → x, y, z, 각도
local function track(s, t: number)
	local x, y, z, a = s[1][3], s[1][4], s[1][5], s[1][8] or 0
	for i = 2, #s do
		local q = s[i]
		if t <= q[1] then
			break
		end
		local u = clamp((t - q[1]) / (q[2] - q[1]))
		local e, b = u * u * (3 - 2 * u), sin(pi * u)
		x = lerp(x, q[3], e)
		y = lerp(y, q[4], e) + b * (q[6] or 0)
		z = lerp(z, q[5], e) - b * (q[7] or 0)
		a = lerp(a, q[8] or 0, e)
		if u < 1 then
			break
		end
	end
	return x, y, z, a
end
-- 울타리 자리 → 몸 자리, 크기로 나눈다
local function out(c, s: number, v)
	local function g(q)
		q[1] /= s
		q[2] = (q[2] + c.y) / s
		q[3] = (q[3] - c.z) / s
	end
	g(v.p)
	g(v.f.L)
	g(v.f.R)
	g(v.h.L)
	g(v.h.R)
	return v
end
local V = {}
function V.vault(h, p)
	local c, s = p.c, h.s
	local H, L, an, ax = h.hip * s, h.leg * s, h.ank.Y * s, h.ank.X * s
	local r1, r2, r3 = c.r[1], c.r[2], c.r[3]
	local sp = max(0.1, (c.d - FALL) / UP)
	local t = if c.t < c.d - FALL then c.t / sp else UP + c.t - (c.d - FALL)
	local y1, fo, T0 = c.y1 or 0, 0.075, UP
	local land = T0 + 0.56
	-- 골반: 밧줄에 붙어 오르고, 위에서 몸을 접어 넘긴 뒤 뛰어내린다
	local top = r3[1] + an + L * 0.40
	local k = {
		{ 0, H, -0.80, 0.03, 0, 0, 0 },
		{ 0.34, H - 0.01, -0.50, -0.04, 0.01, 0.05, 0 },
		{ 0.72, r1[1] + an + L * 0.66, -0.42, 0.10, 0.05, 0.10, 0.05 },
		{ 1.12, r2[1] + an + L * 0.58, -0.38, 0.34, -0.04, -0.12, -0.06 },
		{ 1.45, r2[1] + an + L * 0.90, -0.27, 1.05, -0.02, 0.12, -0.04 },
		{ 1.75, top + 0.04, -0.10, 1.55, 0, 0.18, 0.06 },
		{ T0, top + 0.10, 0.14, 1.15, 0, 0.04, 0 },
	}
	local py, pz, pt
	local px, yaw, roll = 0, 0, 0
	if t < T0 then
		py, pz, pt, px, yaw, roll = cr(k, t, 2), cr(k, t, 3), cr(k, t, 4), cr(k, t, 5), cr(k, t, 6), cr(k, t, 7)
	else
		local f, tf, y0, yl, g = t - T0, land - T0, top + 0.10, y1 + an + L * 0.60, 9.8
		local v0 = (yl - y0) / tf + g * tf / 2
		if f < tf then
			py = y0 + v0 * f - g * f * f / 2
			pz = lerp(0.14, 0.70, f / tf)
			pt = lerp(1.15, 0.25, smooth(0, 0.3, f)) + 0.16 * smooth(tf - 0.12, tf, f)
		else
			local u = f - tf
			local e, sq = smooth(0.06, 0.32, u), sin(clamp(u / 0.2) * pi) * 0.10
			py = lerp(yl, H + y1 - 0.02, e) - sq * (1 - e)
			pz = lerp(0.70, 0.80, smooth(0, 0.3, u))
			pt = lerp(0.38 + sq * 3, 0.05, e)
		end
	end
	-- 발
	local air, dn = smooth(T0 - 0.02, T0 + 0.16, t), smooth(T0 + 0.18, land, t)
	local up3 = r3[1] + an - 0.005
	local F = {
		L = {
			{ 0, 0, ax, an, -0.78, 0, 0, 0 }, { 0.08, 0.36, ax + 0.02, an, -0.44, 0.08, 0, 0 },
			{ 0.42, 0.72, 0.13, r1[1] + an, r1[2] - fo, 0.10, 0.10, 0.12 }, { 1.22, 1.66, 0.15, up3, r3[2] + 0.02, 0.16, 0.10, 0.25 },
		},
		R = {
			{ 0, 0, -ax, an, -0.84, 0, 0, 0.1 }, { 0.80, 1.12, -0.12, r2[1] + an, r2[2] - fo, 0.10, 0.12, 0.15 },
			{ 1.62, 1.92, -0.10, up3, r3[2] + 0.02, 0.15, 0.08, 0.3 },
		},
	}
	local f = {}
	for side, list in F do
		local sg = if side == "L" then 1 else -1
		local x, y, z, a = track(list, t)
		if t > T0 - 0.02 then
			local ay = max(y1 + an, py - L * lerp(0.52, 0.94, dn))
			local az = pz + lerp(0.02, 0.10, dn) - (if sg < 0 then 0.06 else 0)
			x, y, z = lerp(x, sg * 0.13, air), lerp(y, ay, air), lerp(z, az, air)
			a = lerp(a, 0.45 * (1 - smooth(land - 0.08, land + 0.05, t)), air)
			if t > land then
				y = y1 + an
				z = lerp(pz + 0.10 - (if sg < 0 then 0.06 else 0), 0.80 + sg * 0.04, smooth(0.05, 0.3, t - land))
			end
		end
		f[side] = { x, y, z, a }
	end
	-- 손: 맨 위 밧줄을 잡고 끝까지 버틴다
	local hh = {}
	for _, side in { "L", "R" } do
		local right = side == "R"
		local sg = if right then -1 else 1
		local gx, gY, gZ = sg * 0.21, r3[1] + 0.035, r3[2] - 0.05
		local off, g0 = if right then 1.62 else T0 - 0.06, if right then 0.04 else 0.12
		local a = smooth(g0, g0 + 0.30, t)
		local sh, sz = py + h.torso * s * cos(pt), pz + h.torso * s * sin(pt)
		local x, y, z = lerp(sg * 0.2, gx, a), lerp(H - 0.02, gY, a), lerp(-0.74, gZ, a) - sin(pi * a) * 0.04
		local fr = smooth(off, off + 0.2, t)
		if fr > 0 then
			local b, e = smooth(land - 0.1, land + 0.06, t), smooth(land + 0.1, land + 0.3, t)
			local X = sg * lerp(lerp(0.40, 0.26, b), 0.2, e)
			local Y = lerp(lerp(sh - 0.02, y1 + L * 0.55, b), H + y1 - 0.04, e)
			local Z = lerp(sz + lerp(0.26, 0.24, b), 0.84, e)
			if right and t < T0 then
				x, y, z = lerp(x, -0.17, fr), lerp(y, gY, fr) + sin(pi * fr) * 0.08, lerp(z, r3[2] + 0.10, fr)
			else
				local f2 = fr
				if right then
					f2 = smooth(T0 - 0.04, T0 + 0.16, t)
					x, y, z = -0.17, gY, r3[2] + 0.10
				end
				x, y, z = lerp(x, X, f2), lerp(y, Y, f2), lerp(z, Z, f2)
			end
		end
		local hi = clamp((py - r3[1] + 0.25) / 0.5)
		hh[side] = { x, y, z, lerp(0.55, 1, hi), lerp(-1, 0.1, hi), lerp(-0.3, -0.9, hi) }
	end
	return out(c, s, {
		p = { px, py, pz }, pitch = pt, yaw = yaw, roll = roll, f = f, h = hh, shrug = 0.28 * (1 - air), splay = lerp(0.42, 0.22, air),
		kneeY = lerp(0.2, 0.1, air), grip = { L = t > 0.3 and t < T0, R = t > 0.25 and t < T0 },
	})
end
-- 걸린 자세: 배가 밧줄에 얹혀 바깥으로 고꾸라졌고, 한쪽 바짓단이 뒤의 철조망에 걸려 있다
function V.snag(h, p, t: number)
	local c, s, k = p.c, h.s, p.pull or 0
	local r2, r3 = c.r[2], c.r[3]
	local e = max(0, sin(t * 2.3) * 0.6 + sin(t * 3.7 + 1) * 0.4) ^ 1.5
	local j = sin(t * 13) * e
	local px = 0.02 + 0.02 * sin(t * 2.1)
	local py = r3[1] + 0.115 + 0.018 * sin(t * 2.6) + 0.012 * j
	local pz = r3[2] + 0.07 + 0.05 * e + k * 0.12
	local tug, lk = 0.035 * j, sin(t * 5.4) * (0.35 + 0.65 * e)
	local f = {
		R = { -0.13 + tug * 0.5, r3[1] + 0.36 + tug, r3[2] - 0.56 + 0.05 * e, 1.1 },
		L = { 0.15 + 0.05 * sin(t * 3.1), r2[1] + 0.30 + 0.10 * lk, r3[2] - 0.24 - 0.10 * max(0, -lk), 1.1 + 0.2 * lk },
	}
	local sy = r3[1] + 0.02
	local h2 = {
		L = { 0.29, r3[1] + 0.035, r3[2] + 0.03, 0.9, 0.9, -0.6 },
		R = { -0.12 + 0.03 * sin(t * 3.3), sy - 0.50 + 0.06 * j, pz + 0.50 + 0.05 * e, -0.6, 0.2, 0.3 },
	}
	return out(c, s, {
		p = { px, py, pz }, pitch = 1.95 + 0.10 * sin(t * 2.6 + 1) - 0.22 * e, yaw = 0.10 * sin(t * 2.3) + 0.05 * j,
		roll = 0.08 * sin(t * 1.9), f = f, h = h2, shrug = 0.1, splay = 0.3, kneeY = -1, grip = { L = true, R = false },
	})
end
return V
