-- 장소 파일을 열어 설치 → 로비 → 혼자 하기 → 첫째 밤 끝 → 로비까지 자동으로 해 본다.
-- lune run play.luau <장소 파일> <결과 폴더> [plan] [fps]
local process = require("@lune/process")
local serde = require("@lune/serde")
local fs = require("@lune/fs")
local F = require("./fake")
local imported = require("./imported")
local file, out, plan, fps = process.args[1], process.args[2], process.args[3] or "A", tonumber(process.args[4] or "30")
local real, E = os.clock(), process.env
F.touch, F.drop, F.lag = E.TOUCH ~= nil, tonumber(E.DROP or "0"), tonumber(E.LAG or "0.04")
local game = F.open(file)
local data = game:GetService("ReplicatedStorage").Shared.kankandara.data
local function mod(i, side)
	return F.run(i, side)
end
-- 1. 설치
imported(game, mod(data.Models, "server"), mod(data.Materials, "server"), mod(data.Rigs, "server"), { turn = math.pi })
local I = mod(game:GetService("ServerStorage").Install, "server")
print(I.models())
do
	local ids = {}
	for n in mod(data.Sounds, "server") do
		ids[n] = 1000 + #n
	end
	print(I.sounds(ids))
	for _, s in game:GetService("ReplicatedStorage").Assets.kankandara.sounds:GetChildren() do
		s.TimeLength = 2
	end
	print(I.images({ title = 1 }))
	print(I.lighting())
	print(I.check())
	print(I.fonts())
	I.fonts(false)
end
if E.ALL then -- 아직 막아 둔 할머니 집, 둘째 밤, 엔딩까지
	for _, side in { "server", "client" } do
		mod(game:GetService("ReplicatedStorage").Shared.Config, side).playUntil = "all"
	end
end
-- 시험용으로 서버의 정답(막대 방향)을 엿본다. 실제 화면에는 가지 않는 값이다
local sim
do
	local Sim = mod(game:GetService("ServerScriptService").Server.kankandara.Sim, "server")
	local make = Sim.new
	Sim.new = function(o)
		sim = make(o)
		return sim
	end
end
-- 2. 서버와 클라이언트를 켠다
local shots, n = {}, 0
F.spawn("server", function()
	F.run(game:GetService("ServerScriptService").Server.Main, "server")
end)
local player = F.join()
local client = game:GetService("StarterPlayer").StarterPlayerScripts.Client
F.spawn("client", function()
	F.run(client.Main, "client")
end)
local function mine(path)
	local at = client
	for _, s in string.split(path, "/") do
		at = at:FindFirstChild(s)
	end
	return F.loaded.client[at:GetFullName()].v
end
local cam = F.camera
local round = function(v)
	return math.floor(v * 1e4 + 0.5) / 1e4
end
local function comps(cf)
	local t = { cf:GetComponents() }
	for i, v in t do
		t[i] = round(v)
	end
	return t
