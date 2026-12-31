--!nonstrict
-- 놀이 중의 화면(웹판 src/client/ui.js): 목표 한 줄, 자막, 할 수 있는 일, 손전등 단추, 막대 놓기, 그림.
local TweenService = game:GetService("TweenService")
local U = require("../lib/Ui")
local A = require("../lib/Assets")
local new = U.new
local C = UDim2.fromScale
local Hud = {}
Hud.__index = Hud
local function fade(o: any, t: number, props)
	TweenService:Create(o, TweenInfo.new(t), props):Play()
end
function Hud.new(set, story)
	local self = setmetatable({ S = set, st = story, touch = false, ak = "", tk = {} }, Hud)
	self.gui, self.root, self.scale = U.screen("Hud", 10)
	self.gui.Enabled = false
	local r = self.root
	-- 어두운 가장자리
	self.vig = {}
	for i, q in { { C(1, 0.32), C(0, 0), 90 }, { C(1, 0.32), C(0, 0.68), -90 }, { C(0.22, 1), C(0, 0), 0 }, { C(0.22, 1), C(0.78, 0), 180 } } do
		self.vig[i] = U.wide(new("Frame", { Size = q[1], Position = q[2], BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.5, Parent = r }, {
			new("UIGradient", { Rotation = q[3], Transparency = NumberSequence.new(0, 1) }),
		}))
	end
	-- 1인칭 표시점
	self.cross = new("Frame", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.5), Size = UDim2.fromOffset(5, 5), BackgroundColor3 = U.bone, Parent = r }, { U.round() })
	-- 목표
	self.goalE = new("Frame", { Position = UDim2.new(0, 26, 0, U.top(self.scale.k)), Size = UDim2.new(0.6, 0, 0, 30), Parent = r })
	self.goalBar = new("Frame", { Size = UDim2.fromOffset(2, 26), BackgroundColor3 = U.red, Parent = self.goalE })
	self.goalT = new("TextLabel", { Position = UDim2.fromOffset(14, 0), Size = UDim2.new(1, -14, 1, 0), TextXAlignment = Enum.TextXAlignment.Left, RichText = true, TextTransparency = 1, Parent = self.goalE }, { U.shadow() })
	self.hintE = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0), Position = C(0.5, 0.22), Size = UDim2.new(0.86, 0, 0, 70), TextTransparency = 1, Parent = r }, { U.shadow(), new("UISizeConstraint", { MaxSize = Vector2.new(560, 90) }) })
	-- 자막
	self.sub = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 1), Position = C(0.5, 0.88), Size = UDim2.new(0.68, 0, 0, 96), TextSize = 20, RichText = true, TextYAlignment = Enum.TextYAlignment.Bottom, TextTransparency = 1, ZIndex = 5, Parent = r }, { U.shadow(2), new("UISizeConstraint", { MaxSize = Vector2.new(660, 130) }) })
	self.subS = self.sub:FindFirstChildOfClass("UIStroke")
	-- 남은 시간
	self.timeE = new("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 50), Size = UDim2.fromOffset(300, 3), BackgroundColor3 = U.bone, BackgroundTransparency = 0.85, Visible = false, Parent = r })
	self.timeU = new("Frame", { AnchorPoint = Vector2.new(0.5, 0), Position = C(0.5, 0), Size = C(1, 1), BackgroundTransparency = 0.25, Parent = self.timeE })
	-- 할 수 있는 일
	self.actsE = new("Frame", { Size = UDim2.fromOffset(320, 200), Parent = r }, { U.list(12) })
	-- 둥근 단추
	local function rb(text: string, size: number): TextButton
		return new("TextButton", { Text = text, TextSize = 15, AnchorPoint = Vector2.new(1, 1), Size = UDim2.fromOffset(size, size), BackgroundTransparency = 0.6, Visible = false, Parent = r }, { U.round(), U.line(nil, 0.65) })
	end
	self.bl, self.bp = rb("손전등", 74), rb("그림", 58)
	self.bl.Position, self.bp.Position = UDim2.new(1, -30, 1, -34), UDim2.new(1, -122, 1, -30)
	self.bm = new("TextButton", { Text = "메뉴", TextSize = 15, TextTransparency = 0.3, AnchorPoint = Vector2.new(1, 0), Position = UDim2.new(1, -14, 0, 52), Size = UDim2.fromOffset(84, 40), Parent = r }, { U.shadow() })
	self.skipE = new("TextButton", { Text = "건너뛰기", TextSize = 17, TextColor3 = U.dim, AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -26, 1, -24), Size = UDim2.fromOffset(210, 44), TextXAlignment = Enum.TextXAlignment.Right, Visible = false, ZIndex = 6, Parent = r }, { U.shadow() })
	self.soft = {}
	for i, t in { self.sub, self.goalT, self.hintE } do
		self.soft[i] = { t = t, s = t:FindFirstChildOfClass("UIStroke"), a = 0.35 }
	end
	-- 터치 조이스틱
	self.stickE = new("Frame", { AnchorPoint = Vector2.one * 0.5, Size = UDim2.fromOffset(118, 118), BackgroundColor3 = U.bone, BackgroundTransparency = 0.95, Visible = false, Parent = r }, { U.round(), U.line(nil, 0.7) })
	self.nub = new("Frame", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.5), Size = UDim2.fromOffset(46, 46), BackgroundColor3 = U.bone, BackgroundTransparency = 0.72, Parent = self.stickE }, { U.round(), U.line(nil, 0.4) })
	-- 연타
	self.mashE = new("Frame", { AnchorPoint = Vector2.new(0.5, 0.5), Position = C(0.5, 0.76), Size = UDim2.fromOffset(190, 10), BackgroundColor3 = U.bone, BackgroundTransparency = 0.8, Visible = false, Parent = r }, { U.round() })
	self.mashV = new("Frame", { Size = C(0, 1), BackgroundColor3 = U.red, BackgroundTransparency = 0, Parent = self.mashE }, { U.round() })
	new("TextLabel", { Text = "연타", Position = UDim2.new(0, 0, 0, -30), Size = UDim2.new(1, 0, 0, 26), Parent = self.mashE }, { U.shadow() })
	-- 괴물의 눈: 고른 방울이 있는 쪽
	self.bell = new("TextLabel", { Text = "방울", TextSize = 15, TextColor3 = Color3.fromRGB(240, 217, 180), AnchorPoint = Vector2.one * 0.5, Size = UDim2.fromOffset(52, 52), BackgroundTransparency = 0.7, Visible = false, Parent = r }, { U.round(), U.line(Color3.fromRGB(240, 217, 180), 0.4) })
	-- 덮는 것들
	self.over = new("Frame", { Size = C(1, 1), ZIndex = 4, Parent = r })
	self.black = U.wide(new("Frame", { Size = C(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), ZIndex = 3, Parent = r }))
	self.card = new("Frame", { Size = C(1, 1), Visible = false, ZIndex = 7, Parent = r })
	self.cardT = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 1), Position = C(0.5, 0.52), Size = UDim2.new(1, 0, 0, 120), FontFace = U.title, TextSize = 76, Parent = self.card }, { U.shadow(2) })
	self.cardS = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0), Position = C(0.5, 0.54), Size = UDim2.new(1, 0, 0, 40), TextColor3 = U.dim, TextSize = 20, Parent = self.card }, { U.shadow() })
	self.boxE = new("TextButton", { Size = C(1, 1), Visible = false, ZIndex = 5, Parent = r })
	return self
