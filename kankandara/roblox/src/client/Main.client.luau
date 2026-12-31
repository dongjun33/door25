--!nonstrict
-- 클라이언트의 시작점: 로비와 한 판 사이를 오간다. 무엇을 보여 줄지는 서버가 State로 알려 준다.
if not game:IsLoaded() then
	game.Loaded:Wait()
end
local GuiService = game:GetService("GuiService")
local Players = game:GetService("Players")
local RunService = game:GetService("RunService")
local StarterGui = game:GetService("StarterGui")
local TeleportService = game:GetService("TeleportService")
local UIS = game:GetService("UserInputService")
local Config = require("@game/ReplicatedStorage/Shared/Config")
local Net = require("@game/ReplicatedStorage/Shared/Net")
local U = require("./lib/Ui")
local Menu = require("./lobby/Menu")
-- 에피소드마다의 화면 모듈. 새 편은 여기에 한 줄을 더한다
local EP = {
	kankandara = require("./kankandara/Main"),
}

local coarse = UIS.TouchEnabled and not UIS.MouseEnabled

-- 깜깜한 덮개: 읽어 오는 동안과 서버를 옮기는 동안
local cover, coverRoot = U.screen("Cover", 50)
local black = U.wide(U.new("Frame", { Size = UDim2.fromScale(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0, Active = true, Parent = coverRoot }))
local coverT = U.new("TextLabel", { Size = UDim2.fromScale(1, 1), TextSize = 20, TextColor3 = U.dim, Text = "불러오는 중", Parent = black })
local function hide(t: string?)
	cover.Enabled = t ~= nil
	coverT.Text = t or ""
end

-- 설정은 서버를 옮겨도 이어진다
local set = { q = Config.quality, sens = 1, bright = 1, vol = 0.9, flash = false, motion = false }
do
	local ok, old = pcall(function()
		return TeleportService:GetTeleportSetting("door25_set")
	end)
	if ok and type(old) == "table" then
		for k, v in set do
			if type(old[k]) == type(v) then
				set[k] = old[k]
			end
		end
	end
end
local LEVEL = { "low", "mid", "high" }
local auto = if coarse then (if workspace.CurrentCamera.ViewportSize.Y < 600 then 1 else 2) else 3
local function quality()
	return Config.qualities[if set.q == "auto" then LEVEL[auto] else set.q] or Config.qualities.mid
end

task.wait() -- 덮개가 먼저 보이게
local ep = EP.kankandara.new(set, quality())
local menu = Menu.new(set, ep.panels, function(n)
	ep.A:ui(n)
end)
ep.onSet = function(k)
	pcall(function()
		TeleportService:SetTeleportSetting("door25_set", set)
	end)
	if k == "q" then
		ep:quality(quality())
	end
	ep:volume()
end
ep:volume()

local mode = "boot"
-- 한 판 동안에는 로블록스의 조작과 가방·체력 표시를 끈다. 채팅은 그대로 둔다
local function core(on: boolean)
	GuiService.TouchControlsEnabled = on
	for _, t in { Enum.CoreGuiType.Backpack, Enum.CoreGuiType.Health, Enum.CoreGuiType.EmotesMenu, Enum.CoreGuiType.PlayerList } do
		pcall(function()
			StarterGui:SetCoreGuiEnabled(t, on and t ~= Enum.CoreGuiType.Backpack and t ~= Enum.CoreGuiType.Health)
		end)
	end
end
-- 같은 서버에서 놀 때, 로비에 있는 다른 사람의 아바타는 감춘다
local function others(vis: boolean)
	for _, p in Players:GetPlayers() do
		local c = p.Character
		if c then
			for _, d in c:GetDescendants() do
				if d:IsA("BasePart") then
					d.LocalTransparencyModifier = if vis then 0 else 1
				end
			end
			local h = c:FindFirstChildOfClass("Humanoid")
			if h then
				h.DisplayDistanceType = if vis then Enum.HumanoidDisplayDistanceType.Viewer else Enum.HumanoidDisplayDistanceType.None
			end
		end
	end
end
local function lobby(st)
	if mode ~= "lobby" then
		ep:stop()
		mode = "lobby"
		ep:backdrop(true)
		core(true)
		others(true)
		local cam = workspace.CurrentCamera
		cam.CameraType, cam.FieldOfView = Enum.CameraType.Custom, 70
		UIS.MouseBehavior, UIS.MouseIconEnabled = Enum.MouseBehavior.Default, true
		menu:show(true)
	end
	hide(nil)
	menu:state(st.room, st.msg)
end
Net.State.OnClientEvent:Connect(function(st)
	if st.view == "lobby" then
		lobby(st)
	elseif st.view == "leaving" then
		hide("옮기는 중입니다")
	elseif st.view == "wait" then
		hide(`함께할 사람을 기다리는 중입니다  {st.n} / {st.m}`)
		ep:meet(Players:GetPlayers())
	elseif st.view == "match" then
		ep:stop()
		mode = "match"
		menu:show(false)
		core(false)
		others(false)
		ep:begin(st)
		hide(nil)
	end
end)
Net.Event.OnClientEvent:Connect(function(list)
	ep:event(list)
end)
Net.Snap.OnClientEvent:Connect(function(b)
	ep:snap(b)
end)

-- 느리면 화질을 한 단계 낮춘다(자동일 때만)
local slow, tick = 0, 0
RunService:BindToRenderStep("Door25", Enum.RenderPriority.Camera.Value + 1, function(dt: number)
	dt = math.min(dt, 0.25)
	if mode == "match" then
		ep:frame(dt)
		tick += dt
		if tick > 1 then
			tick = 0
			others(false)
		end
	elseif mode == "lobby" then
		ep:backdropFrame(dt, workspace.CurrentCamera.CFrame.Position)
	end
	if set.q == "auto" and auto > 1 and mode ~= "boot" then
		slow = if dt > 1 / 28 then slow + dt else math.max(0, slow - dt * 2)
		if slow > 4 then
			slow = 0
			auto -= 1
			ep:quality(quality())
		end
	end
end)
Net.Hello:FireServer()
