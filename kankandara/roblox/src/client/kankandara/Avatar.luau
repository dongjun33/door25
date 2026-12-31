--!nonstrict
-- 사람이 맡은 자리의 몸: 그 사람의 로블록스 아바타(R15). Config.body = "avatar"일 때 쓴다. AI가 맡은 자리는 우리 모델 그대로다.
-- 자세 계산은 Human과 똑같이 하고(보이지 않는 뼈대), 몸통의 돌림과 손발의 자리를 아바타의 부위에 옮긴다.
-- 부위는 전부 고정(Anchored)하고 자리를 직접 정한다. 그래서 관절이 Motor6D든 AnimationConstraint든 똑같이 움직인다.
-- 아바타를 받아 오는 동안이나 받지 못했을 때는 우리 모델이 대신 나온다.
local ContentProvider, Players = game:GetService("ContentProvider"), game:GetService("Players")
local S = require("../lib/Space")
local K = require("@game/ReplicatedStorage/Shared/Units").K
local Human = require("./Human")
local v3, ID, abs, min, max, sqrt = Vector3.new, CFrame.identity, math.abs, math.min, math.max, math.sqrt
local EYE = 1.42 * K -- 몸의 크기를 정하는 높이. 머리를 줄이기 전의 머리 한가운데가 여기에 온다. 1인칭 화면의 눈높이(Game의 EY)와 같다
local HEAD = 0.272 * K -- 머리의 높이. 우리 소년 모델의 머리와 같다
local FLIP = S.yaw(math.pi) -- 아바타는 앞이 -z, 우리 뼈대는 앞이 +z
local TURN = { LowerTorso = "Bip01_Pelvis", UpperTorso = "Bip01_Spine2", Head = "Bip01_Head" }
local AT = { Bip01_Head = "Head", Bip01_R_Hand = "RightHand", Bip01_L_Hand = "LeftHand" }
local SIDES = { { "Left", "L", 1 }, { "Right", "R", -1 } }
local Avatar = setmetatable({}, { __index = Human })
Avatar.__index = Avatar

-- 관절의 이어진 차례와 가만히 선 자리를 잰다. 돌려주는 자리는 몸 공간(스터드, 앞이 +z, 바닥이 0)
local function measure(m: Model)
	local kids = {}
	for _, j in m:GetDescendants() do
		local a, b, c0, c1
		if j:IsA("Motor6D") and j.Part0 and j.Part1 then
			a, b, c0, c1 = j.Part0, j.Part1, j.C0, j.C1
		elseif j:IsA("AnimationConstraint") and j.Attachment0 and j.Attachment1 then
			a, b, c0, c1 = j.Attachment0.Parent, j.Attachment1.Parent, j.Attachment0.CFrame, j.Attachment1.CFrame
		end
		if a and b then
			kids[a] = kids[a] or {}
			table.insert(kids[a], { b, c0, c1 })
		end
	end
	local q = {}
	local function walk(a, at: CFrame)
		for _, l in kids[a] or {} do
			local b = l[1] :: BasePart
			if not q[b.Name] then
				local cf = at * l[2] * l[3]:Inverse()
				q[b.Name] = { part = b, par = a.Name, on = l[2].Position, off = l[3].Position, rot = cf.Rotation, pos = cf.Position, j = at * l[2].Position }
				walk(b, cf)
			end
		end
	end
	walk(m:FindFirstChild("HumanoidRootPart"), FLIP)
	return q
end
local NEED = { "LowerTorso", "UpperTorso", "Head", "LeftUpperArm", "LeftLowerArm", "LeftHand", "RightUpperArm", "RightLowerArm", "RightHand", "LeftUpperLeg", "LeftLowerLeg", "LeftFoot", "RightUpperLeg", "RightLowerLeg", "RightFoot" }
local function floorOf(q): number
	return min(q.LeftFoot.pos.Y - q.LeftFoot.part.Size.Y / 2, q.RightFoot.pos.Y - q.RightFoot.part.Size.Y / 2)
end
local function whole(q): boolean
	for _, n in NEED do
		if not q[n] then
			return false
		end
	end
	return true
end
-- ── 받아 오기 ── 한 번 받은 아바타는 판이 바뀌어도 다시 쓴다
local cache = {}
local function fetch(userId: number): Model
	-- 평소에 R6를 쓰는 사람도 R15로 만든다. 팔꿈치와 무릎이 있어야 넘고 기어오른다
	local d = Players:GetHumanoidDescriptionFromUserIdAsync(userId)
	local function build(): Model
		return Players:CreateHumanoidModelFromDescriptionAsync(d, Enum.HumanoidRigType.R15)
	end
	-- 로블록스 머리는 몸에 비해 크다. 한 번 만들어 재 보고, 소년 모델과 같은 크기가 되게 머리만 줄여 다시 만든다(머리카락과 모자도 함께 준다)
	local m = build()
	local q = measure(m)
	if whole(q) then
		-- 어른만 한 아바타도 아주 작은 아바타도 키는 같다. 규칙(보이는 높이, 넘는 높이)이 사람마다 달라지지 않게
		local fit = math.clamp(EYE / (q.Head.pos.Y - floorOf(q)), 0.4, 2.5)
		d.HeadScale *= math.clamp(HEAD / (q.Head.part.Size.Y * fit), 0.4, 1.6)
		m:Destroy()
		m = build()
		m:SetAttribute("fit", fit)
	end
	-- 머리나 옷이 덜 온 채로 나오지 않게 다 받을 때까지 기다린다(길어도 8초)
	local done, t = false, os.clock()
	task.spawn(function()
		pcall(ContentProvider.PreloadAsync, ContentProvider, { m })
		done = true
	end)
	while not done and os.clock() - t < 8 do
		task.wait(0.1)
	end
	return m