end
function Hud:after(key: string, t: number, f: () -> ())
	local n = (self.tk[key] or 0) + 1
	self.tk[key] = n
	task.delay(t, function()
		if self.tk[key] == n then
			f()
		end
	end)
end
function Hud:show(on: boolean)
	self.gui.Enabled = on
	if not on then
		self:clearSay()
		self:hint("")
		self:inkCard(0)
		self:showPaper(0)
		self:note(false)
		self:dream(false)
		self:closeBox()
		self.card.Visible = false
	end
end
-- 0이면 깜깜하고 1이면 보인다
function Hud:light(v: number)
	self.black.BackgroundTransparency = math.clamp(v, 0, 1)
end
function Hud:vignette(v: number)
	for _, f in self.vig do
		f.BackgroundTransparency = 1 - math.clamp(v, 0, 1) * 0.85
	end
end
function Hud:goal(g)
	local k = if g then g.text .. (if g.m and g.m > 0 then " " .. g.n .. "/" .. g.m else "") else ""
	if k == self.gk then
		return
	end
	self.gk = k
	if k == "" then
		fade(self.goalT, 0.4, { TextTransparency = 1 })
		fade(self.goalBar, 0.4, { BackgroundTransparency = 1 })
		self:after("goal", 0, function() end)
		return
	end
	self.goalT.Text = U.esc(g.text) .. (if g.m and g.m > 0 then `  <font color="#a09a8e">{g.n} / {g.m}</font>` else "")
	fade(self.goalT, 0.9, { TextTransparency = 0 })
	fade(self.goalBar, 0.9, { BackgroundTransparency = 0 })
	self:after("goal", 6, function()
		fade(self.goalT, 2.5, { TextTransparency = 0.45 })
	end)
