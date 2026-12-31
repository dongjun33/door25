--!nonstrict
-- 사람(웹판 src/client/human.js). 걷기·뛰기·서 있기는 동작 기록, 넘기·걸리기는 울타리에 손발을 맞춘 동작, 나머지는 계산이다.
-- pose에 주는 값: vx vz 속도, st 자세, lookY lookP 시선, talk 말하기, fear 두려움, light 손전등, hands {L,R} 손 자리,
-- reach 손 뻗을 곳(세상 자리), c 울타리 자리, pull 당겨진 정도, g(a,b) 발밑 땅 높이, fp 1인칭
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local S = require("../lib/Space")
local Rig = require("../lib/Rig").Rig
local Mocap = require("./Mocap")
local Vault = require("./Vault")
local clamp, lerp, damp, smooth = M.clamp, M.lerp, M.damp, M.smooth
local ax, eul, about = S.axis, S.eul, S.about
local v3, sin, cos, pi, max, min = Vector3.new, math.sin, math.cos, math.pi, math.max, math.min
local ID, ZERO = CFrame.identity, Vector3.zero

local Human = {}
Human.__index = Human
function Human.new(models: { Model }, bones, scale: number)
	local r = Rig.new(models, bones, scale)
	local self = setmetatable({ r = r, s = scale, k = {}, mode = "model" }, Human)
	self.ph, self.t, self.seed = math.random(), math.random() * 50, math.random() * 9
	self.lx, self.lz, self.talk, self.lkY, self.lkP, self.fear, self.light, self.blink, self.gl = 0, 0, 0, 0, 0, 0, 0, 2, 0
	self.leg = r:rest("Bip01_L_Thigh", "Bip01_L_Calf").l + r:rest("Bip01_L_Calf", "Bip01_L_Foot").l
	self.hip = r.b.Bip01_Pelvis.rp.Y
	self.ank = r.b.Bip01_L_Foot.rp
	self.torso = r.b.Bip01_L_UpperArm.rp.Y - self.hip
	self.mc = Mocap.new(r, self.leg, self.seed)
	return self
end
function Human:mix(k: string, on: boolean, dt: number, sp: number): number
	local v = damp(self.k[k] or 0, if on then 1 else 0, sp, dt)
	self.k[k] = v
	return v
end
function Human:place(pos: Vector3, yaw: number)
	self.r.pos, self.r.rot, self.yaw = pos, S.yaw(yaw), yaw
end
function Human:show(on: boolean, parent)
	self.r:show(on, parent)
end
function Human:destroy()
	self.gone = true
	self.r:show(false)
	for _, m in self.r.models do
		m:Destroy()
	end
end
function Human:at(n: string): Vector3
	return self.r:at(n)
end
-- 머리의 자리(제 몸 기준, m)
function Human:head(): Vector3
	return self.r:get("Bip01_Head").p * self.s
end
function Human:hideHead(on: boolean)
	if self.hid ~= on then
		self.hid = on
		self.r:hide("head", on)
		self.r:hide("hair", on)
		self.r:hide("spec", on)
	end
end
local SIDES = { { "L", 1, 0 }, { "R", -1, 0.5 } }
local ARMS = { { "L", 1, 0.5 }, { "R", -1, 0 } }

