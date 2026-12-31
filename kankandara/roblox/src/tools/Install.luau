--!nonstrict
-- 가져온 모델·소리·그림을 게임이 찾는 자리에 정리하고 검사한다. Studio의 편집 화면에서 한 번만 돌린다(INSTALL.md).
--   local I = require(game.ServerStorage.Install)
--   print(I.models())  print(I.sounds())  print(I.images({ title = 123 }))  print(I.lighting())  print(I.check())
-- 여러 번 돌려도 된다. 다시 가져온 것이 있으면 그것만 바꿔 넣는다.
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local data = ReplicatedStorage.Shared.kankandara.data
local Models, Materials, Rigs, Sounds = require(data.Models), require(data.Materials), require(data.Rigs), require(data.Sounds)
local K = 3.57
local MODELS = { "kankandara", "susumu", "hiroshi", "yutaka", "man1", "man2", "forest", "props", "stage", "ground", "kk_tail", "fumi", "mother", "house", "class" }
local IMAGES = { "title", "ink1", "ink2", "ink3", "ink4", "ink5", "crest", "brand1", "brand2", "brand3", "brand4", "brand5" }
local Install = {}

local function folder(parent: Instance, name: string): Instance
	local f = parent:FindFirstChild(name)
	if not f then
		f = Instance.new("Folder")
		f.Name = name
		f.Parent = parent
	end
	return f
end
local function home(kind: string): Instance
	return folder(folder(folder(ReplicatedStorage, "Assets"), "kankandara"), kind)
end
-- 가져오기가 이름을 조금 바꾸는 일이 있어(끝에 _Node, .001, _mesh 등) 자기 이름과 위쪽 이름을 차례로 맞춰 본다
local function keyOf(p: Instance): string?
	local at: Instance? = p
	for _ = 1, 4 do
		if not at or at == workspace or at == game then
			return nil
		end
		local n = string.gsub(string.gsub(string.gsub(at.Name, "_Node$", ""), "%.%d+$", ""), "_mesh$", "")
		if Models[n] then
			return n
		end
		at = at.Parent
	end
	return nil
end
local function round(v: number): string
	return string.format("%.3f", v)
end
-- 세 점으로 자리와 방향을 잡는다
local function frame(a: Vector3, b: Vector3, c: Vector3): CFrame
	local x = (b - a).Unit
	local z = x:Cross(c - a).Unit
	return CFrame.fromMatrix(a, x, z:Cross(x), z)
end
local function dress(p: MeshPart, mat: string, say: (string) -> ())
	local m = Materials[mat]
	p.Anchored, p.CanCollide, p.CanTouch, p.CanQuery = true, false, false, false
	pcall(function()
		(p :: any).CollisionFidelity = Enum.CollisionFidelity.Box
	end)
	if not m then
		return say("모르는 재질: " .. mat)
	end
	pcall(function()
		(p :: any).DoubleSided = m.double == true
	end)
	local sa = p:FindFirstChildOfClass("SurfaceAppearance")
	-- 색 그림만 있는 재질은 TextureID로 들어온다. 잎과 머리카락이 뚫려 보이려면 SurfaceAppearance여야 한다
	if not sa and not m.flat and p.TextureID ~= "" then
		sa = Instance.new("SurfaceAppearance");
		(sa :: any).ColorMap = p.TextureID
		p.TextureID = "";
		(sa :: any).Parent = p
	end
	if m.flat then
		if sa then
			sa:Destroy()
		end
		p.Material = Enum.Material.SmoothPlastic
		p.Color = Color3.new(m.flat[1], m.flat[2], m.flat[3])
		p.Reflectance = if m.roughness < 0.3 then 0.08 else 0
	elseif not sa then
		say(p.Name .. ": 그림(SurfaceAppearance)이 없다")
	else
		local ok, err = pcall(function()
			(sa :: any).AlphaMode = if m.alpha then Enum.AlphaMode.Transparency else Enum.AlphaMode.Overlay
		end)
		if not ok then
			say(p.Name .. ": AlphaMode를 못 바꿨다(" .. tostring(err) .. ")")
		end
		-- 가져오기는 GLB의 "금속 0"을 무시하고 거칠기 그림을 금속 그림으로도 쓴다. 우리 재질에는 금속이 없으니 비운다.
		-- 한 색짜리 거칠기 그림은 까맣게(거울처럼) 들어와서 역시 비운다. 비우면 거칠다.
		ok, err = pcall(function()
			(sa :: any).MetalnessMap = ""
			if m.rough == "flat_rough_100.png" then
				(sa :: any).RoughnessMap = ""
			end
		end)
		if not ok then
			say(p.Name .. ": 금속·거칠기 그림을 못 바꿨다(" .. tostring(err) .. ")")
		end
		p.Color = Color3.new(1, 1, 1)
	end
