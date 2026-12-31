--!nonstrict
-- 로비 화면: 시작하기 전에 → 에피소드 고르기 → 방. 서버가 보낸 방의 모습을 그대로 그린다.
local Episodes = require("@game/ReplicatedStorage/Shared/Episodes")
local Net = require("@game/ReplicatedStorage/Shared/Net")
local A = require("../lib/Assets")
local U = require("../lib/Ui")
local new = U.new
local Menu = {}
Menu.__index = Menu
function Menu.new(set, panels, sound)
	local self = setmetatable({ S = set, panels = panels, sound = sound, ep = Episodes.list[1], page = "warn", room = nil, fold = false }, Menu)
	self.gui, self.root, self.scale = U.screen("Lobby", 20)
	self.box = new("Frame", { Size = UDim2.fromScale(1, 1), Parent = self.root })
	self.msg = new("TextLabel", { AnchorPoint = Vector2.new(0.5, 0), Position = UDim2.new(0.5, 0, 0, 64), Size = UDim2.new(0.8, 0, 0, 60), Visible = false, ZIndex = 5, Parent = self.root }, { U.shadow(2) })
	return self
end
function Menu:show(on: boolean)
	self.gui.Enabled = on
	if on then
		self:draw()
	else
		self.panels:close()
	end
end
function Menu:say(t: string?)
	self.msg.Visible = t ~= nil
	if t then
		self.msg.Text = t
		self.mn = (self.mn or 0) + 1
		local n = self.mn
		task.delay(5, function()
			if self.mn == n then
				self.msg.Visible = false
			end
		end)
	end
end
-- 서버가 보낸 방의 모습
function Menu:state(room, msg: string?)
	local was = self.room
	self.room = room
	if room then
		self.page, self.fold = "room", false
	elseif self.page == "room" or self.page == "busy" then
		self.page = "main"
	end
	if not was and room then
		self.panels:close()
	end
	self:say(msg)
	self:draw()
end
local function send(a)
	Net.Party:FireServer(a)
end
function Menu:go(page: string)
	self.sound("ok")
	self.page = page
	self:draw()
end
function Menu:draw()
	self.box:ClearAllChildren()
	if self.page == "warn" then
		return self:warn()
	end
	self.panels:close()
	if self.fold then
		U.button("메뉴", { Position = UDim2.new(0, 24, 0, U.top(self.scale.k)), Size = UDim2.fromOffset(110, 46), Parent = self.box }, function()
			self.fold = false
			self:draw()
		end)
		return
	end
	local shade = new("Frame", { Size = UDim2.fromScale(1, 1), Parent = self.box })
	U.wide(new("Frame", { Size = UDim2.fromScale(1, 1), ZIndex = 0, BackgroundColor3 = Color3.fromRGB(4, 6, 9), BackgroundTransparency = 0.15, Parent = shade }, {
		new("UIGradient", { Transparency = NumberSequence.new({ NumberSequenceKeypoint.new(0, 0), NumberSequenceKeypoint.new(0.45, 0.35), NumberSequenceKeypoint.new(1, 1) }) }),
	}))
	-- 휴대폰이나 작은 창처럼 낮은 화면에서는 제목을 왼쪽에 따로 두어 단추가 한눈에 보이게 한다
	local top = U.top(self.scale.k)
	self.low = workspace.CurrentCamera.ViewportSize.Y / self.scale.k < 780
	local list = U.list(10, nil, Enum.HorizontalAlignment.Left)
	list.VerticalAlignment = Enum.VerticalAlignment.Top -- 가운데로 두면 화면보다 길 때 위가 잘린다
	local col = new("ScrollingFrame", {
		Position = UDim2.new(0, 48, 0, top), Size = UDim2.new(1, -60, 1, -top - 10), CanvasSize = UDim2.new(), AutomaticCanvasSize = Enum.AutomaticSize.Y,
		ScrollBarThickness = 0, ScrollBarImageTransparency = 1, ScrollingDirection = Enum.ScrollingDirection.Y, Parent = shade,
	}, { list, new("UISizeConstraint", { MaxSize = Vector2.new(420, 4000) }) })
	self.col, self.n = col, 0
	if self.page == "room" and self.room then
		self:drawRoom()
	elseif self.page == "code" then
		self:drawCode()
	elseif self.page == "busy" then
		self:label("옮기는 중입니다…", 22)
	else
		self:drawMain()
	end
end
function Menu:label(t: string, size: number, props)
	self.n += 1
	local l = new("TextLabel", {
		Text = t, TextSize = size, Size = UDim2.new(1, 0, 0, 0), AutomaticSize = Enum.AutomaticSize.Y, TextXAlignment = Enum.TextXAlignment.Left, LayoutOrder = self.n, Parent = self.col,
	}, { U.shadow() })
	for k, v in props or {} do
		l[k] = v
	end
	return l
end
function Menu:btn(t: string, f, main: boolean?)
	self.n += 1
	local b = U.button(t, { LayoutOrder = self.n, Size = UDim2.new(0, 300, 0, if self.low then 44 else 50), Parent = self.col }, f)
	if main then
		b.BackgroundColor3, b.BackgroundTransparency = Color3.fromRGB(120, 30, 18), 0.2
	end
	return b