function Human:pose(dt: number, p)
	local r, s, mc = self.r, self.s, self.mc
	self.t += dt
	local t, H, st = self.t, self.hip, p.st or "free"
	self.lx, self.lz = damp(self.lx, (p.vx or 0) / s, 9, dt), damp(self.lz, (p.vz or 0) / s, 9, dt)
	local v = M.hypot(self.lx, self.lz)
	local run, go = smooth(2.4, 3.6, v), smooth(0.08, 0.5, v)
	local stride, duty = 0.62 + 0.42 * v, lerp(0.62, 0.37, run)
	self.ph = (self.ph + v * dt / stride) % 1
	local Sd = stride * duty
	local dx, dz = if v > 0.01 then self.lx / v else 0, if v > 0.01 then self.lz / v else 1
	self.fear = damp(self.fear, p.fear or 0, 3, dt)
	local fear = self.fear
	local br = sin(t * lerp(1.5, 4.5, fear)) * lerp(0.008, 0.016, fear)
	local sit, lie = self:mix("sit", st == "sit", dt, 20), self:mix("lie", st == "lie", dt, 20)
	local climb, snag = self:mix("climb", st == "climb", dt, 9), self:mix("snag", st == "snag", dt, 7)
	local grab, kneel = self:mix("grab", st == "grabbed", dt, 7), self:mix("kneel", st == "kneel", dt, 4)
	local fall, reach = self:mix("fall", st == "fall", dt, 3.2), self:mix("reach", p.reach ~= nil, dt, 4)
	self.light = damp(self.light, if p.light then 1 else 0, 8, dt)
	local lit = self.light
	-- 동작 기록을 얼마나 따를지. 앉기·넘기 같은 자세에서는 물러난다
	local mo = clamp(1 - max(sit, lie, climb, snag, kneel, fall, grab))
	mc:step(dt, v, go)
	local ow = 1 - mo
	local vp = nil
	if p.c and (climb > 0.01 or snag > 0.01) then
		vp = if snag > climb then Vault.snag(self, p, t) else Vault.vault(self, p)
		self.vl = vp
	end
	local vw, V = max(climb, snag), vp or self.vl
	-- 몸 중심
	local ph2 = self.ph * 6.283
	local bob = ow * go * (lerp(-0.016, -0.045, run) + lerp(0.014, 0.05, run) * cos(self.ph * pi * 4 + (if run > 0.5 then 2.2 else 0)))
	local root = v3(ow * go * 0.018 * sin(ph2) * (1 - run), bob - 0.035 * fear - 0.012 * go * ow, 0)
	local pitch = ow * (lerp(0, 0.10, go * (1 - run)) * 0.35 + run * 0.24) + fear * 0.07
	if mo > 0 then
		root += mc:pel(H) * mo
	end
	root -= v3(0, sit * (H - 0.20) + kneel * (H - 0.36) + fall * (H - 0.30), sit * 0.06)
	if V and vw > 0.001 then
		root = root:Lerp(v3(V.p[1], V.p[2] - H, V.p[3]), vw)
		pitch = lerp(pitch, V.pitch, vw)
	end
	pitch += fall * 0.65 + 0.12 * kneel - grab * 0.25
	if grab > 0 then
		root += v3(0, grab * (0.10 + 0.03 * sin(t * 11)), 0)
	end
	pitch += p.lean or 0
	local q = ID
	if lie > 0.02 then
		q = eul(-pi / 2 * lie, 0, 0)
		root = v3(root.X, lerp(root.Y, 0.10, lie), lerp(root.Z, H, lie))
	end
	-- 비탈: 발이 닿는 곳의 땅 높이만큼 몸을 낮춘다
	local gd = if p.g and lie < 0.01 and vw < 0.5 then p.g else nil
	local gs = 0
	if gd then
		local f, b = gd(0, 0.22), gd(0, -0.22)
		gs = clamp((f - b) / 0.44, -0.6, 0.6)
		self.gl = damp(self.gl, clamp(min(f, b, 0), -0.25, 0) * 0.8, 10, dt)
		root += v3(0, self.gl * (1 - vw), 0)
	end
	r:begin(root, q)
	local hp = r:get("Bip01_Pelvis")
	hp.p = q * v3(0, H, 0) + root
	local function base(b, w)
		if w > 0 then
			mc:base(b, w)
		end
	end
	base("Pelvis", mo)
	local wy, wr = if V then vw * V.yaw else 0, if V then vw * V.roll else 0
	r:turn("Bip01_Pelvis", ax(0, 0, 1, wr) * ax(0, 1, 0, ow * go * 0.10 * sin(ph2) * dz + wy) * ax(1, 0, 0, pitch * 0.35))
	local tw = ow * go * lerp(0.10, 0.2, run) * sin(ph2) * dz
	local sway = sin(t * 0.6 + self.seed) * 0.02 * (1 - go) * ow
	local hunch = fear * 0.22 + (p.hunch or 0) + sit * 0.05
	base("Spine", mo)
	r:turn("Bip01_Spine", ax(1, 0, 0, pitch * 0.3 + hunch * 0.3 + br * 0.4))
	base("Spine1", mo)
	r:turn("Bip01_Spine1", ax(1, 0, 0, pitch * 0.25 + hunch * 0.35 + br) * ax(0, 1, 0, -tw))
	base("Spine2", mo)
	r:turn("Bip01_Spine2", ax(1, 0, 0, pitch * 0.1 + hunch * 0.35 + br * 1.5) * ax(0, 1, 0, -tw + sway))
	-- 머리와 시선
	self.lkY = damp(self.lkY, clamp(p.lookY or 0, -1.15, 1.15), 6, dt)
	self.lkP = damp(self.lkP, clamp(p.lookP or 0, -0.7, 0.8), 6, dt)
	local ly = self.lkY + sin(t * 0.37 + self.seed * 3) * 0.08 * (1 - (p.still or 0))
	local lp = self.lkP + sin(t * 0.29 + self.seed) * 0.04
	local up = -pitch * 0.8 - hunch * 0.75 + 0.35 * lie
	base("Neck", mo * 0.7)
	r:turn("Bip01_Neck", eul(up * 0.5 - lp * 0.4, ly * 0.35, 0))
	base("Head", mo * 0.7)
	r:turn("Bip01_Head", eul(up * 0.5 - lp * 0.6, ly * 0.65, sin(t * 0.43 + self.seed) * 0.03 + (p.tilt or 0)))
	self.talk = damp(self.talk, if p.talk then (0.5 + 0.5 * sin(t * 17 + sin(t * 7.3) * 2)) * (0.6 + 0.4 * sin(t * 5.1)) else 0, 20, dt)
	if r.b.Bip01_MJaw then
		r:turn("Bip01_MJaw", ax(1, 0, 0, self.talk * 0.20 + fear * 0.06 + (p.jaw or 0)))
	end
	self.blink -= dt
	if self.blink < -0.14 then
		self.blink = 1.5 + math.random() * 4
	end
	local bk = if p.closed then 1 elseif self.blink < 0 then sin(clamp(-self.blink / 0.14) * pi) else 0
	for _, e in { "Bip01_LEyeBlinkTop", "Bip01_REyeBlinkTop" } do
		if r.b[e] and bk > 0 then
			r:turn(e, about(r:get("Bip01_Head").d * Vector3.xAxis, bk * 0.62))
		end
	end
	-- 다리
	for _, leg in SIDES do
		local side, sg, o = leg[1], leg[2], leg[3]
		local Th, Ca, Ft, Toe = "Bip01_" .. side .. "_Thigh", "Bip01_" .. side .. "_Calf", "Bip01_" .. side .. "_Foot", "Bip01_" .. side .. "_Toe0"
		base(side .. "_Thigh", mo)
		local th, a, p0 = r:get(Th), self.ank, (self.ph + o) % 1
		local fx, fy, fz, fp = a.X * sg * (1 - run * 0.5), a.Y, a.Z, 0
		if go > 0.01 then
			local z, y = 0, 0
			if p0 < duty then
				local k = p0 / duty
				z = Sd * (0.5 - k)
				fp = if k < 0.15 then -0.28 * (1 - k / 0.15) elseif k > 0.62 then 0.75 * ((k - 0.62) / 0.38) else 0
				y = if k > 0.62 then 0.07 * ((k - 0.62) / 0.38) else 0
			else
				local k = (p0 - duty) / (1 - duty)
				z = Sd * (-0.5 + k * k * (3 - 2 * k))
				y = lerp(0.07, 0, k) + lerp(0.07, 0.24, run) * sin(pi * k) * (1 - k * 0.3)
				fp = lerp(0.75, -0.28, k)
			end
			fx += dx * z * go
			fz += dz * z * go
			fy += y * go
			fp *= go
		else
			fz += sg * 0.03
		end
		local tg, pole = v3(fx, fy, fz), v3(sg * 0.12, 0, 1)
		if mo > 0 then
			local foot, pl = mc:leg(side, th)
			tg, pole = tg:Lerp(foot, mo), pole:Lerp(pl, mo)
			fp *= ow
		end
		if gd then
			tg += v3(0, clamp(gd(tg.X, tg.Z), -0.3, 0.3) * (1 - vw), 0)
		end
		if sit > 0.01 then
			tg = tg:Lerp(v3(sg * 0.075, 0.055, -0.20), sit)
			pole = v3(sg * 0.06, 0.55 * sit, 1)
			fp = lerp(fp, 1.35, sit)
		end
		if kneel > 0.01 then
			tg = tg:Lerp(if sg > 0 then v3(0.1, 0.08, 0.26) else v3(-0.1, 0.1, -0.34), kneel)
			fp = lerp(fp, if sg > 0 then 0 else 0.9, kneel)
		end
		if fall > 0.01 then
			tg = tg:Lerp(v3(sg * 0.12, 0.09, -0.36 - sg * 0.06), fall)
			fp = lerp(fp, 1.2, fall)
		end
		if V and vw > 0.01 then
			local f = V.f[side]
			tg = tg:Lerp(v3(f[1], f[2], f[3]), vw)
			pole = pole:Lerp(v3(sg * V.splay, V.kneeY, 1), vw)
			fp = lerp(fp, f[4] or 0, vw)
		end
		if grab > 0.01 then
			local c = sin(t * 13 + sg * 1.7)
			tg = tg:Lerp(v3(sg * 0.12, 0.16 + max(0, c) * 0.12, 0.12 + c * 0.12), grab)
		end
		if lie > 0.01 then
			tg = tg:Lerp(v3(sg * 0.1, 0.06, hp.p.Z - self.leg * 0.985), lie)
			pole = v3(sg * 0.15, 1, 0)
			fp = lerp(fp, 0.7, lie)
		end
		r:ik(Th, Ca, Ft, tg, pole, 0.995)
		local f = r:get(Ft)
		f.d = ax(1, 0, 0, fp) * q
		if mo > 0 then
			f.d = f.d:Lerp(mc:abs(side .. "_Foot"), mo)
		end
		if gd and gs ~= 0 then
			f.d = ax(1, 0, 0, -math.atan(gs) * (1 - vw) * (1 - go * 0.4)) * f.d
		end
		if r.b[Toe] then
			if mo > 0.5 then
				mc:base(side .. "_Toe0", mo)
			elseif fp > 0.3 and sit < 0.01 and lie < 0.01 then
				r:turn(Toe, ax(1, 0, 0, -min(0.8, fp) * 0.8))
			end
		end
	end
	-- 팔
	local ch = r:get("Bip01_Spine2").d
	for _, arm in ARMS do
		local side, sg, o = arm[1], arm[2], arm[3]
		local pre = "Bip01_" .. side
		local U, F, Hd = pre .. "_UpperArm", pre .. "_Forearm", pre .. "_Hand"
		base(side .. "_Clavicle", mo)
		r:turn(pre .. "_Clavicle", ax(0, 0, 1, sg * (fear * 0.10 + (if V then vw * (V.shrug or 0) else 0))))
		base(side .. "_UpperArm", mo)
		local ov = 0
		local sw = sin((self.ph + o) * 6.283) * dz * go
		local a = sw * lerp(0.42, 0.85, run) + 0.03
		local el = lerp(0.18 + 0.18 * go, 1.55, run) + max(0, sw) * 0.25
		local u = ch * v3(sg * (0.20 + run * 0.04), -cos(a), sin(a))
		local f = ch * v3(sg * (0.10 - run * 0.35), -cos(a + el), sin(a + el))
		local Sh = r:get(U).p
		local tg = Sh + u.Unit * r:rest(U, F).l + f.Unit * r:rest(F, Hd).l
		local pole = ch * v3(sg * 0.45, -0.55, -0.75)
		if mo > 0 then
			local hand, pl = mc:arm(side, r:get(U))
			tg, pole = tg:Lerp(hand, mo), pole:Lerp(pl, mo)
		end
		local function go2(w, x, y, z, px, py, pz)
			if w < 0.005 then
				return
			end
			ov = max(ov, w)
			tg = tg:Lerp(v3(x, y, z), w)
			pole = pole:Lerp(v3(px, py, pz), w)
		end
		local hy = Sh.Y
		if fear > 0.02 and run == 0 then
			go2(fear * 0.55 * (1 - go * 0.8) * (1 - reach), sg * 0.09 + sin(t * 9 + sg) * 0.004, hy - 0.10, Sh.Z + 0.20, sg * 0.6, -1, -0.2)
		end
		if lit > 0.01 and sg < 0 and climb < 0.5 then
			go2(lit * (1 - run * 0.35), -0.15, hy - (if p.fp then 0.185 else 0.235) + self.lkP * 0.1, Sh.Z + (if p.fp then 0.36 else 0.33), -0.55, -1, -0.35)
		end
		if V and vw > 0.01 then
			local h = V.h[side]
			go2(vw, h[1], h[2], h[3], sg * h[4], h[5], h[6])
		end
		if grab > 0.01 then
			local c = sin(t * 11 + sg)
			if p.fp then
				if sg < 0 then
					go2(grab, -0.13 + c * 0.012, hy + 0.02 + c * 0.02, Sh.Z + 0.46, sg, -0.9, 0)
				else
					go2(grab, 0.20, hy - 0.10 + c * 0.03, Sh.Z + 0.36, sg, -0.9, 0)
				end
			elseif sg < 0 then
				go2(grab, -0.22, hy + 0.28, Sh.Z + 0.22, sg, -0.6, 0)
			else
				go2(grab, 0.1, hy + 0.1, Sh.Z + 0.16, sg, -0.6, 0)
			end
		end
		if sit > 0.01 and not p.hands then
			go2(sit * (1 - fear), sg * 0.085, 0.30, 0.24, sg * 0.8, 0.1, -0.5)
		end
		if kneel > 0.01 then
			go2(kneel * 0.8, sg * 0.2, hy - 0.32, Sh.Z + 0.24, sg, -0.4, -0.3)
		end
		if fall > 0.01 then
			go2(fall, sg * 0.16, 0.05, Sh.Z + 0.10, sg, 0.2, -0.5)
		end
		if lie > 0.01 then
			go2(lie, sg * 0.24, if sg < 0 then 0.16 else 0.06, Sh.Z - (if sg < 0 then 0.28 else 0.36), sg, 0.3, 0)
		end
		local cu = p.hands and p.hands[side]
		local hk = self:mix("h" .. side, cu ~= nil, dt, 5)
		if cu then
			go2(hk, cu[1], cu[2], cu[3], sg * 0.8, -0.7, -0.2)
		end
		if p.reach and sg < 0 then
			local l = r:toLocal(p.reach)
			if st ~= "snag" then
				local d = l - Sh
				l -= d * min(0.6, 0.065 / max(0.1, d.Magnitude))
			end
			go2(reach, l.X, l.Y, l.Z, sg * 0.6, -1, -0.2)
		end
		r:ik(U, F, Hd, tg, pole)
		local free = mo * clamp(1 - ov * 1.6)
		if free > 0.01 then
			local fe = r:get(F)
			fe.d = fe.d:Lerp(mc:abs(side .. "_Forearm", ch), free)
			local he = r:get(Hd)
			he.d = he.d:Lerp(mc:abs(side .. "_Hand", ch), free)
			for i = 0, 4 do
				mc:base(side .. "_Finger" .. i, free)
				mc:base(side .. "_Finger" .. i .. "1", free)
			end
		end
		-- 쥔 손
		local armF = r:get(F).d
		local gh = p.reach ~= nil and sg < 0 and reach > 0.5
		if gh or (V and vw > 0.3 and V.grip[side]) then
			local x = armF * (ax(0, 1, 0, -sg * 1.2) * Vector3.zAxis)
			for i = 1, 4 do
				local b = pre .. "_Finger" .. i
				if r.b[b] then
					r:turn(b, about(x, sg * (if gh then -0.75 else -0.5)))
					if gh and r.b[b .. "1"] then
						r:turn(b .. "1", about(x, sg * -0.7))
					end
				end
			end
		end
		if lit > 0.3 and sg < 0 then
			self:gripTorch(Hd, min(1, lit))
		end
	end
	r:commit()