end
local function gui(o)
	local t = { c = o.ClassName, n = o.Name, k = {} }
	local function u(v)
		return { v.X.Scale, v.X.Offset, v.Y.Scale, v.Y.Offset }
	end
	local function col(c)
		return { round(c.R), round(c.G), round(c.B) }
	end
	if o:IsA("ScreenGui") then
		t.on, t.z = o.Enabled, o.DisplayOrder
	elseif o:IsA("GuiObject") then
		t.p, t.s, t.a, t.v = u(o.Position), u(o.Size), { o.AnchorPoint.X, o.AnchorPoint.Y }, o.Visible
		t.bg, t.bt, t.z, t.r, t.lo, t.as = col(o.BackgroundColor3), o.BackgroundTransparency, o.ZIndex, o.Rotation, o.LayoutOrder, o.AutomaticSize.Name
		if o:IsA("TextLabel") or o:IsA("TextButton") or o:IsA("TextBox") then
			t.t, t.ts, t.tc, t.tt, t.xa, t.ya, t.rich = o.Text, o.TextSize, col(o.TextColor3), o.TextTransparency, o.TextXAlignment.Name, o.TextYAlignment.Name, o.RichText
			t.wrap, t.bold, t.ff = o.TextWrapped, o.FontFace.Weight.Name, o.FontFace.Family
			if o:IsA("TextBox") and o.Text == "" then
				t.t = o.PlaceholderText
			end
		elseif o:IsA("ImageLabel") then
			t.img, t.it = o.Image, o.ImageTransparency
		end
	elseif o:IsA("UIListLayout") then
		t.gap, t.dir, t.ha, t.va = o.Padding.Offset, o.FillDirection.Name, o.HorizontalAlignment.Name, o.VerticalAlignment.Name
	elseif o:IsA("UIScale") then
		t.sc = o.Scale
	elseif o:IsA("UICorner") then
		t.cr = { o.CornerRadius.Scale, o.CornerRadius.Offset }
	elseif o:IsA("UIStroke") then
		t.col, t.tr, t.th, t.md = col(o.Color), o.Transparency, o.Thickness, o.ApplyStrokeMode.Name
	elseif o:IsA("UIPadding") then
		t.pd = { o.PaddingLeft.Offset, o.PaddingRight.Offset, o.PaddingTop.Offset, o.PaddingBottom.Offset }
	elseif o:IsA("UISizeConstraint") then
		t.mx = { math.min(o.MaxSize.X, 1e5), math.min(o.MaxSize.Y, 1e5) }
	elseif o:IsA("UIGradient") then
		t.gr = o.Rotation
		t.gt = { o.Transparency.Keypoints[1].Value, o.Transparency.Keypoints[#o.Transparency.Keypoints].Value }
	end
	for _, c in o:GetChildren() do
		table.insert(t.k, gui(c))
	end
	return t
end
local function shot(name)
	n += 1
	local parts, lights, rigs = {}, {}, {}
	local function walk(o, file, at)
		if o:IsA("Model") and data.Rigs and o:FindFirstChildWhichIsA("Model") then
			file = o.Name
		end
		if o:IsA("BasePart") then
			local ok, own = pcall(function()
				return o.LocalTransparencyModifier
			end)
			local tr = math.max(o.Transparency, if ok then own else 0)
			if o:IsA("MeshPart") and tr < 1 then
				table.insert(parts, { n = o.Name, cf = comps(o.CFrame), s = { round(o.Size.X), round(o.Size.Y), round(o.Size.Z) }, t = tr, neon = o.Material.Name == "Neon" or nil, rig = file })
			elseif tr < 1 then
				table.insert(parts, { box = true, n = o.Name, cf = comps(o.CFrame), s = { o.Size.X, o.Size.Y, o.Size.Z }, t = tr, col = { o.Color.R, o.Color.G, o.Color.B } })
			end
			for _, l in o:GetChildren() do
				if l:IsA("Light") and l.Enabled then
					table.insert(lights, { c = l.ClassName, cf = comps(o.CFrame), r = l.Range, b = l.Brightness, col = { l.Color.R, l.Color.G, l.Color.B }, a = if l:IsA("SpotLight") then l.Angle else nil })
				end
			end
		end
		if o:IsA("Bone") then
			rigs[file or "?"] = rigs[file or "?"] or {}
			at = at * o.CFrame
			rigs[file or "?"][o.Name] = comps(at)
		end
		for _, c in o:GetChildren() do
			walk(c, file, if o:IsA("BasePart") then o.CFrame else at)
		end
	end
	for _, c in game:GetService("Workspace"):GetChildren() do
		if c.Name ~= "Lobby" and c.Name ~= "시험" then
			walk(c, nil, nil)
		end
	end
	local g = {}
	for _, s in player:FindFirstChild("PlayerGui"):GetChildren() do
		if s.Enabled then
			table.insert(g, gui(s))
		end
	end
	fs.writeFile(out .. "/" .. name .. ".json", serde.encode("json", { t = F.now, cam = comps(cam.CFrame), fov = cam.FieldOfView, parts = parts, lights = lights, rigs = rigs, gui = g }))
	print("찍음", name, string.format("%.1f", F.now), "파트", #parts)
end
local function wait(sec, f)
	local e = F.now + sec
	while F.now < e do
		F.step(1 / fps)
		if f and f() then
			return true
		end
	end
	return false
end
local function press(text)
	for _, o in player:FindFirstChild("PlayerGui"):GetDescendants() do
		if o:IsA("TextButton") and string.find(o.Text, text, 1, true) then
			local on, p = true, o
			while p and p.ClassName ~= "PlayerGui" do
				if (p:IsA("GuiObject") and not p.Visible) or (p:IsA("ScreenGui") and not p.Enabled) then
					on = false
				end
				p = p.Parent
			end
			if on then
				F.spawn("client", function()
					F.fire(o, "Activated")
				end)
				return true
			end
		end
	end
	error("단추가 없다: " .. text)
end
wait(1)
if process.env.VIEW then
	local a = string.split(process.env.VIEW, "x")
	cam.ViewportSize = require("@lune/roblox").Vector2.new(tonumber(a[1]), tonumber(a[2]))
	F.store(cam)["chViewportSize"]:Fire()
end
local Units = F.loaded.client[game:GetService("ReplicatedStorage").Shared.Units:GetFullName()].v
local World = F.loaded.client[game:GetService("ReplicatedStorage").Shared.kankandara.World:GetFullName()].v
-- 로비의 카메라는 엔진이 다룬다. 비슷한 자리에 놓고 찍는다
local Map = F.loaded.client[data.Map:GetFullName()].v
local wd = World.new(Map, nil, nil, { nav = false })
local lx, lz = wd:trailAt(7)
cam.CFrame = require("@lune/roblox").CFrame.lookAt(Units.v(lx + 0.6, wd:ground(lx, lz) + 2.2, lz + 5.2), Units.v(lx, wd:ground(lx, lz) + 1.6, lz - 4))
wait(1)
shot("01_warn")
press("알겠습니다")
wait(3)
shot("02_menu")
press("만든 사람들")
wait(0.5)
shot("03_credits")
press("돌아가기")
wait(0.2)
press("설정")
wait(0.5)
shot("04_settings")
press("돌아가기")
wait(0.2)
press("코드로")
wait(0.5)
shot("05_code")
press("들어가기")
wait(0.5)
press("돌아가기")
press("방 만들기")
wait(0.5)
shot("06_room")
press("나가기")
wait(0.5)
press("혼자 하기")
-- 3. 한 판. 자동 플레이어는 화면이 받은 모습만 보고 조작을 흉내 낸다
local Bot = F.run(game:GetService("ServerScriptService").Server.kankandara.Bot, "client")
local M = F.loaded.client[game:GetService("ReplicatedStorage").Shared.lib.Math:GetFullName()].v
local Game = mine("kankandara/Game")
local g
do
	local frame = Game.frame
	Game.frame = function(self, dt)
		g = self
		return frame(self, dt)
	end
end
local seen, bot, press2 = {}, nil, {}
wait(5, function() return g ~= nil end)
assert(g, "한 판이 시작되지 않았다")
-- 자동 플레이어는 길찾기 격자가 필요하다(화면 쪽 World에는 없다)
bot = Bot.new(World.new(Map, g.D.house, g.D.rules), g.D, g.me, plan, sim.layout)
g.auto = function(self, dt, p, In)
	local s, b = self.s, self.b
	local o = bot:think(s, b, dt)
	In.dx = -M.clamp(M.wrapPi(o.yaw - b.yaw), -7 * dt, 7 * dt)
	In.dy = (b.pitch + 0.06) * 0.1
	local fx, fz = M.fwd(b.yaw)
	In.x, In.z, In.run, In.slow = o.mz * fx - o.mx * fz, o.mx * fx + o.mz * fz, o.run, o.slow
	self.light = o.light or s.ph == "trail" or s.ph == "approach"
	for _, a in o.acts do
		-- 화면에 같은 일을 하는 단추가 있으면 그것을 누른다
		local hit = false
		for _, q in self.pl or {} do
			if q.id == a.a then
				q.f()
				hit = true
				press2[a.a] = (press2[a.a] or 0) + 1
			end
		end
		if not hit then
			self.ss:act(a)
		end
	end
	return true
end
local marks, last, lastPh, stuck = {}, F.now, "", 0
-- 괴물 앞이나 옆에 카메라를 잠깐 옮겨 찍는다
local function face(k, on, d, a, up)
	if not on or marks[k] or not g.sm.m or not g.kk.r.shown then
		return
	end
	local LA = require("@lune/roblox").CFrame.lookAt
	local q, was = g.kk:at("Head"), cam.CFrame -- 머리에서 나를 보는 쪽이 앞이다
	local fx, fz = M.fwd(math.atan2(-(g.b.x - q.X), -(g.b.z - q.Z)) + a)
	cam.CFrame = LA(Units.v(q.X + fx * d, q.Y + up, q.Z + fz * d), Units.v(q.X, q.Y - 0.4, q.Z))
	marks[k] = true
	shot(k)
	cam.CFrame = was
end
local function once(k, on)
	if on and not marks[k] then
		marks[k] = true
		shot(k)
	end
end
local phAt = 0
local t0, clk, frames, worst = F.now, os.clock(), 0, 0
while F.now - t0 < 1500 do
	local c0 = os.clock()
	F.step(1 / fps)
	worst = math.max(worst, os.clock() - c0)
	frames += 1
	if not g.live or #F.errors > 40 then
		break
	end
	local s = g.s
	local cut = g.cuts.cur
	local ph = s.ph .. "/" .. tostring(s.sub) .. (if cut then "/" .. cut.id else "")
	if ph ~= lastPh then
		print(string.format("  %.1f초 %s  (%.0f, %.0f) 진짜 %.0f초", F.now - t0, ph, g.b.x, g.b.z, os.clock() - real))
		lastPh, phAt = ph, F.now
	end
	local m = g.sm.m
	once("10_intro", cut and cut.id == "intro" and cut.t > 2)
	once("11_intro_face", cut and cut.id == "intro" and cut.n >= 5)
	once("12_trail", s.ph == "trail" and not cut and g.b.z < 100)
	once("13_fence", s.ph == "fence" and g.b.z < 26)
	once("14_climb", s.P[g.me].ck > 0.45)
	once("15_approach", s.ph == "approach" and g.b.z < -20)
	once("16_box", cut and cut.id == "box" and cut.t > 3)
	once("17_peek", s.ph == "peek" and g.pz > 0.8)
	face("40_peek", s.ph == "peek", 1.6, 0.35, 0.1)
	face("41_chase", s.ph == "chase1" and m and m.st ~= "cling" and g.near < 14, 2.6, 0.5, 0.2)
	face("42_chase_side", marks["41_chase"] and s.ph == "chase1" and m and m.st ~= "cling" and g.near < 9, 3, 1.7, 0.6)
	face("43_cling", m and m.st == "cling", 2.2, 0.5, 0.1)
	face("44_cling_back", m and m.st == "cling", 3, 2.6, 0.8)
	face("45_jump", s.ph == "chase1" and m and (m.y or 0) > 1.5, 2.6, 1, -0.3)
	once("18_chase", s.ph == "chase1" and m and g.near < 12)
	once("19_snag", s.sn > 0 and g.held > 0)
	once("20_cling", s.ph == "chase1" and m and m.st == "cling")
	once("21_rescue", cut and cut.id == "rescue" and cut.t > 2.5)
	once("22_rescue2", cut and cut.id == "rescue" and cut.n >= 4)
	if E.ALL and cut == nil and not marks["5" .. ph] and F.now - t0 > 170 and g.fade < 0.1 and F.now - phAt > 3 then
		marks["5" .. ph] = true
		shot(string.gsub("5" .. string.format("%04d", F.now - t0) .. "_" .. ph, "/", "-"))
	elseif E.ALL and cut and cut.t > 4 and not marks["6" .. cut.id .. cut.n] and F.now - t0 > 170 then
		marks["6" .. cut.id .. cut.n] = true
		shot("6" .. string.format("%04d", F.now - t0) .. "_" .. cut.id .. cut.n)
	end
	once("23_end", g.over and g.fade < 0.02)
	once("24_end2", g.over and g.ui.card.Visible and g.ui.cardT.TextTransparency < 0.1)
end
print(string.format("한 판 %.0f초, 화면 %d장, 평균 %.1f밀리초, 가장 느린 화면 %.0f밀리초", F.now - t0, frames, (os.clock() - clk) / frames * 1000, worst * 1000))
wait(2)
shot("30_lobby")
print("누른 단추", serde.encode("json", press2))
print("들린 소리", serde.encode("json", F.heard))
print("잃어도 되는 통로: 가장 큰 묶음", F.big, "바이트,", F.sent, "번")
print("캐릭터 불러오기", F.loads, "번")
print("오류", #F.errors, "경고", #F.logs)
fs.writeFile(out .. "/errors.txt", table.concat(F.errors, "\n\n"))
process.exit(if #F.errors > 0 or marks["23_end"] == nil then 1 else 0)
