--!nonstrict
-- 뼈대 공용(웹판 src/client/rig.js). 방향을 정해 주면 관절을 돌린다. 계산은 미터, 뼈에 적을 때만 스터드로 바꾼다.
-- 가져온 뼈가 어떤 방향으로 누워 있든, 한 뼈가 여러 메시에 나뉘어 있든 같은 결과가 나오도록 쉬는 자리를 재서 쓴다.
local S = require("./Space")
local K = require("@game/ReplicatedStorage/Shared/Units").K
local v3, ID = Vector3.new, CFrame.identity
local between, eul = S.between, S.eul
local cos, sin, sqrt, min, max, abs = math.cos, math.sin, math.sqrt, math.min, math.max, math.abs

local Rig = {}
Rig.__index = Rig

-- bones: Rigs.luau의 한 사람 치. scale: 파일에 이미 들어 있는 배율. models: 같은 뼈대로 움직이는 모델들
function Rig.new(models: { Model }, bones, scale: number?)
	local self = setmetatable({}, Rig)
	self.s = scale or 1
	self.models, self.b, self.order = models, {}, {}
	self.len, self.f, self.rp, self.rq = {}, 0, Vector3.zero, ID
	self.pos, self.rot, self.shown = Vector3.zero, ID, false
	for i, q in bones do
		local e = {
			n = q[1], rp = v3(q[3], q[4], q[5]), rq = S.quat(q[6], q[7], q[8], q[9]),
			d = ID, p = Vector3.zero, f = -1, par = if q[2] > 0 then self.order[q[2]] else nil,
		} :: any
		e.off = if e.par then e.rp - e.par.rp else e.rp
		self.order[i] = e
		if not self.b[e.n] then
			self.b[e.n] = e
		end
	end
	self.parts, self.rest0, self.cfs, self.links, self.mat = {}, {}, {}, {}, {}
	for _, m in models do
		for _, part in m:GetDescendants() do
			if part:IsA("MeshPart") then
				table.insert(self.parts, part)
				table.insert(self.rest0, part.CFrame)
				table.insert(self.cfs, part.CFrame)
				self:link(part, part.CFrame, nil)
			end
		end
	end
	return self
end
-- 가져온 뼈를 위에서부터 훑어 쉬는 자리와 부모를 적어 둔다
function Rig:link(inst: Instance, at: CFrame, par)
	for _, b in inst:GetChildren() do
		if b:IsA("Bone") then
			local rest = at * b.CFrame
			local l = { inst = b, e = self.b[b.Name], par = par, base = at, rest = rest.Rotation, own = b.CFrame, now = rest }
			table.insert(self.links, l)
			self:link(b, rest, l)
		end
	end
end
function Rig:begin(p: Vector3?, q: CFrame?)
	self.f += 1
	self.rp, self.rq = p or Vector3.zero, q or ID
end
-- 부모까지 계산해 두고 이 뼈의 자리와 돌림을 돌려준다
function Rig:get(n)
	local e = if type(n) == "string" then self.b[n] else n
	if e.f == self.f then
		return e
	end
	e.f = self.f
	local p = e.par
	if p then
		self:get(p)
		e.d = p.d
		e.p = p.d * e.off + p.p
	else
		e.d = self.rq
		e.p = self.rq * e.rp + self.rp
	end
	return e
end
function Rig:turn(n, q: CFrame) -- 캐릭터 공간에서 더 돌린다
	local e = self:get(n)
	e.d = q * e.d
	return e
end
function Rig:spin(n, x: number, y: number, z: number) -- 제 축으로 돌린다
	local e = self:get(n)
	e.d *= eul(x, y, z)
	return e
end
function Rig:rest(n: string, c: string)
	local a = self.len[n]
	if not a then
		a = {}
		self.len[n] = a
	end
	local r = a[c]
	if not r then
		local d = self.b[c].rp - self.b[n].rp
		r = { d = d.Unit, l = d.Magnitude }
		a[c] = r
	end
	return r
end
function Rig:aim(n: string, c: string, dir: Vector3)
	local e = self:get(n)
	if dir.Magnitude > 1e-9 then
		e.d = between(e.d * self:rest(n, c).d, dir.Unit) * e.d
	end
	return e