end
-- 손전등은 손바닥을 비스듬히 가로질러 쥔다: 손목을 숙이고 손가락으로 감는다
function Human:gripTorch(Hd: string, k: number)
	local r = self.r
	local b, H = r.b, r.b[Hd]
	local f1, f2, f4 = b.Bip01_R_Finger1, b.Bip01_R_Finger2, b.Bip01_R_Finger4
	if not f1 or not f4 then
		return
	end
	local g = self.gr
	if not g then
		local f = (f2.rp - H.rp).Unit
		local a = f1.rp - f4.rp
		a = (a - f * a:Dot(f)).Unit
		local n = a:Cross(f).Unit
		if n.Y > 0 then
			n = -n
		end
		local t = (a * 0.62 + f * 0.785).Unit
		g = { f = f, a = a, n = n, L = (f2.rp - H.rp).Magnitude, m = S.basis(t, n, t:Cross(n)):Inverse(), sn = if f:Cross(n):Dot(a) > 0 then 1 else -1 }
		self.gr = g
	end
	local D = v3(0.05, -0.10 + self.lkP * 0.8, 1).Unit
	local n = v3(0.86, -0.50, 0)
	n = (n - D * n:Dot(D)).Unit
	local h = r:get(Hd)
	h.d = h.d:Lerp(S.basis(D, n, D:Cross(n)) * g.m, k)
	local c, sn = h.d * g.a, g.sn
	for i = 1, 4 do
		local name = "Bip01_R_Finger" .. i
		r:turn(name, about(c, sn * 1.15 * k))
		if b[name .. "1"] then
			r:turn(name .. "1", about(c, sn * 1.35 * k))
		end
	end
	local fd = h.d * g.f
	if b.Bip01_R_Finger0 then
		r:turn("Bip01_R_Finger0", about(fd, 0.35 * k * sn))
	end
	self.gp, self.gk = h.p + fd * (g.L * 0.86) + h.d * g.n * 0.030, self.t
end
-- 손전등을 쥔 자리(세상). 안 쥐고 있으면 nil
function Human:torch(): Vector3?
	return if self.gp and self.gk == self.t then self.r:toWorld(self.gp) else nil
end
Human.ZERO = ZERO
return Human