end
function Avatar.load(userId: number, f)
	local e = cache[userId]
	if e and e.m then
		if f then
			f(e.m)
		end
		return
	end
	if not e then
		e = { wait = {} }
		cache[userId] = e
		task.spawn(function()
			for n = 1, 3 do
				local ok, m = pcall(fetch, userId)
				if ok and m then
					for _, q in m:GetDescendants() do
						if q:IsA("LuaSourceContainer") or q:IsA("Animator") then
							q:Destroy()
						end
					end
					e.m = m
					break
				end
				task.wait(n * 2)
			end
			if not e.m then
				cache[userId] = nil -- 다음 판에 다시 받아 본다
				return
			end
			for _, g in e.wait do
				g(e.m)
			end
			e.wait = {}
		end)
	end
	if f then
		table.insert(e.wait, f)
	end
end
function Avatar:wear(src: Model)
	local m = src:Clone()
	local q = measure(m)
	if not whole(q) then
		return
	end
	m:ScaleTo(m:GetScale() * (m:GetAttribute("fit") or 1))
	q = measure(m)
	local fl = floorOf(q)
	for _, e in q do
		e.pos -= v3(0, fl, 0)
		e.j -= v3(0, fl, 0)
	end
	local hum = m:FindFirstChildOfClass("Humanoid")
	if hum then
		hum.DisplayDistanceType, hum.HealthDisplayType, hum.EvaluateStateMachine = Enum.HumanoidDisplayDistanceType.None, Enum.HumanoidHealthDisplayType.AlwaysOff, false
	end
	self.parts, self.cfs, self.from, self.top = {}, {}, {}, {}
	for _, p in m:GetDescendants() do
		if p:IsA("BasePart") then
			p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.Massless = true, false, false, false, true
			local e, w = q[p.Name], p:FindFirstChildOfClass("Weld")
			if e and e.part == p then
				table.insert(self.parts, p)
				table.insert(self.from, { p.Name, ID })
			elseif w and w.Part1 and q[w.Part1.Name] then -- 모자, 머리카락, 옷
				table.insert(self.parts, p)
				table.insert(self.from, { w.Part1.Name, w.C1 * w.C0:Inverse() })
			end
			if p.Name == "Head" or (w and w.Part1 and w.Part1.Name == "Head") then
				table.insert(self.top, p)
			end
		end
	end
	self.q, self.limb = q, {}
	for _, s in SIDES do
		for k, n in { Arm = { "UpperArm", "LowerArm", "Hand" }, Leg = { "UpperLeg", "LowerLeg", "Foot" } } do
			local a, b, c = q[s[1] .. n[1]].j, q[s[1] .. n[2]].j, q[s[1] .. n[3]].j
			self.limb[s[1] .. k] = { l1 = (b - a).Magnitude, l2 = (c - b).Magnitude, d1 = (b - a).Unit, d2 = (c - b).Unit }
		end
	end
	local low = q.LowerTorso
	self.hips = (q.LeftUpperLeg.j + q.RightUpperLeg.j) / 2
	self.hipOff = low.rot:Inverse() * (self.hips - low.pos)
	self.now, self.hc = {}, q.Head.pos
	-- 대신 나와 있던 우리 모델은 치운다
	for _, o in self.r.models do
		o:Destroy()
	end
	self.r.models, self.r.parts, self.r.rest0, self.r.cfs, self.r.links = {}, {}, {}, {}, {}
	self.hid, self.m, self.mode = nil, m, "avatar"
	m.Name = "Avatar"
	m.Parent = if self.r.shown then self.want else nil
end
-- stand: 아바타가 없을 때 대신 세울 우리 모델을 만드는 함수
function Avatar.new(userId: number, stand, bones, scale: number)
	local e = cache[userId]
	local self = setmetatable(Human.new(if e and e.m then {} else { stand() }, bones, scale), Avatar)
	Avatar.load(userId, function(m)
		if not self.gone then
			self:wear(m)
		end
	end)
	return self
end
function Avatar:show(on: boolean, parent)
	self.want = parent or workspace
	Human.show(self, on, parent)
	if self.m then
		local to = if on then self.want else nil
		if self.m.Parent ~= to then
			self.m.Parent = to
		end
	end
end
function Avatar:destroy()
	Human.destroy(self)
	if self.m then
		self.m:Destroy()
	end
end
function Avatar:at(n: string): Vector3
	local c = self.m and AT[n] and self.now[AT[n]]
	return if c then self.r.pos + self.r.rot * (c.Position / K) else self.r:at(n)
