--!nonstrict
-- 가운데에 뜨는 창: 글과 단추, 설정, 만든 사람들. 로비와 놀이 중에 함께 쓴다.
local U = require("../lib/Ui")
local Credits = require("@game/ReplicatedStorage/Shared/Credits")
local new = U.new
local Panels = {}
Panels.__index = Panels
function Panels.new(set, onSet: (string) -> ())
	local self = setmetatable({ S = set, onSet = onSet }, Panels)
	self.gui, self.root = U.screen("Panels", 30)
	self.gui.Enabled = false
	return self
end
function Panels:close()
	self.gui.Enabled = false
	self:clear()
end
function Panels:clear()
	for _, c in self.root:GetChildren() do
		if not c:IsA("UIScale") then
			c:Destroy()
		end
	end
end
-- 바탕과 스크롤되는 세로 줄을 만든다
function Panels:sheet(title: string, black: boolean?, width: number?)
	self:clear()
	self.gui.Enabled = true
	local shade = new("TextButton", { Size = UDim2.fromScale(1, 1), Parent = self.root })
	U.wide(new("Frame", { Size = UDim2.fromScale(1, 1), ZIndex = 0, BackgroundColor3 = if black then Color3.new(0, 0, 0) else Color3.fromRGB(4, 6, 9), BackgroundTransparency = if black then 0 else 0.22, Parent = shade }))
	local s = new("ScrollingFrame", {
		AnchorPoint = Vector2.new(0.5, 0.5), Position = UDim2.fromScale(0.5, 0.5), Size = UDim2.new(0.92, 0, 0.94, 0), CanvasSize = UDim2.new(),
		AutomaticCanvasSize = Enum.AutomaticSize.Y, ScrollBarThickness = 4, ScrollBarImageColor3 = U.dim, ScrollingDirection = Enum.ScrollingDirection.Y, Parent = shade,
	}, { new("UISizeConstraint", { MaxSize = Vector2.new(width or 560, 2000) }) })
	local lay = U.list(14)
	lay.Parent = s
	U.pad(10, 30).Parent = s
	new("TextLabel", { Text = title, FontFace = U.title, TextSize = 32, Size = UDim2.new(1, 0, 0, 52), LayoutOrder = 0, Parent = s })
	self.order = 1
	return s
end
function Panels:text(s, t: string, props)
	self.order += 1
	local l = new("TextLabel", { Text = t, TextSize = 18, LineHeight = 1.25, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, LayoutOrder = self.order, Parent = s })
	for k, v in props or {} do
		l[k] = v
	end
	return l
end
function Panels:btn(s, t: string, f, main: boolean?)
	self.order += 1
	local b = U.button(t, { LayoutOrder = self.order, Size = UDim2.fromOffset(280, 52), Parent = s }, f)
	if main then
		b.BackgroundColor3, b.BackgroundTransparency = Color3.fromRGB(120, 30, 18), 0.25
	end
	return b
end
-- list: { text } 또는 { button, f, main }
function Panels:open(title: string, list, black: boolean?)
	local s = self:sheet(title, black)
	for _, e in list do
		if e.button then
			self:btn(s, e.button, e.f, e.main)
		else
			self:text(s, e.text, e.props)
		end
	end
end
local ROWS = {
	{ "q", "화질", { { "auto", "자동" }, { "low", "낮음" }, { "mid", "보통" }, { "high", "높음" } } },
	{ "sens", "시점 감도", { 0.3, 2.5, 0.1 } },
	{ "bright", "밝기", { 0.7, 1.8, 0.1 } },
	{ "vol", "소리", { 0, 1, 0.1 } },
	{ "flash", "번쩍임 줄이기", { { false, "끔" }, { true, "켬" } } },
	{ "motion", "멀미 줄이기", { { false, "끔" }, { true, "켬" } } },
}
function Panels:settings(back: () -> ())
	local s, S = self:sheet("설정"), self.S
	for _, r in ROWS do
		self.order += 1
		local row = new("Frame", { Size = UDim2.new(1, 0, 0, 48), LayoutOrder = self.order, Parent = s })
		new("TextLabel", { Text = r[2], Size = UDim2.new(0.36, 0, 1, 0), TextXAlignment = Enum.TextXAlignment.Left, Parent = row })
		local box = new("Frame", { Position = UDim2.fromScale(0.38, 0), Size = UDim2.fromScale(0.62, 1), Parent = row }, { U.list(8, Enum.FillDirection.Horizontal, Enum.HorizontalAlignment.Right) })
		local key, o = r[1], r[3]
		if type(o[1]) == "table" then
			local all = {}
			local function paint()
				for i, q in o do
					all[i].BackgroundColor3 = if S[key] == q[1] then Color3.fromRGB(150, 140, 120) else U.ink
				end
			end
			for i, q in o do
				all[i] = U.button(q[2], { Size = UDim2.new(1 / #o, -8, 0, 42), LayoutOrder = i, TextSize = 17, Parent = box }, function()
					S[key] = q[1]
					paint()
					self.onSet(key)
				end)
			end
			paint()
		else
			local val
			local function step(d: number)
				return function()
					S[key] = math.clamp(math.round((S[key] + d * o[3]) * 10) / 10, o[1], o[2])
					val.Text = math.round(S[key] * 100) .. "%"
					self.onSet(key)
				end
			end
			U.button("−", { Size = UDim2.fromOffset(48, 42), LayoutOrder = 1, TextSize = 24, Parent = box }, step(-1))
			val = new("TextLabel", { Text = math.round(S[key] * 100) .. "%", Size = UDim2.fromOffset(84, 42), LayoutOrder = 2, Parent = box })
			U.button("+", { Size = UDim2.fromOffset(48, 42), LayoutOrder = 3, TextSize = 24, Parent = box }, step(1))
		end
	end
	self:btn(s, "돌아가기", back, true)
end
function Panels:credits(back: () -> ())
	local s = self:sheet("만든 사람들", nil, 760)
	for _, q in Credits do
		self:text(s, q.title, { FontFace = U.bold, TextSize = 20, TextColor3 = U.name })
		for _, t in q.lines do
			self:text(s, t, { TextSize = if q.small then 14 else 16, TextXAlignment = if q.small then Enum.TextXAlignment.Left else Enum.TextXAlignment.Center })
		end
	end
	self:btn(s, "돌아가기", back, true)
end
return Panels
