--!nonstrict
-- 칸칸다라(웹판 src/client/kk.js). 첫째 밤은 팔 여섯으로 줄과 나무를 타고, 둘째 밤은 뱀의 몸으로 미끄러진다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local S = require("../lib/Space")
local RigLib = require("../lib/Rig")
local clamp, lerp, damp, smooth, noise2, dist2 = M.clamp, M.lerp, M.damp, M.smooth, M.noise2, M.dist2
local eul, about, between = S.eul, S.about, S.between
local v3, sin, cos, pi, max, min, sqrt, atan2, exp = Vector3.new, math.sin, math.cos, math.pi, math.max, math.min, math.sqrt, math.atan2, math.exp
local X, Y, Z, ID = Vector3.xAxis, Vector3.yAxis, Vector3.zAxis, CFrame.identity
local ARMS = { { "L", 1, 1 }, { "R", -1, 1 }, { "L2", 1, 2 }, { "R2", -1, 2 }, { "L3", 1, 3 }, { "R3", -1, 3 } }
local FAST = { rush = true, chase = true, final = true, call = true, lunge = true }
local function n1(t: number, s: number): number
	return noise2(t, s * 7.31 + 3) * 2 - 1
end
local function flat(v: Vector3): Vector3
	return if v.Magnitude > 1e-6 then v.Unit else v
end