end
-- 두 마디 팔다리의 끝을 t에 둔다. pole: 팔꿈치·무릎이 향할 쪽
function Rig:ik(u: string, l: string, h: string, t: Vector3, pole: Vector3, k: number?)
	local e = self:get(u)
	local a, b = self:rest(u, l).l, self:rest(l, h).l
	local c = t - e.p
	local d, m = c.Magnitude, (a + b) * (k or 0.985)
	if d < 1e-4 then
		c, d = v3(0, -1, 0), 1e-3
	else
		c /= d
	end
	d = min(m, max(abs(a - b) + 0.02, d))
	local co = min(1, max(-1, (a * a + d * d - b * b) / (2 * a * d)))
	local si = sqrt(1 - co * co)
	local dv = pole - c * pole:Dot(c)
	if dv:Dot(dv) < 1e-6 then
		dv = v3(0, 0, 1) - c * c.Z
	end
	dv = dv.Unit
	local at = e.p
	self:aim(u, l, c * (a * co) + dv * (a * si))
	local f = self:get(l)
	self:aim(l, h, c * d + at - f.p)
	return d
end
-- 세상 자리(m). pos는 발밑, rot는 몸의 방향
function Rig:at(n: string): Vector3
	return self.pos + self.rot * (self:get(n).p * self.s)
end
function Rig:toLocal(p: Vector3): Vector3
	return self.rot:Inverse() * (p - self.pos) / self.s
end
function Rig:toWorld(p: Vector3): Vector3
	return self.pos + self.rot * (p * self.s)
end
function Rig:commit()
	if not self.shown then
		return
	end
	local k = K * self.s
	for _, l in self.links do
		local base = if l.par then l.par.now else l.base
		local e = l.e
		if e then
			if e.f ~= self.f then
				self:get(e)
			end
			l.now = (e.d + e.p * k) * l.rest
			l.inst.CFrame = base:Inverse() * l.now
		else
			l.now = base * l.own
		end
	end
	self:move()
end
function Rig:move()
	local root = self.rot + self.pos * K
	for i, r in self.rest0 do
		self.cfs[i] = root * r
	end
	workspace:BulkMoveTo(self.parts, self.cfs, Enum.BulkMoveMode.FireCFrameChanged)
end
function Rig:show(on: boolean, parent: Instance?)
	if self.shown == on then
		return
	end
	self.shown = on
	for _, m in self.models do
		m.Parent = if on then parent or workspace else nil
	end
end
-- 이름이 pat에 맞는 메시만 감추거나 보인다(1인칭의 머리)
function Rig:hide(pat: string, hidden: boolean)
	for _, p in self.parts do
		if string.find(p.Name, pat) then
			p.LocalTransparencyModifier = if hidden then 1 else 0
			p.CastShadow = not hidden
		end
	end
end

-- 머리카락, 옷자락 같은 매달린 것
local Spring = {}
Spring.__index = Spring
function Spring.new(rig, bones: { string }, len: number, stiff: number, damp: number, grav: number)
	local list = {}
	for _, n in bones do
		if rig.b[n] then
			table.insert(list, { n = n, p = nil, v = Vector3.zero })
		end
	end
	return setmetatable({ r = rig, b = list, L = len, k = stiff, d = damp, g = grav }, Spring)
end
function Spring:reset()
	for _, s in self.b do
		s.p = nil
	end
end
local DOWN = v3(0, -1, 0)
function Spring:step(dt: number, wind: Vector3?)
	dt = min(dt, 0.033)
	local L = self.L
	for _, s in self.b do
		local e = self.r:get(s.n)
		local dn = e.d * DOWN
		local t = dn * L + e.p
		if not s.p or (s.p - e.p):Dot(s.p - e.p) > 9 then
			s.p, s.v = t, Vector3.zero
		end
		local v = s.v + (t - s.p) * (self.k * dt) - v3(0, self.g * dt, 0)
		if wind then
			v += wind * dt
		end
		v *= math.exp(-self.d * dt)
		local a = s.p + v * dt - e.p
		a = if a.Magnitude > 1e-6 then a.Unit else dn
		s.v = v
		s.p = e.p + a * L
		e.d = between(dn, a) * e.d
	end
end
return { Rig = Rig, Spring = Spring, sin = sin, cos = cos }