end
function Avatar:head(): Vector3
	return if self.m then self.hc / K - v3(0, 0.07, 0) else Human.head(self)
end
function Avatar:hideHead(on: boolean)
	if not self.m then
		return Human.hideHead(self, on)
	end
	if self.hid ~= on then
		self.hid = on
		for _, p in self.top do
			p.LocalTransparencyModifier = if on then 1 else 0
			p.CastShadow = not on
		end
	end
	return
end
function Avatar:torch(): Vector3?
	return if self.m then nil else Human.torch(self)
end
-- 두 마디의 끝을 t에 둔다. 돌려주는 값: 윗마디와 아랫마디의 돌림
local function bend(L, at: Vector3, D: CFrame, t: Vector3, pole: Vector3)
	local c = t - at
	local d = c.Magnitude
	c = if d < 1e-3 then v3(0, -1, 0) else c / d
	d = min((L.l1 + L.l2) * 0.995, max(abs(L.l1 - L.l2) + 0.05, d))
	local co = math.clamp((L.l1 * L.l1 + d * d - L.l2 * L.l2) / (2 * L.l1 * d), -1, 1)
	local side = pole - c * pole:Dot(c)
	side = if side.Magnitude > 1e-4 then side.Unit else v3(0, 0, 1)
	local e = c * (L.l1 * co) + side * (L.l1 * sqrt(1 - co * co))
	local d1 = S.between(D * L.d1, e.Unit) * D
	return d1, S.between(d1 * L.d2, (c * d - e).Unit) * d1
end
function Avatar:pose(dt: number, p)
	Human.pose(self, dt, p)
	if not self.m then
		return
	end
	local r, q, now, u = self.r, self.q, self.now, self.s * K
	local function hum(n: string): Vector3
		return r:get(n).p * u
	end
	local function put(n: string, D: CFrame)
		local e = q[n]
		local R = D * e.rot
		now[n] = R + (now[e.par] * e.on - R * e.off)
	end
	-- 몸통. 엉덩이의 높이는 다리 길이에 맞춰 줄이거나 늘인다
	local H = r.b.Bip01_Pelvis.rp.Y * u
	local rat = self.hips.Y / H
	local hp = r:get("Bip01_Pelvis")
	local P0 = hp.p * u
	local P = v3(P0.X, P0.Y * rat, P0.Z)
	local R0 = hp.d * q.LowerTorso.rot
	now.LowerTorso = R0 + (P - R0 * self.hipOff)
	put("UpperTorso", r:get(TURN.UpperTorso).d)
	put("Head", r:get(TURN.Head).d)
	self.hc = now.Head.Position
	for _, s in SIDES do
		local N, B, sg = s[1], "Bip01_" .. s[2], s[3]
		-- 다리: 발바닥이 사람 뼈대의 발바닥과 같은 높이에 온다
		local hip, knee, foot = hum(B .. "_Thigh"), hum(B .. "_Calf"), r:get(B .. "_Foot")
		local F = foot.p * u
		local wide = abs(q[N .. "UpperLeg"].j.X) - r.b[B .. "_Thigh"].rp.X * sg * u * rat
		local t = P + (F - P0) * rat + r:get("Bip01_Pelvis").d * v3(sg * wide, 0, 0)
		t = v3(t.X, F.Y - self.ank.Y * u + q[N .. "Foot"].j.Y, t.Z)
		local at = now.LowerTorso * q[N .. "UpperLeg"].on
		local D1, D2 = bend(self.limb[N .. "Leg"], at, hp.d, t, knee - (hip + F) / 2 + hp.d * v3(0, 0, 0.12))
		put(N .. "UpperLeg", D1)
		put(N .. "LowerLeg", D2)
		put(N .. "Foot", foot.d)
		-- 팔: 무엇을 잡을 때는 손의 자리를 그대로, 아니면 넓은 어깨만큼 벌린다
		local ch = r:get(TURN.UpperTorso).d
		local sh, el, hd = hum(B .. "_UpperArm"), hum(B .. "_Forearm"), hum(B .. "_Hand")
		at = now.UpperTorso * q[N .. "UpperArm"].on
		local g = hd
		if not (p.c or (p.reach and sg < 0)) then
			local w = min(1, abs((ch:Inverse() * (hd - sh)).X * sg + r.b[B .. "_UpperArm"].rp.X * sg * u) / (0.18 * u))
			local df = ch:Inverse() * (at - sh)
			g = hd + ch * v3(df.X * w, df.Y, df.Z)
		end
		D1, D2 = bend(self.limb[N .. "Arm"], at, ch, g, el - (sh + hd) / 2 + ch * v3(0, 0, -0.1))
		put(N .. "UpperArm", D1)
		put(N .. "LowerArm", D2)
		put(N .. "Hand", D2)
	end
	if not r.shown then
		return
	end
	local root = r.rot + r.pos * K
	for i, f in self.from do
		self.cfs[i] = root * now[f[1]] * f[2]
	end
	workspace:BulkMoveTo(self.parts, self.cfs, Enum.BulkMoveMode.FireCFrameChanged)
end
return Avatar