end
function Hud:hint(t: string?, d: number?)
	local on = t ~= nil and t ~= ""
	if on then
		self.hintE.Text = t :: string
	end
	fade(self.hintE, 0.5, { TextTransparency = if on then 0.05 else 1 })
	self:after("hint", d or 5, function()
		if on and d ~= 0 then
			fade(self.hintE, 0.5, { TextTransparency = 1 })
		end
	end)
end
function Hud:say(e)
	local name = ""
	if e.name and e.who ~= "cap" then
		name = `<font size="17" color="{if e.far then "#8fa3ad" else "#d2a98c"}">{U.esc(e.name)}</font>   `
	end
	self.sub.Text = name .. U.esc(e.text)
	self.sub.TextColor3 = if e.far then U.far elseif e.who == "cap" then Color3.fromRGB(222, 214, 196) else U.bone
	self.sub.TextTransparency = 0.6
	fade(self.sub, 0.22, { TextTransparency = 0 })
	self:after("sub", e.d, function()
		fade(self.sub, 0.22, { TextTransparency = 1 })
	end)
end
function Hud:clearSay()
	self:after("sub", 0, function() end)
	self.sub.TextTransparency = 1
end
-- 할 수 있는 일. list: { id, label, key }, on(a, 눌렀는가)
function Hud:acts(list, on)
	local k = if self.touch then "t" else "k"
	for _, a in list do
		k ..= "|" .. a.id .. a.label
	end
	if k == self.ak then
		return
	end
	self.ak = k
	for _, c in self.actsE:GetChildren() do
		if c:IsA("GuiObject") then
			c:Destroy()
		end
	end
	local t = self.touch
	self.actsE.AnchorPoint = if t then Vector2.new(1, 1) else Vector2.new(0.5, 0)
	self.actsE.Position = if t then UDim2.new(1, -30, 1, -124) else C(0.5, 0.6)
	local lay = self.actsE:FindFirstChildOfClass("UIListLayout")
	lay.HorizontalAlignment = if t then Enum.HorizontalAlignment.Right else Enum.HorizontalAlignment.Center
	lay.VerticalAlignment = if t then Enum.VerticalAlignment.Bottom else Enum.VerticalAlignment.Top
	for i, a in list do
		local b = new("TextButton", {
			Text = if t then a.label else `[{a.key}]  {a.label}`, TextSize = 19, LayoutOrder = i, TextWrapped = false, AutomaticSize = Enum.AutomaticSize.X,
			Size = UDim2.fromOffset(60, if t then 58 else 38), BackgroundTransparency = if t then 0.5 else 1, Parent = self.actsE,
		}, { U.pad(22, 4), if t then U.round() else U.shadow() })
		if t then
			U.line(nil, 0.58).Parent = b
		end
		local down = false
		local function set(v)
			return function()
				if down ~= v then
					down = v
					on(a, v)
					if t then
						b.BackgroundColor3 = if v then U.red else U.ink
					end
				end
			end
		end
		b.MouseButton1Down:Connect(set(true))
		b.MouseButton1Up:Connect(set(false))
		b.MouseLeave:Connect(set(false))
	end
end
function Hud:mash(v: number?)
	self.mashE.Visible = v ~= nil
	if v then
		self.mashV.Size = C(math.clamp(v, 0, 1), 1)
	end