end
-- 움직이지 않는 파일: 축 표시 정육면체 셋으로 가져온 배율과 방향을 알아낸다
local function static(file: string, parts, axis, say)
	local o, x, z = axis.axis_o__dark, axis.axis_x__dark, axis.axis_z__dark
	local fr, k = CFrame.identity, 1
	if o and x and z then
		local a, b, c = o.CFrame.Position, x.CFrame.Position, z.CFrame.Position
		k = (b - a).Magnitude / 10
		fr = frame(a, b, c) * frame(Vector3.zero, Vector3.new(10, 0, 0), Vector3.new(0, 0, 10)):Inverse()
	else
		say("축 표시(axis_o, axis_x, axis_z)를 못 찾아 방향을 확인하지 못했다")
	end
	if math.abs(k - 1) > 0.01 then
		say("크기가 " .. round(k) .. "배로 들어왔다. 표의 크기로 고쳤다")
	end
	local out = Instance.new("Folder")
	out.Name = file
	local worstC, worstS, turned = 0, 0, 0
	for key, p in parts do
		local e = Models[key]
		local c, s = Vector3.new(unpack(e.center)), Vector3.new(unpack(e.size))
		local at = fr:Inverse() * p.CFrame
		local turn = at.Rotation
		worstC = math.max(worstC, (at.Position / k - c).Magnitude)
		local _, ang = turn:ToAxisAngle()
		p:SetAttribute("Turn", nil)
		if math.abs(ang) > 0.02 then
			turned += 1
			p:SetAttribute("Turn", turn)
		else
			turn = CFrame.identity
		end
		local want = turn:Inverse() * s
		want = Vector3.new(math.abs(want.X), math.abs(want.Y), math.abs(want.Z))
		worstS = math.max(worstS, (p.Size / k - want).Magnitude)
		p.Name, p.Size, p.CFrame = key, want, CFrame.new(c) * turn
		dress(p, e.mat, say)
		p.Parent = out
	end
	if worstC > 0.1 then
		say("자리가 표와 최대 " .. round(worstC) .. "스터드 다르다")
	end
	if worstS > 0.1 then
		say("크기가 표와 최대 " .. round(worstS) .. "스터드 다르다")
	end
	if turned > 0 then
		say(turned .. "개가 돌아간 채 들어와서 되돌릴 각도를 적어 두었다(정상)")
	end
	return out