local KK = {}
KK.__index = KK
function KK.new(models: { Model }, bones, tailModel: Model?, tailBones, world)
	local r = RigLib.Rig.new(models, bones, 1)
	local self = setmetatable({ w = world, r = r, t = 0, hist = {}, tail = {}, org = Vector3.zero, h = 1.1, lean = 0, hy = 0, hp = 0, rnd = {} }, KK)
	-- 뱀 몸은 다른 파일이다. 허리(Pelvis)에 이어 붙인다
	if tailModel and tailBones then
		self.tr = RigLib.Rig.new({ tailModel }, tailBones, 1)
		while self.tr.b["Tail" .. #self.tail] do
			table.insert(self.tail, "Tail" .. #self.tail)
		end
	end
	local ph, per, sp = { 0, 0.37, 0.71, 0.18, 0.55, 0.86 }, { 0.95, 1.22, 0.82, 1.36, 1.05, 1.5 }, { 7.5, 6.2, 8.4, 5.6, 7.0, 5.0 }
	for i = 1, 6 do
		self.rnd[i] = { ph = ph[i], per = per[i], sp = sp[i], k = 1, next = 0.2 * (i - 1), init = false }
	end
	self.hair = RigLib.Spring.new(r, { "HairB", "HairL", "HairR" }, 0.42, 30, 3.2, 7)
	self.hem = RigLib.Spring.new(r, { "Hem0", "Hem1", "Hem2", "Hem3", "Hem4", "Hem5" }, 0.3, 26, 4, 6)
	self.Q, self.mode, self.trem, self.tilt, self.sl, self.cT = ID, 0, 0, 0, 0, 0
	return self
end
function KK:show(on: boolean, parent)
	self.r:show(on, parent)
	if self.tr then
		self.tr:show(on and self.mode == 2, parent)
	end
	self.folder = parent
end
function KK:at(n: string): Vector3
	return self.r:at(n)
end
function KK:reset(mode, x, z, yaw)
	self.mode = mode
	table.clear(self.hist)
	if mode == 2 then
		local fx, fz = sin(yaw), cos(yaw)
		for i = 0, 99 do
			local px, pz = x + fx * i * 0.15, z + fz * i * 0.15
			table.insert(self.hist, { px, self.w:ground(px, pz), pz })
		end
	end
	if self.tr then
		self.tr:show(self.r.shown and mode == 2, self.folder)
	end
	self.sm = nil
	self.hair:reset()
	self.hem:reset()
	for _, k in self.rnd do
		k.k, k.init, k.g2 = 1, false, nil
	end
	self.sl = 0
end
function KK:fingers(side, curl, spread, t, live)
	local r, sg = self.r, if string.sub(side, 1, 1) == "L" then 1 else -1
	for f = 0, 4 do
		for e = 0, 2 do
			local n = side .. "Finger" .. f .. (if e > 0 then tostring(e) else "")
			local b = r.b[n]
			if b then
				local w = curl * (if f > 0 then 0.55 else 0.25) + live * 0.22 * sin(t * (2.1 + f * 0.37) + f * 1.3 + sg + e * 0.8)
				local q = r:get(n)
				q.d = about(q.d * (b.rq * Z), -w * sg) * q.d
				if e == 0 and f > 0 then
					q.d = about(q.d * (b.rq * X), (f - 2.5) * spread * 0.16) * q.d
				end
			end
		end
	end
end
-- m: 보간된 괴물 상태, tgt: 바라볼 점(세상, m), o: { grab, ropes, eyes }
function KK:update(dt: number, m, tgt: Vector3, o)
	dt = min(dt, 0.05)
	self.t += dt
	if m.m ~= self.mode then
		self:reset(m.m, m.x, m.z, m.w)
	end
	self.org = v3(m.x, 0, m.z)
	self.r.pos = self.org
	if m.m == 1 and m.st ~= "cling" then
		self:n1(dt, m, tgt)
	else
		self:n2(dt, m, tgt, o or {})
	end
	self.pw = self.r:get("Pelvis").p + self.org
end
function KK:look(tgt: Vector3, dt, sp, mx, tilt)
	local r = self.r
	local h = r:get("Head")
	local d = tgt - self.org - h.p
	local L = if d.Magnitude > 0 then d.Magnitude else 1
	local f, u, s = h.d * Z, h.d * Y, h.d * X
	local y, p = atan2(d:Dot(s), d:Dot(f)), math.asin(clamp(d:Dot(u) / L, -1, 1))
	self.hy = damp(self.hy, clamp(y, -mx, mx), sp, dt)
	self.hp = damp(self.hp, clamp(p, -1, 1.1), sp, dt)
	self.tilt = damp(self.tilt, tilt, 1.6, dt)
	r:spin("Neck", -self.hp * 0.35, self.hy * 0.4, 0)
	r.b.Head.f = -1
	r:spin("Head", -self.hp * 0.65, self.hy * 0.6, self.tilt)
end
-- ── 첫째 밤 ──
function KK:n1(dt, m, tgt)
	local r, w, t = self.r, self.w, self.t
	local a0, a1, k, peek = m.a0, m.a1, m.k or 1, m.st == "peek"
	local p = v3(m.x, m.y, m.z)
	local tree = if a1[4] > 0 and k > 0.55 then a1 elseif a0[4] > 0 and k <= 0.55 then a0 else nil
	local gy = w:ground(m.x, m.z)
	local low = m.y - gy < 1.35
	local fence = math.abs(m.z - 22) < 1.3 and not low
	-- 몸의 방향: 머리 쪽 h, 가슴 쪽 f
	local mv = v3(a1[1] - a0[1], a1[2] - a0[2], a1[3] - a0[3])
	if mv:Dot(mv) < 0.01 then
		mv = v3(-sin(m.w), 0, -cos(m.w))
	end
	mv = mv.Unit
	local toP = flat(tgt - p)
	local h, f
	local px, pz = tgt.X - m.x, tgt.Z - m.z
	local PL = sqrt(px * px + pz * pz)
	PL = if PL > 0 then PL else 1
	px, pz = px / PL, pz / PL
	if peek then -- 나무 뒤에서 반쪽 얼굴만
		local sx, sz, e = -pz, px, smooth(0, 2.6, m.pt or 0)
		p = v3(p.X + sx * (a1[4] * 0.70 + e * 0.38) - px * (a1[4] + 0.28), gy + 1.30, p.Z + sz * (a1[4] * 0.70 + e * 0.38) - pz * (a1[4] + 0.28))
		h, f = v3(sx * 0.26 * e, 1, sz * 0.26 * e), v3(px, 0, pz)
	elseif tree then
		local nx, nz = toP.X, toP.Z
		local L = sqrt(nx * nx + nz * nz)
		L = if L > 0 then L else 1
		nx, nz = nx / L, nz / L
		local off = tree[4] + 0.30
		local on = smooth(0.55, 0.95, k) + (if k <= 0.55 then smooth(0.45, 0.05, k) else 0)
		p = v3(lerp(p.X, tree[1] + nx * off * 0.9 - nz * off * 0.25, on), p.Y, lerp(p.Z, tree[3] + nz * off * 0.9 + nx * off * 0.25, on))
		h = v3(0, 0.35, 0) + toP * 0.5 + mv * 0.5
		f = flat(v3(tree[1] - p.X, -0.25, tree[3] - p.Z)) * on - Y * (1 - on)
	elseif fence then
		h, f = mv * 0.7 + v3(0, 0.45, 0), v3(0, -1, 0.35)
	else
		h, f = v3(mv.X, mv.Y * 0.4 + (if low then 0.30 else 0.12), mv.Z), v3(mv.X * 0.25, -1, mv.Z * 0.25)
	end
	h = h.Unit
	f = f - h * f:Dot(h)
	f = if f.Magnitude > 1e-4 then f.Unit else flat(X - h * h.X)
	local jig = if low then 0.06 else 0.03
	local q0 = S.basis(h:Cross(f).Unit, h, f) * eul(n1(t * 3.1, 1) * jig, n1(t * 2.7, 2) * jig * 1.6, n1(t * 3.7, 3) * jig * 1.4)
	if not self.sm then
		self.sm, self.Q = p, q0
	end
	self.Q = self.Q:Lerp(q0, 1 - exp(-(if peek then 5 else 9) * dt))
	self.sm = self.sm:Lerp(p, 1 - exp(-14 * dt))
	local Q = self.Q
	local body = self.sm + v3(0, if low then 0.05 * sin(t * 13) else 0, 0) - self.org
	r:begin()
	local pv = r:get("Pelvis")
	pv.d = Q
	pv.p = body - Q * Y * 0.38 -- 어깨가 자리의 중심
	local br = sin(t * 2.2) * 0.02
	r:spin("Spine", (if low then 0.10 else 0) + br + n1(t * 1.9, 5) * 0.10, n1(t * 2.3, 6) * 0.16, n1(t * 2.0, 7) * 0.14)
	r:spin("Spine1", (if low then -0.16 else -0.05) - br, n1(t * 2.6, 8) * 0.15, n1(t * 2.4, 9) * 0.12)
	r:spin("Spine2", if low then -0.22 else -0.10, 0, n1(t * 2.9, 10) * 0.10)
	self:look(tgt, dt, if peek then 3 else 10, 1.5, if peek then 0.32 else 0.25 * n1(t * 0.8, 11))
	-- 손 여섯: 저마다 다른 박자로 잡을 곳을 바꾼다
	local qx, qy, qz = Q * X, Q * Y, Q * Z
	for i, A in ARMS do
		local sd, sg, row = A[1], A[2], A[3]
		local K = self.rnd[i]
		local ref = r:get(sd .. "UpperArm").p + self.org
		local R0 = r:rest(sd .. "UpperArm", sd .. "Forearm").l + r:rest(sd .. "Forearm", sd .. "Hand").l
		local function want(): Vector3
			local fo, ou = ({ 0.42, 0.10, -0.14 })[row], ({ 0.30, 0.42, 0.34 })[row]
			local g = ref + qx * (sg * ou) + qy * fo + qz * 0.28
			if not peek and m.v > 0.3 then
				g += mv * 0.26
			end
			local T1 = nil
			if peek then
				T1 = a1
			else
				for _, q in { a1, a0 } do
					if q[4] > 0 and dist2(q[1], q[3], ref.X, ref.Z) < q[4] + R0 * 0.95 then
						T1 = q
						break
					end
				end
			end
			if T1 then
				local an = atan2(g.Z - T1[3], g.X - T1[1])
				local gyy = g.Y
				if peek then
					local vis = if i % 2 == 1 then 1 else -0.9
					an = atan2(pz * 0.75 + px * vis, px * 0.75 - pz * vis)
					gyy = gy + ({ 1.62, 1.35, 1.18, 1.0, 0.82, 0.7 })[i]
				end
				K.sf = true
				return v3(T1[1] + cos(an) * (T1[4] + 0.02), gyy, T1[3] + sin(an) * (T1[4] + 0.02))
			end
			if math.abs(ref.Z - 22) < 0.95 and ref.Y - gy < 3.4 then
				local best = gy + 0.52
				for _, q in { gy + 1.24, gy + 1.98 } do
					if math.abs(q - g.Y) < math.abs(best - g.Y) then
						best = q
					end
				end
				K.sf = true
				return v3(g.X, best, 22)
			end
			local yy = w:ground(g.X, g.Z) + 0.035
			if ref.Y - yy < R0 * 1.05 then
				K.sf = true
				return v3(g.X, yy, g.Z)
			end
			K.sf = false
			return ref + mv * 0.55 + qx * (sg * (0.18 + 0.1 * (row - 1))) + v3(0, 0.12 - (row - 1) * 0.16 + 0.12 * sin(t * K.sp + (i - 1) * 2), 0)
		end
		if not K.init then
			K.init, K.k = true, 1
			K.g = want()
		end
		local dd = (K.g - ref).Magnitude
		K.next -= dt * (0.5 + m.v * 0.28)
		if K.k >= 1 and (dd > R0 * 0.97 or dd < R0 * 0.28 or (K.next <= 0 and m.v > 0.4) or not K.sf) then
			K.from, K.k, K.next = K.g, 0, K.per * 0.36
		end
		if K.k < 1 then
			local to = want()
			K.k = min(1, K.k + dt * K.sp * (if peek then 0.22 else 1))
			local e = K.k * K.k * (3 - 2 * K.k)
			K.g = K.from:Lerp(to, e) - qz * (sin(e * pi) * 0.16)
		end
		local pl = Q * v3(sg * ({ 0.9, 1, 0.8 })[row], ({ 0.5, 0.1, -0.3 })[row], -0.75)
		if low then
			pl += v3(0, 0.9, 0)
		end
		r:ik(sd .. "UpperArm", sd .. "Forearm", sd .. "Hand", K.g - self.org, pl)
		if K.sf then
			self:hand(sd, qz)
		end
		self:fingers(sd, if K.sf and K.k > 0.8 then 0.35 else -0.15, 1, t + i - 1, 0.7)
	end
	self.hair:step(dt)
	self.hem:step(dt)
	r:commit()
end
-- 손바닥을 닿는 면에 붙인다
function KK:hand(sd: string, n: Vector3)
	local r = self.r
	local H = r:get(sd .. "Hand")
	local a = H.d * (r.b[sd .. "Finger2"].rp - r.b[sd .. "Hand"].rp).Unit
	H.d = between(a, flat(a - n * (a:Dot(n) * 0.85))) * H.d
end
-- ── 둘째 밤(울타리에 매달릴 때는 첫째 밤에도 쓴다) ──
function KK:n2(dt, m, tgt, o)
	local r, w, t, st, H = self.r, self.w, self.t, m.st, self.hist
	local fx, fz, rx, rz = -sin(m.w), -cos(m.w), cos(m.w), -sin(m.w)
	local sx, sz = cos(m.w + pi), -sin(m.w + pi) -- 괴물의 왼쪽
	local fast, cl, held, sp = FAST[st] == true, st == "cling", m.h == 1 or m.h == true, m.v or 0
	-- 지나온 길: 좌우로 굽이치며 남긴다
	self.sl += sp * dt
	local am = 0.34 * smooth(0.3, 1.6, sp)
	local lat = sin(self.sl * 1.55) * am
	local bx, bz = m.x + rx * lat, m.z + rz * lat
	local gy, h0 = w:ground(bx, bz), H[1]
	if not h0 or dist2(bx, bz, h0[1], h0[3]) > 0.13 or math.abs(gy - h0[2]) > 0.2 then
		table.insert(H, 1, { bx, gy, bz })
		H[151] = nil
	end
	-- 상체 높이와 기울기
	local th, tl = 1.12 + 0.07 * sin(t * 0.9), 0.10
	if st == "search" then
		th, tl = 1.62 + 0.1 * sin(t * 0.7), -0.05
	elseif st == "suspicious" then
		th, tl = 1.32, 0.22
	elseif fast then
		th, tl = 0.74, 0.98
	elseif st == "scream" then
		th, tl = 1.95, -0.30
	elseif st == "grab" then
		th, tl = 1.02, 0.50
	elseif st == "drag" then
		th, tl = 0.82, -0.25
	elseif cl then
		th, tl = 0.84, 0.80
	end
	if held then
		th, tl = 1.45, -0.18
	end
	self.h = damp(self.h, th, if fast then 5 else 2.4, dt)
	self.lean = damp(self.lean, tl, if fast then 6 else 3, dt)
	self.trem = damp(self.trem, if held or st == "scream" then 1 else 0, 7, dt)
	local yk = if cl then max(0, sin(t * 11)) * (0.45 + 0.55 * sin(t * 1.7) ^ 2) else 0
	local tr = self.trem * 0.05
	local W = v3(bx + fx * 0.10 - m.x + n1(t * 17, 1) * tr, gy + self.h, bz + fz * 0.10 - m.z + n1(t * 19, 2) * tr)
	if cl then
		W += v3(0, 0, yk * 0.13 - 0.05)
		if self.cT == 0 and self.pw then
			local c = self.pw - self.org - W
			self.cO = v3(c.X, clamp(c.Y, -1, 1), c.Z)
		end
		self.cT += dt
		if self.cO then
			W += self.cO * exp(-11 * self.cT)
		end
	else
		self.cT = 0
	end
	local wv = cos(self.sl * 1.55) * am
	local roll, yawS = wv * 0.45, wv * -0.9
	self.Q = S.yaw(m.w + pi + yawS) * eul(self.lean * 0.55, 0, roll)
	r:begin()
	local pv = r:get("Pelvis")
	pv.d, pv.p = self.Q, W
	local br = sin(t * 1.7) * 0.025
	r:spin("Spine", self.lean * 0.2 + br + n1(t * 0.8, 5) * 0.05, n1(t * 0.7, 6) * 0.12 - yawS * 0.4, -roll * 0.5 + n1(t * 0.6, 7) * 0.06 + tr * n1(t * 21, 8) * 3)
	r:spin("Spine1", self.lean * 0.15 - br, n1(t * 0.9, 9) * 0.12 - yawS * 0.4, -roll * 0.6 + tr * n1(t * 23, 4) * 3)
	r:spin("Spine2", self.lean * 0.10, 0, n1(t * 0.55, 10) * 0.07)
	local sc = st == "scream"
	if o.eyes then
		r:spin("Neck", o.eyes[2] * -0.3, 0, 0)
		r:spin("Head", o.eyes[2] * -0.6, 0, 0)
	else
		self:look(if sc then tgt + v3(0, 3, 0) else tgt, dt, if fast then 7 else 2.2, 1.35,
			if held then 0.5 * n1(t * 6, 12) elseif st == "search" then 0.42 * sin(t * 0.8) else 0.22 * n1(t * 0.35, 13))
	end
	if self.tr and self.mode == 2 then
		self:body(m, W, bx, bz)
	end
	-- 팔 여섯
	local ch = r:get("Spine2").d
	local ap = if o.grab then o.grab - self.org else nil
	for i, A in ARMS do
		local sd, sg, row = A[1], A[2], A[3]
		local K, SH, j = self.rnd[i], r:get(sd .. "UpperArm").p, i - 1
		local tt = t * ({ 0.62, 0.51, 0.83, 0.71, 0.97, 0.58 })[i] + j * 2.1
		local curl, sprd, live = 0.1, 1, 1
		local pl = ch * v3(sg, -0.35, -0.55)
		local idle
		if row == 1 then
			idle = v3(sg * (0.24 + 0.10 * n1(tt, j)), -0.20 + 0.16 * n1(tt * 0.8, j + 9), 0.36 + 0.10 * n1(tt * 1.1, j + 5))
		elseif row == 2 then
			idle = v3(sg * (0.50 + 0.10 * n1(tt, j)), -0.22 + 0.22 * n1(tt * 0.7, j + 9), 0.20 + 0.22 * n1(tt * 0.9, j + 5))
		else
			idle = v3(sg * (0.26 + 0.08 * n1(tt, j)), -0.46 + 0.07 * n1(tt * 0.8, j + 9), 0.10 + 0.14 * n1(tt, j + 5))
		end
		local g = ch * idle + SH
		if not fast and row == 2 and st ~= "grab" and not held then -- 곁의 나무를 짚는다
			local T1, bd = nil, 1.05
			w:near(m.x, m.z, 2, function(q)
				if q.tree then
					local ex, ez = q.x - (SH.X + m.x), q.z - (SH.Z + m.z)
					local dd = sqrt(ex * ex + ez * ez) - q.r
					if dd < bd and (ex * rx + ez * rz) * -sg > 0 then
						bd, T1 = dd, q
					end
				end
			end)
			K.tr = damp(K.tr or 0, if T1 then 1 else 0, if T1 then 4 else 3, dt)
			if T1 then
				local an = atan2(SH.Z + m.z - T1.z - fz * 0.3, SH.X + m.x - T1.x - fx * 0.3)
				g = g:Lerp(v3(T1.x + cos(an) * (T1.r + 0.02) - m.x, SH.Y + 0.12 * sin(tt), T1.z + sin(an) * (T1.r + 0.02) - m.z), K.tr)
			end
		end
		K.cl = damp(K.cl or 0, if fast then smooth(0.5, 0.8, self.lean) else 0, 7, dt)
		if K.cl > 0.02 then -- 땅을 긁으며 기어 온다
			local cyc, du = ((self.sl / (K.per * 1.35)) + K.ph) % 1, 0.55
			local rc = ({ 0.80, 0.50, 0.28 })[row]
			local zz = if cyc < du then lerp(rc, rc - 0.62, cyc / du) else lerp(rc - 0.62, rc, smooth(0, 1, (cyc - du) / (1 - du)))
			local up = if cyc < du then 0 else sin((cyc - du) / (1 - du) * pi) * (0.22 + 0.05 * j)
			local out = sg * (0.18 + (row - 1) * 0.12)
			local ex, ez = SH.X + fx * zz + sx * out, SH.Z + fz * zz + sz * out
			g = g:Lerp(v3(ex, w:ground(ex + m.x, ez + m.z) + 0.04 + up, ez), K.cl)
			pl = pl:Lerp(v3(sx * sg * 0.8, 0.9, sz * sg * 0.8), K.cl)
			curl = lerp(curl, if cyc < du then 0.5 else -0.2, K.cl)
		end
		if st == "grab" and ap then
			K.gr = damp(K.gr or 0, 1, ({ 9, 7, 6, 10, 5, 8 })[i], dt)
			local wd = sg * ({ 0.03, 0.10, 0.16 })[row]
			g = g:Lerp(ap + v3(sx * wd, ({ 0.04, -0.16, -0.34 })[row] + 0.02 * sin(t * 9 + j), sz * wd), K.gr)
			curl = 0.55
		else
			K.gr = damp(K.gr or 0, 0, 5, dt)
		end
		if held then -- 제 얼굴과 몸을 붙들고 버틴다
			local e
			if row == 1 then
				local hd = r:get("Head")
				e = hd.d * v3(sg * 0.12, 0.10, 0.10) + hd.p
			else
				e = ch * v3(sg * ({ 0, 0.16, 0.10 })[row], ({ 0, 0.05, -0.18 })[row], 0.20) + r:get("Spine2").p
			end
			K.hd = damp(K.hd or 0, 1, 8, dt)
			g = g:Lerp(e + v3(n1(t * 14, j) * 0.03, n1(t * 15, j + 4) * 0.03, 0), K.hd)
			curl = 0.7
		else
			K.hd = damp(K.hd or 0, 0, 6, dt)
		end
		if sc then
			local e = ch * v3(sg * ({ 0.48, 0.62, 0.5 })[row], ({ 0.42, 0.06, -0.30 })[row], ({ 0.10, 0.22, 0.20 })[row]) + SH
			g = g:Lerp(e + v3(0, n1(t * 16, j) * 0.04, 0), smooth(0, 0.8, m.pt or 1))
			curl, sprd = -0.35, 1.8
		end
		if cl then -- 두 팔은 윗줄, 두 팔은 가운뎃줄을 쥐고, 두 팔은 틈으로 뻗는다
			local zf, gx = 22 - m.z, w:ground(m.x, 22)
			local rp = o.ropes or { gx + 0.52, gx + 1.24, gx + 1.98 }
			local e
			if row == 2 then
				local sw = sin(t * (2.3 + j * 0.31) + j * 2)
				e = v3(sg * (0.16 + 0.20 * sw) + clamp(tgt.X - m.x, -1, 1) * 0.22, lerp(rp[2], rp[3], 0.36 + 0.16 * sin(t * 1.7 + j)), zf + 0.34 + 0.22 * sin(t * (1.9 + j * 0.2) + j))
				curl, sprd, live = 0.15 + 0.5 * max(0, sw), 1.6, 1.6
			else
				e = v3(sg * (if row == 1 then 0.40 else 0.52), rp[if row == 1 then 3 else 2] + 0.02, zf - 0.03 + yk * 0.13)
				curl, live = 1.15, 0.1
			end
			g = g:Lerp(e, smooth(0, 0.3, self.cT))
		end
		local ga = g + self.org
		K.g2 = (K.g2 or ga):Lerp(ga, 1 - exp(-(if K.cl > 0.5 then 26 elseif K.gr > 0.3 then 12 else 7) * dt))
		if (K.g2 - ga).Magnitude > 1.2 then
			K.g2 = ga
		end
		r:ik(sd .. "UpperArm", sd .. "Forearm", sd .. "Hand", K.g2 - self.org, pl)
		if K.cl > 0.5 then
			self:hand(sd, Y)
		elseif cl and row ~= 2 then
			self:hand(sd, Z)
		end
		self:fingers(sd, curl, sprd, t * ({ 1, 0.8, 1.2, 0.9, 1.1, 0.7 })[i] + j * 1.7, live)
	end
	local wind = v3(-fx * sp * 1.6, 0, -fz * sp * 1.6)
	self.hair:step(dt, wind)
	self.hem:step(dt, wind)
	r:commit()
end
-- 꼬리: 허리 → 땅 → 지나온 길
function KK:body(m, W: Vector3, bx: number, bz: number)
	local H, T0, tr, t = self.hist, self.tail, self.tr, self.t
	local function rad(s)
		return 0.165 * min(1, 0.75 + s * 0.25) * (if s < 4 then 1 else max(0.12, 1 - (s - 4) / 8.2))
	end
	local pts = { v3(W.X, W.Y + 0.13, W.Z) }
	local back, dn, ci, acc = 0.55 + self.h * 0.35, self.Q * -Y, 1, 0
	while ci + 1 <= #H and acc < back do
		acc += dist2(H[ci][1], H[ci][3], H[ci + 1][1], H[ci + 1][3])
		ci += 1
	end
	local hc, nx = H[ci], H[min(#H, ci + 3)]
	local G0 = v3(hc[1] - m.x, hc[2] + rad(1.2), hc[3] - m.z)
	local dir = flat(v3(nx[1] - hc[1], nx[2] - hc[2], nx[3] - hc[3]))
	local P0 = pts[1]
	local c1, c2 = P0 + dn * (self.h * 0.62), G0 + dir * (-0.62 - self.h * 0.12)
	c2 = v3(c2.X, max(c2.Y, G0.Y - 0.02), c2.Z)
	for i = 1, 14 do
		local u = i / 14
		local v = 1 - u
		table.insert(pts, P0 * (v * v * v) + c1 * (3 * v * v * u) + c2 * (3 * v * u * u) + G0 * (u * u * u))
	end
	local L = 0
	for i = 2, #pts do
		L += (pts[i] - pts[i - 1]).Magnitude
	end
	for i = ci + 1, #H do
		L += 0.14
		table.insert(pts, v3(H[i][1] - m.x, H[i][2] + rad(L) * 0.88 + 0.012 * sin(L * 5 - t * 2), H[i][3] - m.z))
	end
	tr.pos = self.org
	tr:begin()
	local pv = tr:get("Pelvis")
	pv.d, pv.p = self.Q, W
	local pi_, cur = 1, pts[1]
	for i, name in T0 do
		local e = tr:get(name)
		if i == 1 then
			e.p = pts[1]
		end
		local need, from = 0.25, cur
		while pi_ + 1 <= #pts do
			local l = (cur - pts[pi_ + 1]).Magnitude
			if l >= need then
				cur = cur:Lerp(pts[pi_ + 1], need / (if l > 0 then l else 1))
				break
			end
			need -= l
			pi_ += 1
			cur = pts[pi_]
		end
		local d = cur - from
		if d:Dot(d) < 1e-6 then
			d = -Z
		end
		if T0[i + 1] then
			tr:aim(name, T0[i + 1], d)
		end
	end
	tr:commit()
end
-- 허리 아래의 점들(세상): 본 사람 판정에 쓴다
function KK:lower(n: number): { Vector3 }
	local o = {}
	if not self.tr then
		return o
	end
	for i = 0, n - 1 do
		local k = M.round2((1 + (i / (n - 1)) ^ 1.4 * 30) / 100) * 100
		o[i + 1] = self.tr:get("Tail" .. math.floor(min(#self.tail - 1, k) + 0.5)).p + self.org
	end
	return o
end
return KK
