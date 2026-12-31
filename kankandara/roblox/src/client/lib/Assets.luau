--!nonstrict
-- 가져온 모델을 이름으로 찾아 놓는다. 자리와 크기는 Models.luau의 값(스터드)이 기준이다.
-- 자료는 ReplicatedStorage.Assets.<에피소드> 안의 models / sounds / images 폴더에 있다(설치 스크립트가 만든다).
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Models = require("@game/ReplicatedStorage/Shared/kankandara/data/Models")
local Units = require("@game/ReplicatedStorage/Shared/Units")
local K = Units.K
local A = {}
local root = ReplicatedStorage:FindFirstChild("Assets")
root = root and root:FindFirstChild("kankandara")
A.missing = {} :: { [string]: boolean }
local function folder(n: string): Instance?
	return root and root:FindFirstChild(n)
end
local byObj, found = {}, {}
for key, m in Models do
	byObj[m.obj] = byObj[m.obj] or {}
	table.insert(byObj[m.obj], { key = key, file = m.file, mat = m.mat, c = Vector3.new(unpack(m.center)), s = Vector3.new(unpack(m.size)), tri = m.tri })
end
for _, l in byObj do
	table.sort(l, function(a, b)
		return a.key < b.key
	end)
end
A.byObj = byObj
local function template(e): BasePart
	local t = found[e.key]
	if t then
		return t
	end
	local dir = folder("models")
	dir = dir and dir:FindFirstChild(e.file)
	t = dir and dir:FindFirstChild(e.key, true)
	if not t then
		A.missing[e.key] = true
		-- 모델을 아직 넣지 않았어도 자리는 보이게 회색 덩어리로 대신한다
		t = Instance.new("Part")
		t.Name, t.Color, t.Material = e.key, Color3.fromRGB(70, 74, 82), Enum.Material.SmoothPlastic
		t.Transparency = if e.mat == "leaf" or e.mat == "grass" or e.mat == "fern" or e.mat == "ground_path" then 1 else 0
	end
	found[e.key] = t
	return t
end
local function copy(e, shadow: boolean): BasePart
	local p = template(e):Clone()
	p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery, p.Massless = true, false, false, false, true
	p.CastShadow = shadow
	return p
end

-- 재질마다 나뉜 한 물건
local Thing = {}
Thing.__index = Thing
function Thing:put(cf: CFrame, s: any) -- cf는 스터드, s는 숫자 하나 또는 축마다의 배율
	local v = if type(s) == "number" then Vector3.one * s else s or Vector3.one
	local turns = self.turns
	if v ~= self.v then
		self.v = v
		for i, e in self.list do
			local s2, t = e.s * v, turns[i]
			if t then
				s2 = t:Inverse() * s2
				s2 = Vector3.new(math.abs(s2.X), math.abs(s2.Y), math.abs(s2.Z))
			end
			self.parts[i].Size = s2
		end
	end
	self.cf = cf
	for i, e in self.list do
		local at = cf * CFrame.new(e.c * v)
		self.parts[i].CFrame = if turns[i] then at * turns[i] else at
	end
end
function Thing:show(parent: Instance?)
	if self.at == parent then
		return
	end
	self.at = parent
	for _, p in self.parts do
		p.Parent = parent
	end
end
function Thing:mat(name: string): BasePart?
	for i, e in self.list do
		if e.mat == name then
			return self.parts[i]
		end
	end
	return nil
end
function A.thing(obj: string, shadow: boolean?)
	local list = byObj[obj]
	assert(list, "모델 이름이 없다: " .. obj)
	local parts, turns = {}, {}
	for i, e in list do
		parts[i] = copy(e, shadow ~= false)
		turns[i] = parts[i]:GetAttribute("Turn") -- 돌아간 채 들어온 메시를 바로 세우는 값(설치 스크립트가 적는다)
	end
	return setmetatable({ obj = obj, list = list, parts = parts, turns = turns, v = nil, cf = nil, at = nil }, Thing)
end
-- 뼈가 있는 모델(Model 하나)
function A.rigged(file: string): Model
	local dir = folder("models")
	local t = dir and dir:FindFirstChild(file)
	local m
	if t then
		m = t:Clone()
	else
		A.missing[file] = true
		m = Instance.new("Model")
		for _, e in byObj[file] or {} do
			local p = Instance.new("Part")
			p.Name, p.Size, p.CFrame, p.Color = e.key, e.s, CFrame.new(e.c), Color3.fromRGB(96, 88, 80)
			p.Parent = m
		end
	end
	for _, p in m:GetDescendants() do
		if p:IsA("BasePart") then
			p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
		end
	end
	return m
end
function A.sound(name: string): Sound?
	local dir = folder("sounds")
	return (dir and dir:FindFirstChild(name)) :: Sound?
end
function A.image(name: string): string?
	local dir = folder("images")
	local d = dir and dir:FindFirstChild(name)
	return if d and (d:IsA("Decal") or d:IsA("Texture")) and d.Texture ~= "" then d.Texture else nil
end

-- 미리 받아 둘 것들의 목록
function A.all(files: { string }): { Instance }
	local l, dir = {}, folder("models")
	for _, f in files do
		table.insert(l, dir and dir:FindFirstChild(f))
	end
	table.insert(l, folder("images"))
	table.insert(l, folder("sounds"))
	return l
end

-- 물건을 묶는 마디. 자리는 미터이고 부모를 따라 움직인다
local Node = {}
Node.__index = Node
function A.node(parent, cf: CFrame?, s: any)
	local n = setmetatable({ parent = nil, cf = cf or CFrame.identity, s = s or 1, kids = {}, things = {}, visible = true, w = CFrame.identity, ws = 1 }, Node)
	if parent then
		parent:add(n)
	end
	return n
end
function Node:add(n)
	if n.parent then
		table.remove(n.parent.kids, table.find(n.parent.kids, n))
	end
	n.parent = self
	table.insert(self.kids, n)
	return n
end
function Node:hold(thing)
	table.insert(self.things, thing)
	return thing
end
-- 이 마디 아래를 모두 제자리에 놓는다
function Node:sync(folderAt: Instance?, shown: boolean?)
	if folderAt then
		self.folder = folderAt
	end
	local p = self.parent
	local pw, ps = if p then p.w else CFrame.identity, if p then p.ws else 1
	self.w = pw * (self.cf.Rotation + self.cf.Position * ps)
	local s = self.s
	self.ws = if type(s) == "number" then ps * s else ps
	local on = self.visible and shown ~= false
	local at = if on then folderAt or self.folder else nil
	for _, t in self.things do
		if on then
			t:put(self.w.Rotation + self.w.Position * K, if type(s) == "number" then self.ws else s * ps)
		end
		t:show(at)
	end
	for _, k in self.kids do
		k:sync(folderAt or self.folder, on)
	end
end
function Node:point(v: Vector3): Vector3 -- 마디 안의 자리(m) → 세상(m)
	return self.w * (v * self.ws)
end
-- 한 물건을 마디로
function A.item(parent, obj: string, cf: CFrame?, s: any, shadow: boolean?)
	local n = A.node(parent, cf, s)
	n:hold(A.thing(obj, shadow))
	return n
end
return A