end
-- 뼈가 있는 파일: 멀리 떨어진 뼈 셋으로 배율과 방향을 알아낸다
local function rigged(file: string, parts, say)
	local rows, at, count = {}, {}, 0
	for _, q in Rigs[file] do
		rows[q[1]] = Vector3.new(q[3], q[4], q[5])
	end
	local top: Instance = select(2, next(parts))
	while top.Parent and top.Parent ~= workspace and not top.Parent:IsA("Folder") do
		top = top.Parent
	end
	local function walk(inst: Instance, cf: CFrame)
		for _, b in inst:GetChildren() do
			if b:IsA("Bone") then
				local w = cf * b.CFrame
				if rows[b.Name] and not at[b.Name] then
					at[b.Name] = w.Position
					count += 1
				end
				walk(b, w)
			end
		end
	end
	for _, p in top:GetDescendants() do
		if p:IsA("BasePart") then
			walk(p, p.CFrame)
		end
	end
	if count < 3 then
		say("뼈를 찾지 못했다. 가져오기에서 Rig Type을 Custom으로 했는지 확인할 것")
		return nil
	end
	if count < #Rigs[file] then
		local miss = {}
		for n in rows do
			if not at[n] then
				table.insert(miss, n)
			end
		end
		say("뼈 " .. #miss .. "개가 없다: " .. table.concat(miss, ", ") .. ". Keep Zero Influence Bones를 켜고 다시 가져올 것")
	end
	local a, b, c, far = nil, nil, nil, 0
	for n, p in rows do
		for m, q in rows do
			if at[n] and at[m] and (p - q).Magnitude > far then
				far, a, b = (p - q).Magnitude, n, m
			end
		end
	end
	far = 0
	for n, p in rows do
		local d = (p - rows[a]):Cross((rows[b] - rows[a]).Unit).Magnitude
		if at[n] and d > far then
			far, c = d, n
		end
	end
	local fw, ff = frame(at[a], at[b], at[c]), frame(rows[a] * K, rows[b] * K, rows[c] * K)
	local k = (at[a] - at[b]).Magnitude / ((rows[a] - rows[b]).Magnitude * K)
	-- 소년 셋은 1.09배로 구워 두었다
	local want = if file == "susumu" or file == "hiroshi" or file == "yutaka" then 1.09 else 1
	if math.abs(k / want - 1) > 0.02 then
		say("크기가 " .. round(k / want) .. "배로 들어왔다. Scale Unit을 Studs로 하고 다시 가져올 것")
	end
	-- 원점: 뼈의 세상 자리 = 방향 * (파일 자리 * 배율) + 원점
	local rot = fw.Rotation * ff.Rotation:Inverse()
	local fr = rot + (at[a] - rot * (rows[a] * K * k))
	local worst = 0
	for n, p in at do
		worst = math.max(worst, ((fr:Inverse() * p) - rows[n] * K * k).Magnitude)
	end
	if worst > 0.05 then
		say("뼈의 자리가 표와 최대 " .. round(worst) .. "스터드 다르다")
	end
	local moved = {}
	for _, p in top:GetDescendants() do
		if p:IsA("BasePart") then
			moved[p] = fr:Inverse() * p.CFrame
		end
	end
	for key, p in parts do
		p.Name = key
		dress(p, Models[key].mat, say)
	end
	for p, cf in moved do
		p.Anchored = true
		p.CFrame = cf
		if not p:IsA("MeshPart") then
			p.Transparency, p.CanCollide, p.CanTouch, p.CanQuery = 1, false, false, false
		end
	end
	for _, d in top:GetDescendants() do
		if d:IsA("Animator") or d:IsA("AnimationController") or d:IsA("Humanoid") or d:IsA("PackageLink") or (d:IsA("Folder") and d.Name == "InitialPoses") then
			d:Destroy()
		end
	end
	top.Name = file
	return top
end
-- 작업 공간에 들어온 모델을 모두 정리한다
function Install.models(): string
	local log, byFile, axis = {}, {}, {}
	local tops = {}
	for _, p in workspace:GetDescendants() do
		if p:IsA("MeshPart") then
			local key = keyOf(p)
			local top: Instance = p
			while top.Parent and top.Parent ~= workspace do
				top = top.Parent
			end
			if key and not string.find(key, "^axis_") then
				local f = Models[key].file
				byFile[f] = byFile[f] or {}
				if byFile[f][key] then
					table.insert(log, `[{f}] {key}가 두 번 들어왔다. 나중 것은 버린다`)
				else
					byFile[f][key] = p
					tops[top] = f
				end
			elseif key then
				axis[top] = axis[top] or {}
				axis[top][key] = p
			end
		end
	end
	for f, parts in byFile do
		local function say(s: string)
			table.insert(log, `[{f}] {s}`)
		end
		local ax = {}
		for top, l in axis do
			if tops[top] == f then
				ax = l
			end
		end
		local ok, out = pcall(function()
			return if Rigs[f] then rigged(f, parts, say) else static(f, parts, ax, say)
		end)
		if not ok then
			say("정리하지 못했다: " .. tostring(out))
		elseif out then
			local dir = home("models")
			local old = dir:FindFirstChild(f)
			if old then
				old:Destroy()
			end
			out.Parent = dir
			local n = 0
			for _ in parts do
				n += 1
			end
			say(`메시 {n}개를 정리했다`)
		end
	end
	for top, f in tops do
		if top.Parent == workspace and not Rigs[f] then
			top:Destroy()
		end
	end
	if #log == 0 then
		return "작업 공간에 정리할 모델이 없다"
	end
	table.sort(log)
	return table.concat(log, "\n")
end
-- ids를 주면 그 번호로 만들고, 안 주면 작업 공간에 넣은 Sound를 이름으로 찾아 옮긴다
function Install.sounds(ids: { [string]: number | string }?): string
	local dir, log = home("sounds"), {}
	local function put(name: string, id: string)
		local old = dir:FindFirstChild(name)
		if old then
			old:Destroy()
		end
		local s = Instance.new("Sound")
		s.Name, s.SoundId, s.Looped, s.Volume = name, id, Sounds[name].looped, Sounds[name].volume
		s.Parent = dir
		table.insert(log, name)
	end
	for n, id in ids or {} do
		if Sounds[n] then
			put(n, if tonumber(id) then "rbxassetid://" .. id else tostring(id))
		end
	end
	for _, place in { workspace, game:GetService("SoundService") } do
		for _, s in place:GetDescendants() do
			if s:IsA("Sound") then
				local n = string.gsub(string.lower(s.Name), "%.%w+$", "")
				if Sounds[n] and s.SoundId ~= "" then
					put(n, s.SoundId)
					s:Destroy()
				end
			end
		end
	end
	return `소리 {#log}개를 넣었다`
end
-- 번호를 주거나, 작업 공간에 넣은 그림(Decal 등)을 이름으로 찾아 옮긴다
function Install.images(given: { [string]: number | string }?): string
	local dir, n, ids = home("images"), 0, table.clone(given or {}) :: any
	for _, d in workspace:GetDescendants() do
		if d:IsA("Decal") then
			local name = string.gsub(string.lower(d.Name), "%.%w+$", "")
			if table.find(IMAGES, name) and d.Texture ~= "" and not ids[name] then
				ids[name] = d.Texture
				d:Destroy()
			end
		end
	end
	for name, id in ids do
		if table.find(IMAGES, name) then
			local d = dir:FindFirstChild(name) or Instance.new("Decal")
			d.Name = name;
			(d :: any).Texture = if tonumber(id) then "rbxassetid://" .. id else tostring(id)
			d.Parent = dir
			n += 1
		end
	end
	return `그림 {n}개를 넣었다`
end
-- 조명 방식처럼 스크립트가 아니라 편집 화면에서 정해 두는 것
function Install.lighting(): string
	local L, log = game:GetService("Lighting") :: any, {}
	for k, v in { LightingStyle = Enum.LightingStyle.Realistic, PrioritizeLightingQuality = true, GlobalShadows = true } :: { [string]: any } do
		local ok, err = pcall(function()
			L[k] = v
		end)
		table.insert(log, k .. (if ok then " 됨" else " 안 됨 — 속성 창에서 직접 바꿀 것: " .. tostring(err)))
	end
	return table.concat(log, "\n")
end
-- 빠진 것이 없는지 센다
function Install.check(): string
	local log, bad = {}, 0
	local dir = home("models")
	for _, f in MODELS do
		local want, got, miss = 0, 0, {}
		local at = dir:FindFirstChild(f)
		for key, e in Models do
			if e.file == f and not string.find(key, "^axis_") then
				want += 1
				if at and at:FindFirstChild(key, true) then
					got += 1
				else
					table.insert(miss, key)
				end
			end
		end
		local bones = 0
		if at and Rigs[f] then
			for _, b in at:GetDescendants() do
				if b:IsA("Bone") then
					bones += 1
				end
			end
		end
		if got < want then
			bad += 1
		end
		table.insert(log, `{if got == want then "좋음" else "빠짐"}  {f}: 메시 {got}/{want}{if Rigs[f] then ` 뼈 {bones} (표 {#Rigs[f]}+Root)` else ""}{if got > 0 and got < want then " 없는 것: " .. table.concat(miss, ", ") else ""}`)
	end
	local s, n, miss = home("sounds"), 0, {}
	for name in Sounds do
		if s:FindFirstChild(name) then
			n += 1
		else
			table.insert(miss, name)
		end
	end
	if #miss > 0 then
		bad += 1
	end
	table.insert(log, `{if #miss == 0 then "좋음" else "빠짐"}  소리 {n}개{if #miss > 0 then " 없는 것: " .. table.concat(miss, ", ") else ""}`)
	local none = {}
	for _, name in IMAGES do
		if not home("images"):FindFirstChild(name) then
			table.insert(none, name)
		end
	end
	if #none > 0 then
		bad += 1
	end
	table.insert(log, `{if #none == 0 then "좋음" else "빠짐"}  그림 {#IMAGES - #none}장{if #none > 0 then " 없는 것: " .. table.concat(none, ", ") else ""}`)
	table.insert(log, if bad == 0 then "필요한 것이 모두 있다" else `필요한 것 가운데 {bad}가지가 덜 되었다`)
	return table.concat(log, "\n")
end
-- 한국어가 나오는 글꼴을 고르기 위한 견본. 화면을 찍은 뒤 Install.fonts(false)로 지운다
function Install.fonts(on: boolean?): string
	local gui = game:GetService("StarterGui")
	local old = gui:FindFirstChild("FontSample")
	if old then
		old:Destroy()
	end
	if on == false then
		return "지웠다"
	end
	local g = Instance.new("ScreenGui")
	g.Name, g.IgnoreGuiInset = "FontSample", true
	local bg = Instance.new("Frame")
	bg.Size, bg.BackgroundColor3 = UDim2.fromScale(1, 1), Color3.fromRGB(6, 8, 11)
	bg.Parent = g
	local list = Enum.Font:GetEnumItems()
	local rows = math.ceil(#list / 3)
	for i, f in list do
		if f ~= Enum.Font.Unknown then
			local t = Instance.new("TextLabel")
			t.BackgroundTransparency, t.TextColor3, t.TextXAlignment = 1, Color3.fromRGB(230, 223, 207), Enum.TextXAlignment.Left
			t.Font, t.Text = f, "울타리를 넘는다 뷁 — " .. f.Name
			t.TextScaled = true
			t.Position, t.Size = UDim2.fromScale(0.01 + ((i - 1) // rows) * 0.33, ((i - 1) % rows) / rows), UDim2.fromScale(0.31, 0.92 / rows)
			t.Parent = bg
		end
	end
	g.Parent = gui
	return `글꼴 {#list}개`
end
return Install