end
function Hud:title(t, d: number?)
	self.cardT.Text, self.cardS.Text, self.card.Visible = t[1], t[2] or "", true
	self.cardT.TextTransparency, self.cardS.TextTransparency = 1, 1
	fade(self.cardT, 1.5, { TextTransparency = 0 })
	fade(self.cardS, 1.5, { TextTransparency = 0 })
	self:after("card", d or 5, function()
		fade(self.cardT, 1.5, { TextTransparency = 1 })
		fade(self.cardS, 1.5, { TextTransparency = 1 })
		self:after("card", 1.6, function()
			self.card.Visible = false
		end)
	end)
end
-- 먹그림(할머니의 이야기). 그림 ink1~ink5를 images에 넣으면 보인다
function Hud:inkCard(n: number)
	if n == (self.inkN or 0) then
		return
	end
	self.inkN = n
	if self.inkE then
		local old = self.inkE
		self.inkE = nil
		fade(old, 1.1, { BackgroundTransparency = 1, ImageTransparency = 1 })
		task.delay(1.2, function()
			old:Destroy()
		end)
	end
	if n > 0 then
		local id = A.image("ink" .. n)
		self.inkE = new("ImageLabel", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.5), Size = C(1.02, 1.02), Image = id or "", ScaleType = Enum.ScaleType.Crop, BackgroundColor3 = Color3.fromRGB(10, 8, 6), ImageTransparency = 1, Parent = self.over })
		fade(self.inkE, 1.1, { BackgroundTransparency = 0, ImageTransparency = 0 })
		TweenService:Create(self.inkE, TweenInfo.new(13, Enum.EasingStyle.Linear), { Size = C(1.13, 1.13) }):Play()
	end
end
-- 막대 한 개: 회색 몸통에 붉은 끝. d는 0~7
local function stroke(parent: Instance, x: number, y: number, d: number, len: number, w: number, body: Color3, tip: Color3)
	local a = d * 45
	local rad = math.rad(a)
	local function seg(from: number, to: number, c: Color3)
		local m, l = (from + to) / 2, to - from
		new("Frame", {
			AnchorPoint = Vector2.one * 0.5, Position = UDim2.new(x, math.sin(rad) * m * len, y, -math.cos(rad) * m * len), Rotation = a,
			Size = UDim2.fromOffset(w, l * len), BackgroundColor3 = c, BackgroundTransparency = 0.08, Parent = parent,
		}, { U.round(w * 0.4) })
	end
	seg(-1, 0.52, body)
	seg(0.5, 1, tip)
