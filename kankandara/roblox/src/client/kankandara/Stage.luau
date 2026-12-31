--!nonstrict
-- 무대(웹판 src/client/stage.js): 울타리와 방울, 사당, 상자, 표식, 산 입구, 흰 종이, 등불.
-- 움직이지 않는 것은 stage.glb에 세상 좌표로 묶여 있고, 움직이는 것만 여기서 다룬다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Units = require("@game/ReplicatedStorage/Shared/Units")
local Place = require("@game/ReplicatedStorage/Shared/kankandara/data/Place")
local A = require("../lib/Assets")
local S = require("../lib/Space")
local Glow = require("../lib/Glow")
local lerp, clamp, dist2 = M.lerp, M.clamp, M.dist2
local K, v3, sin, pi = Units.K, Vector3.new, math.sin, math.pi
local SEG = 3.82
local function sag(t, s)
	return -s * 4 * t * (1 - t)
end
local Stage = {}
Stage.__index = Stage
-- 상자 안 자리 i(1~6): 가로, 세로
function Stage.slotPos(i: number): (number, number)
	return if i % 2 == 0 then 0.135 else -0.135, ((i - 1) // 2 - 1) * 0.205
end
-- 막대가 d(0~7) 쪽을 보게 눕힌다
function Stage.dirRot(d: number): CFrame
	local a = d * pi / 4
	return S.between(Vector3.yAxis, v3(sin(a), 0, -math.cos(a)))
end
local slotPos, dirRot = Stage.slotPos, Stage.dirRot

function Stage.new(world)
	local self = setmetatable({ w = world, on = false, shakes = {}, t = 0, lidK = 0, places = {}, leadD = false }, Stage)
	local f = Instance.new("Folder")
	f.Name = "Stage"
	self.folder = f
	local map = world.map
	-- 고정된 것
	self.wob = {}
	for obj, list in A.byObj do
		if list[1].file == "stage" and string.sub(obj, 1, 4) ~= "axis" then
			local t = A.thing(obj, true)
			t:put(CFrame.identity, 1)
			t:show(f)
			if obj == "fence_climb" or string.sub(obj, 1, 5) == "ropes" then
				self.wob[obj] = t
			end
		end
	end
	for _, p in Place.place do
		local t = A.thing(p[1], true)
		t:put(Units.cf(p[2], p[3], p[4], p[5]), v3(p[6], p[7], p[8]))
		t:show(f)
	end
	-- 울타리의 밧줄 자리
	self.segs = {}
	local n = #map.fence
	for i, a in map.fence do
		local b = map.fence[i % n + 1]
		local p, q = a, b
		local dx, dz, cx, cz = b[1] - a[1], b[2] - a[2], map.center[1] - a[1], map.center[2] - a[2]
		if -dz * cx + dx * cz < 0 then
			p, q = b, a
		end
		local L = dist2(p[1], p[2], q[1], q[2])
		self.segs[i] = {
			p = p, q = q, ux = (q[1] - p[1]) / L, uz = (q[2] - p[2]) / L, y0 = world:ground(p[1], p[2]), y1 = world:ground(q[1], q[2]),
			x = (p[1] + q[1]) / 2, z = (p[2] + q[2]) / 2,
		}
	end
	-- 상자
	self.sy = world:ground(0, -32)
	self.root = A.node(nil)
	self.boxAt = CFrame.new(0, self.sy + 0.45, -32.9)
	local B = A.item(self.root, "box", self.boxAt)
	self.box = B
	self.lid = A.item(B, "boxlid", CFrame.new(0, 0.36, 0))
	for i, q in { { -0.36, -0.24 }, { 0.36, -0.24 }, { -0.36, 0.24 }, { 0.36, 0.24 } } do
		A.item(B, "jar", CFrame.new(q[1], 0.06, q[2]) * S.yaw((i - 1) * 1.7))
	end
	self.sticks, self.marks, self.hints, self.nine, self.loose = {}, {}, {}, {}, {}
	for i = 1, 6 do
		local x, z = slotPos(i)
		local s = A.item(B, "stick", CFrame.new(x, 0.078, z), 0.66)
		s.visible, s.red = false, s.things[1]:mat("redtip")
		self.sticks[i] = s
		local h = A.item(B, "stick", CFrame.new(x, 0.076, z), 0.66, false)
		h.visible = false
		for _, p in h.things[1].parts do
			p.Material, p.Color = Enum.Material.Neon, Color3.new(0.9, 0.12, 0.06)
			for _, c in p:GetChildren() do
				if c:IsA("SurfaceAppearance") then
					c:Destroy()
				end
			end
		end
		self.hints[i] = h
		-- 자리 표시: 얇은 원판
		local m = Instance.new("Part")
		m.Shape, m.Size, m.Material = Enum.PartType.Cylinder, v3(0.02, 0.148 * K, 0.148 * K), Enum.Material.Neon
		m.Anchored, m.CanCollide, m.CanQuery, m.CanTouch, m.CastShadow, m.Transparency = true, false, false, false, false, 1
		m.Name = "Mark" .. i
		m.Parent = f
		self.marks[i] = m
	end
	self.ghost = A.item(B, "stick", nil, 0.66, false)
	self.ghost.visible, self.ghostRot = false, CFrame.identity
	for i = 0, 2 do
		local s = A.item(B, "stick", CFrame.new((i - 1) * 0.16, 0.10, 0.02 + (i % 2) * 0.05) * dirRot((i * 3 + 1) % 8), 0.66)
		s.visible = false
		self.nine[i + 1] = s
	end
	for k = 1, 4 do
		local o = A.item(self.root, "stick", nil, 1.35)
		o.visible = false
		self.loose[k] = o
	end
	-- 트럭(에필로그)
	local tr = Place.truck
	self.truck = A.item(self.root, "truck", CFrame.new(tr[1], tr[2], tr[3]) * S.yaw(tr[4]))
	self.truck.visible = false
	-- 달아날 때 켜지는 등불
	local e = Place.exit
	self.exit = A.node(self.root)
	A.item(self.exit, "stake", CFrame.new(e.stake[1], e.stake[2], e.stake[3]), v3(e.stake[4], e.stake[5], e.stake[6]))
	self.exitLamp = A.item(self.exit, "chochin", CFrame.new(e.lamp[1], e.lamp[2], e.lamp[3]), e.lamp[4])
	self.exitP = v3(e.p[1], e.p[2], e.p[3])
	self.exit.visible = false
	self.halo = Glow.new(f, true)
	-- 둘째 밤의 흰 종이 길. 켤 때 만든다
	self.leadOn = false
	self.root:sync(f)
	self:step(0)
	return self
end
function Stage:show(on: boolean)
	if self.on ~= on then
		self.on = on
		self.folder.Parent = if on then workspace else nil
	end
end
-- 상자에서 일곱 자리로 이어지는 종이
function Stage:lead(on: boolean)
	if on == self.leadOn then
		return
	end
	self.leadOn = on
	if on and not self.leads then
		self.leads = {}
		self.leadRoot = Instance.new("Folder")
		self.leadRoot.Name = "Leads"
		for i, q in Place.leads do
			local t = A.thing("shide", false)
			t:show(self.leadRoot)
			self.leads[i] = { t = t, p = v3(q[1], q[2], q[3]), a = q[4], s = q[5], own = q[6], gy = q[7], f = 0 }
		end
		for _, q in Place.leadStakes do
			local t = A.thing("stake", false)
			t:put(Units.cf(q[1], q[2], q[3]), v3(1, q[4], 1))
			t:show(self.leadRoot)
		end
		self.leadD = true
	end
	if self.leadRoot then
		self.leadRoot.Parent = if on then self.folder else nil
	end
	for _, o in self.places do
		o.visible = on
	end
end
-- 자리 상태. lm: 표식마다 종류(0 막대, 1 무늬, 2 상자 조각) * 2 + 확인했는가
function Stage:setPlaces(lm, dt: number)
	if not lm or not self.leads then
		return
	end
	local k = ""
	for _, v in lm do
		k ..= v // 2
	end
	if k ~= self.plK then
		self.plK = k
		for _, o in self.places do
			o.visible = false
			o:sync(self.folder)
		end
		self.places = {}
		local n = 1
		for i, l in self.w.map.landmarks do
			local t = lm[i] // 2
			if t > 0 then
				local o = if t == 1 then self:plank(n) else self:broken()
				if t == 1 then
					n += 1
				end
				local a = math.atan2(-l.x, -31 - l.z)
				local r = l.r + (if t == 1 then 0.34 else 0.75)
				local x, z = l.x + sin(a) * r, l.z + math.cos(a) * r
				o.cf = CFrame.new(x, self.w:ground(x, z), z) * S.yaw(a)
				o:sync(self.folder)
				self.places[i] = o
			end
		end
		for _, q in self.leads do
			q.f = 0
		end
		self.leadD = true
	end
	for _, q in self.leads do
		local dn = q.own > 0 and lm[q.own] % 2 == 1
		if self.leadD or (dn and q.f < 1) then
			if dn then
				q.f = math.min(1, q.f + dt * 0.8)
			end
			local e = q.f * q.f
			q.t:put(
				Units.cf(q.p.X + sin(q.a) * e * 0.35, lerp(q.p.Y, q.gy + 0.05, e), q.p.Z + math.cos(q.a) * e * 0.35, q.a + e * 1.3) * CFrame.Angles(-1.52 * e, 0, 0),
				q.s
			)
		end
	end
	self.leadD = false
end
local function board(parent, cf: CFrame, size: Vector3)
	local n = A.node(parent, cf)
	local p = Instance.new("Part")
	p.Material, p.Color, p.Anchored = Enum.Material.WoodPlanks, Color3.fromRGB(74, 58, 42), true
	p.CanCollide, p.CanQuery, p.CanTouch = false, false, false
	local t = { at = nil :: Instance? }
	function t:put(at: CFrame, s: any)
		p.Size = size * K * (if type(s) == "number" then s else 1)
		p.CFrame = at
	end
	function t:show(at: Instance?)
		p.Parent = at
	end
	n:hold(t)
	return n
end
-- 다른 집의 무늬가 찍힌 판자. 무늬는 상자 옆면에 옅게 남은 것과 같은 다섯 가지다
function Stage:plank(n: number)
	local o = A.node(self.root)
	local sd = if n % 2 == 1 then 1 else -1
	local w = board(o, CFrame.new(0, 0.44, 0) * S.eul(-0.30, 0.12 * sd, 0.10 * sd), v3(0.74, 0.86, 0.05))
	local pic = A.image("brand" .. ({ 1, 3, 4, 2, 5 })[n % 5 + 1])
	if pic then
		local p = Instance.new("Part")
		p.Transparency, p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = 1, true, false, false, false, false
		p.Size = Vector3.new(0.62, 0.62, 0.01) * K
		local d = Instance.new("Decal")
		d.Face, d.Texture = Enum.NormalId.Back, pic
		d.Parent = p
		w:hold({
			put = function(_, at: CFrame)
				p.CFrame = at * CFrame.new(0, 0.05 * K, 0.026 * K)
			end,
			show = function(_, at: Instance?)
				p.Parent = at
			end,
		})
	end
	return o
end
-- 부서진 상자 조각
function Stage:broken()
	local o = A.node(self.root)
	A.item(o, "boxlid", CFrame.new(-0.1, 0.13, 0) * CFrame.Angles(0.42, 0.5, 0.30))
	A.item(o, "jar", CFrame.new(0.62, 0.09, 0.30) * CFrame.Angles(1.45, 0.4, 0.3))
	for _, q in { { 0.30, 0.05, 0.55, 0.7, 0.5 }, { -0.55, 0.04, 0.48, -0.5, 0.42 } } do
		board(o, CFrame.new(q[1], q[2], q[3]) * CFrame.Angles(0.12, q[4], 0.10), v3(q[5], 0.03, 0.13))
	end
	return o
end
-- (x, z) 가까이 있는 울타리의 밧줄 세 가닥: { 높이, z }
function Stage:ropeAt(x: number, z: number)
	local b, d = nil, 1e9
	for _, s in self.segs do
		local q = dist2(s.x, s.z, x, z)
		if q < d then
			d, b = q, s
		end
	end
	local t = clamp((x - b.p[1]) / (b.q[1] - b.p[1]))
	local o = {}
	for i, h in { 0.52, 1.24, 1.98 } do
		o[i] = { lerp(b.y0, b.y1, t) + h + sag(t, 0.09 + 0.03 * (i - 1)), lerp(b.p[2], b.q[2], t) + b.ux * (0.04 * h + 0.02) }
	end
	return o
end
-- 흔들림. 묶인 메시라 줄 하나만 흔들 수는 없어서, 가까운 묶음을 살짝 떤다
function Stage:shake(x: number, y: number, z: number, a: number)
	if #self.shakes >= 4 then
		table.remove(self.shakes, 1)
	end
	table.insert(self.shakes, { x = x, y = y, z = z, a = a, k = if a > 1 then 0.45 else 0.9 })
end
function Stage:step(dt: number)
	self.t += dt
	local t, best = self.t, {}
	for i = #self.shakes, 1, -1 do
		local s = self.shakes[i]
		s.a *= math.exp(-dt * s.k)
		if s.a < 0.03 then
			table.remove(self.shakes, i)
		else
			for obj in self.wob do
				local near = if obj == "fence_climb" then math.abs(s.z - 22) < 2 and math.abs(s.x) < 9 else s.z < 20
				if near then
					best[obj] = math.max(best[obj] or 0, s.a)
				end
			end
		end
	end
	for obj, th in self.wob do
		local a = best[obj] or 0
		if a > 0 or th.moved then
			th.moved = a > 0
			th:put(CFrame.new(v3(sin(t * 31) * 0.5 + sin(t * 47) * 0.5, sin(t * 39) * 0.5, sin(t * 27 + 1)) * (a * 0.022 * K)), 1)
		end
	end
end
-- 상자 상태. b: snapshot의 b
function Stage:setBox(b, dt: number)
	self.lidK = clamp(self.lidK + (if b.o == 1 then dt else -9) * 0.55)
	local k = self.lidK
	local e = k * k * (3 - 2 * k)
	self.lid.cf = CFrame.new(lerp(0, 0.78, e), lerp(0.36, 0.05, e * e) + sin(e * pi) * 0.12, lerp(0, 0.1, e)) * CFrame.Angles(0, 0, -1.25 * e)
	for i, v in b.s do
		local s = self.sticks[i]
		s.visible = v ~= 0
		if v ~= 0 then
			s.cf = CFrame.new(s.cf.Position) * dirRot(v - 1)
		end
	end
end
function Stage:setNine(n: number)
	for i, s in self.nine do
		s.visible = i <= n
	end
	self.nineN = n
	if n > 0 then
		self.lidK = 1
		for i, d in { 7, 1, 6, 2, 5, 3 } do
			local s = self.sticks[i]
			s.visible = true
			s.cf = CFrame.new(s.cf.Position) * dirRot(d)
		end
	end
end
function Stage:boxOnTruck(on: boolean)
	if on then
		self.truck:add(self.box)
		self.box.cf, self.box.s = CFrame.new(0, 0.83, 0.72), 0.95
		self.trk = true
	elseif self.trk then
		self.root:add(self.box)
		self.box.cf, self.box.s = self.boxAt, 1
		self.trk = false
	end
end
-- 자리 표시 원판. a: 진하기(0~1)
function Stage:mark(i: number, a: number, color: Color3)
	local m = self.marks[i]
	m.Transparency = 1 - a * 0.5
	if a > 0 then
		m.Color = color
		local x, z = slotPos(i)
		local at = self.box:point(v3(x, 0.066, z))
		m.CFrame = CFrame.new(at * K) * CFrame.Angles(0, 0, pi / 2)
	end
end
-- 움직이는 것들을 제자리에 놓는다. 바뀐 것이 많지 않아 매 화면 불러도 된다
function Stage:sync()
	self.root:sync(self.folder)
end
return Stage