end
function Menu:warn()
	self.panels:open("시작하기 전에", {
		{ text = "이어폰을 끼고, 어두운 곳에서 하기를 권합니다." },
		{ text = "갑작스러운 소리와 어두운 화면, 쫓기는 장면이 있습니다. 심장이 약하거나 빛에 민감하면 설정에서 번쩍임과 멀미를 줄일 수 있습니다." },
		{ button = "알겠습니다", main = true, f = function()
			self:go(if self.room then "room" else "main")
		end },
		{ button = "설정", f = function()
			self.panels:settings(function()
				self:draw()
			end)
		end },
	})
end
function Menu:drawMain()
	local e = self.ep
	local img = A.image("title")
	if img and e.id == "kankandara" then
		self.n += 1
		new("ImageLabel", { Image = img, Size = UDim2.fromOffset(92, 260), Position = UDim2.new(0, 40, 0, U.top(self.scale.k) + 20), ScaleType = Enum.ScaleType.Fit, LayoutOrder = self.n, Parent = if self.low then self.col.Parent else self.col })
		if self.low then
			self.col.Position += UDim2.fromOffset(108, 0)
			self.col.Size -= UDim2.fromOffset(108, 0)
		end
	else
		self:label(e.title, 58, { FontFace = U.title })
	end
	self:label(`{e.number}편 · {e.sub}`, 15, { TextColor3 = U.dim })
	self:label(e.about, 17)
	-- 편이 둘 이상이면 고르는 줄이 생긴다
	if #Episodes.list > 1 then
		self.n += 1
		local row = new("Frame", { Size = UDim2.new(1, 0, 0, 44), LayoutOrder = self.n, Parent = self.col }, { U.list(8, Enum.FillDirection.Horizontal, Enum.HorizontalAlignment.Left) })
		for i, q in Episodes.list do
			local b = U.button(q.number .. "편", { Size = UDim2.fromOffset(70, 42), LayoutOrder = i, Parent = row }, function()
				self.ep = q
				self:draw()
			end)
			b.BackgroundColor3 = if q == e then Color3.fromRGB(150, 140, 120) else U.ink
		end
	end
	if e.ready then
		self:btn("혼자 하기", function()
			self:go("busy")
			send({ a = "solo", ep = e.id })
		end, true)
		self:btn("방 만들기", function()
			self.sound("ok")
			send({ a = "create", ep = e.id })
		end)
		self:btn("코드로 들어가기", function()
			self:go("code")
		end)
	else
		self:label("아직 준비하고 있습니다.", 18, { TextColor3 = U.dim })
	end
	self:btn("설정", function()
		self.sound("ok")
		self.panels:settings(function()
			self:draw()
		end)
	end)
	self:btn("만든 사람들", function()
		self.sound("ok")
		self.panels:credits(function()
			self:draw()
		end)
	end)
	self:btn("둘러보기", function()
		self.sound("ok")
		self.fold = true
		self:draw()
	end)
end
function Menu:drawCode()
	self:label("코드로 들어가기", 28, { FontFace = U.title })
	self:label("방을 만든 사람에게 다섯 자리 코드를 물어보세요.", 17)
	self.n += 1
	local t = new("TextBox", {
		PlaceholderText = "코드", PlaceholderColor3 = U.dim, TextSize = 30, Size = UDim2.fromOffset(300, 64), BackgroundTransparency = 0.4, ClearTextOnFocus = false, TextWrapped = false,
		LayoutOrder = self.n, Parent = self.col,
	}, { U.round(6), U.line(nil, 0.5) })
	t:GetPropertyChangedSignal("Text"):Connect(function()
		local s = string.sub(string.gsub(string.upper(t.Text), "[^A-Z0-9]", ""), 1, 5)
		if s ~= t.Text then
			t.Text = s
		end
	end)
	self:btn("들어가기", function()
		self.sound("ok")
		send({ a = "join", code = t.Text })
	end, true)
	self:btn("돌아가기", function()
		self:go("main")
	end)
end
function Menu:drawRoom()
	local r, me = self.room, game:GetService("Players").LocalPlayer.UserId
	local e = Episodes.byId[r.ep]
	self:label(`{e.number}편 {e.title}`, 18, { TextColor3 = U.dim })
	self:label("방 코드", 16, { TextColor3 = U.dim })
	self:label(r.code, 52, { FontFace = U.bold })
	local mine, all = nil, true
	for _, q in r.members do
		if q.id == me then
			mine = q
		end
		all = all and q.ready
	end
	for i = 1, r.max do
		local q = r.members[i]
		local role = e.roles[e.seats[i]]
		if q then
			self:label(`{q.name}  —  {role}{if q.host then "  · 방장" elseif q.ready then "  · 준비됨" else "  · 준비 중"}`, 19)
		else
			self:label(`빈자리  —  {role} (AI가 대신합니다)`, 17, { TextColor3 = U.dim })
		end
	end
	if r.busy then
		return self:label("시작하는 중입니다…", 20)
	end
	if mine and mine.host then
		local b = self:btn(if all then "시작" else "모두 준비하면 시작할 수 있습니다", function()
			self.sound("ok")
			send({ a = "start" })
		end, all)
		b.TextSize = if all then 21 else 16
	elseif mine then
		self:btn(if mine.ready then "준비 취소" else "준비", function()
			self.sound("ok")
			send({ a = "ready", on = not mine.ready })
		end, not mine.ready)
	end
	self:btn("나가기", function()
		self.sound("ok")
		send({ a = "leave" })
	end)
	self:btn("둘러보기", function()
		self.fold = true
		self:draw()
	end)
end
return Menu