end
-- 반쪽 그림: 여섯 자리 가운데 셋만 그려져 있고 나머지는 먹으로 뭉갰다. known: { {자리(1~6), 방향} … }
function Hud:drawPaper(known, text: string)
	if self.paperE then
		self.paperE:Destroy()
	end
	local e = new("TextButton", { Size = C(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = 0.45, Visible = false, Parent = self.over })
	local p = new("Frame", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.48), Size = UDim2.fromOffset(400, 500), Rotation = -1.2, BackgroundColor3 = Color3.fromRGB(185, 163, 119), BackgroundTransparency = 0, Parent = e }, {
		new("UIGradient", { Rotation = 70, Color = ColorSequence.new(Color3.fromRGB(255, 246, 226), Color3.fromRGB(196, 178, 150)) }),
		new("UIScale", {}),
	})
	p.Name = "Paper"
	new("Frame", { Position = C(0.16, 0.13), Size = C(0.68, 0.67), Parent = p }, { new("UIStroke", { Color = Color3.fromRGB(28, 20, 12), Thickness = 3, Transparency = 0.25 }) })
	local has, R = {}, Random.new(5)
	for _, k in known do
		has[k[1]] = k[2]
	end
	for i = 1, 6 do
		local x, y = if i % 2 == 0 then 0.66 else 0.34, 0.24 + ((i - 1) // 2) * 0.22
		if has[i] then
			stroke(p, x, y, has[i], 37, 9, Color3.fromRGB(26, 19, 12), Color3.fromRGB(128, 22, 12))
		else
			for _ = 1, 11 do
				new("Frame", { AnchorPoint = Vector2.one * 0.5, Position = UDim2.new(x, R:NextInteger(-20, 20), y, R:NextInteger(-18, 18)), Size = UDim2.fromOffset(R:NextInteger(44, 72), R:NextInteger(12, 20)), Rotation = R:NextInteger(0, 180), BackgroundColor3 = Color3.fromRGB(16, 12, 9), BackgroundTransparency = 0.12, Parent = p }, { U.round() })
			end
		end
	end
	new("TextLabel", { Text = text, FontFace = U.title, TextSize = 26, TextColor3 = Color3.fromRGB(24, 17, 10), Position = C(0, 0.84), Size = C(1, 0.1), Parent = p })
	new("TextLabel", { Name = "Close", Text = "닫으려면 누르세요", TextSize = 15, TextColor3 = U.dim, AnchorPoint = Vector2.new(0.5, 1), Position = C(0.5, 0.98), Size = UDim2.fromOffset(300, 26), Parent = e })
	e.Activated:Connect(function()
		if self.pm == 1 and self.onPaper then
			self.onPaper()
		end
	end)
	self.paperE = e
end
-- m: 0 닫기, 1 손에 들고 보기, 2 컷신
function Hud:showPaper(m: number)
	self.pm = m
	if self.paperE then
		self.paperE.Visible, self.paperE.Active = m > 0, m == 1
		self.paperE.Close.Visible = m == 1
		-- 컷신에서는 아래에 자막이 나오니 조금 작게, 위로 올린다
		local p = self.paperE.Paper
		p.UIScale.Scale, p.Position = if m == 2 then 0.84 else 1, C(0.5, if m == 2 then 0.42 else 0.48)
	end
end
function Hud:note(on: boolean)
	if on and not self.noteE then
		local n = self.st.note
		self.noteE = new("Frame", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.45), Size = UDim2.fromOffset(430, 280), Rotation = -2, BackgroundColor3 = Color3.fromRGB(190, 170, 130), BackgroundTransparency = 0, Parent = self.over })
		for i, t in n do
			new("TextLabel", { Text = t, FontFace = U.title, TextSize = 25, TextColor3 = Color3.fromRGB(36, 26, 16), Position = C(0.08, 0.1 + (i - 1) * 0.27), Size = C(0.84, 0.25), TextXAlignment = if i == 3 then Enum.TextXAlignment.Right else Enum.TextXAlignment.Left, Parent = self.noteE })
		end
	end
	if self.noteE then
		self.noteE.Visible = on
	end
end
function Hud:dream(on: boolean)
	if on and not self.drE then
		self.drE = new("Frame", { Size = C(1, 1), BackgroundColor3 = Color3.fromRGB(26, 5, 5), BackgroundTransparency = 0.12, Parent = self.over })
		new("ImageLabel", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.42), Size = UDim2.fromOffset(300, 300), Image = A.image("crest") or "", ImageTransparency = 0.3, Parent = self.drE })
	end
	if self.drE then
		self.drE.Visible = on
	end
end
-- bx: 방울이 있는 쪽(화면 비율 0~1). 없으면 nil
function Hud:eyes(bx: Vector2?)
	self.bell.Visible = bx ~= nil
	if bx then
		self.bell.Position = C(bx.X, bx.Y)
	end
end
function Hud:time(v: number?)
	self.timeE.Visible = v ~= nil
	if v then
		self.timeU.Size = C(math.clamp(v, 0, 1), 1)
		self.timeU.BackgroundColor3 = if v < 0.2 then Color3.fromRGB(214, 69, 44) elseif v < 0.5 then Color3.fromRGB(201, 138, 90) else Color3.fromRGB(207, 198, 178)
	end
end
-- 그림이 화면을 덮는 동안 자막 테두리를 더 진하게
function Hud:heavy()
	-- UIStroke는 글자와 따로 남으므로 글자가 옅어지는 만큼 테두리도 옅게 한다
	for _, q in self.soft do
		q.s.Transparency = 1 - (1 - q.a) * (1 - q.t.TextTransparency)
	end
	local on = (self.inkN or 0) > 0 or (self.pm or 0) > 0 or (self.noteE ~= nil and self.noteE.Visible)
	self.soft[1].a, self.subS.Thickness = if on then 0 else 0.35, if on then 2.6 else 2
end
function Hud:seen()
	local e = new("TextLabel", { Text = self.st.notices.seen, FontFace = U.title, TextSize = 46, TextColor3 = Color3.fromRGB(220, 235, 242), Size = C(1, 1), BackgroundColor3 = Color3.fromRGB(120, 160, 190), BackgroundTransparency = 0.85, ZIndex = 8, Parent = self.root }, { U.shadow(2) })
	task.delay(3.6, function()
		fade(e, 1.5, { TextTransparency = 1, BackgroundTransparency = 1 })
		fade(e:FindFirstChildOfClass("UIStroke"), 1.5, { Transparency = 1 })
		task.wait(1.6)
		e:Destroy()
	end)
end
-- 여섯 막대가 한순간 스친다. l: 방향 여섯
function Hud:flash(l)
	local soft = self.S.flash
	local e = new("Frame", { Size = C(1, 1), BackgroundColor3 = Color3.new(0, 0, 0), BackgroundTransparency = if soft then 0.65 else 0.45, ZIndex = 8, Parent = self.root })
	local p = new("Frame", { AnchorPoint = Vector2.one * 0.5, Position = C(0.5, 0.5), Size = UDim2.fromOffset(420, 520), Parent = e })
	for i, d in l do
		stroke(p, if i % 2 == 0 then 0.68 else 0.32, 0.2 + ((i - 1) // 2) * 0.3, d, 56, 13, Color3.fromRGB(214, 204, 186), Color3.fromRGB(214, 44, 24))
	end
	task.delay(if soft then 1.5 else 0.76, function()
		e:Destroy()
	end)
end
-- ── 막대 놓기 ── g: Game
function Hud:openBox(g)
	local b = self.boxE
	b:ClearAllChildren()
	b.Visible = true
	self.slots = {}
	for i = 1, 6 do
		local s = new("TextButton", { AnchorPoint = Vector2.one * 0.5, Size = UDim2.fromOffset(72, 72), Parent = b }, { U.round(), U.line(nil, 1) })
		s.Activated:Connect(function()
			g:pickSlot(i)
		end)
		self.slots[i] = s
	end
	local bar = new("Frame", { AnchorPoint = Vector2.new(0.5, 1), Position = UDim2.new(0.5, 0, 1, -22), Size = UDim2.fromOffset(420, 66), Parent = b }, { U.list(16, Enum.FillDirection.Horizontal) })
	local function mk(text: string, w: number, order: number, f)
		local o = U.button(text, { Size = UDim2.fromOffset(w, 64), LayoutOrder = order, BackgroundTransparency = 0.38, Parent = bar }, f)
		return o
	end
	mk("왼쪽으로", 104, 1, function()
		g:turn(-1)
	end)
	self.go = mk("놓는다", 130, 2, function()
		g:placeStick()
	end)
	self.go.BackgroundColor3 = Color3.fromRGB(120, 30, 18)
	mk("오른쪽으로", 104, 3, function()
		g:turn(1)
	end)
	U.button("그림을 본다", { Size = UDim2.fromOffset(150, 44), AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 22, 1, -80), Parent = b }, function()
		g:togglePaper()
	end)
	U.button("물러선다", { Size = UDim2.fromOffset(150, 44), AnchorPoint = Vector2.new(0, 1), Position = UDim2.new(0, 22, 1, -26), Parent = b }, function()
		g:closeBox()
	end)
	self.left = new("TextLabel", { TextColor3 = U.dim, AnchorPoint = Vector2.new(1, 1), Position = UDim2.new(1, -28, 1, -42), Size = UDim2.fromOffset(220, 30), TextXAlignment = Enum.TextXAlignment.Right, Parent = b }, { U.shadow() })
end
function Hud:closeBox()
	self.boxE.Visible = false
	self.boxE:ClearAllChildren()
	self.slots = nil
end
-- pts: 여섯 자리의 화면 위치(픽셀)
function Hud:boxTick(pts, slot: number, b)
	if not self.slots then
		return
	end
	for i, s in self.slots do
		s.Position = UDim2.fromOffset(pts[i].X / self.scale.k, pts[i].Y / self.scale.k)
		s:FindFirstChildOfClass("UIStroke").Transparency = if i == slot then 0.5 else 1
		s.Visible = b.s[i] == 0
	end
	self.left.Text = if b.t > 0 then "남은 막대 " .. b.t else "놓을 막대가 없다"
	self.go.TextTransparency = if b.t > 0 then 0 else 0.6
end
return Hud
