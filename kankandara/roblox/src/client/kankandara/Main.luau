--!nonstrict
-- 〈칸칸다라〉의 화면 쪽 입구. 바깥(client/Main)은 여기 있는 함수만 부른다.
-- 새 에피소드를 만들 때는 같은 이름의 함수를 갖춘 모듈을 하나 더 만들면 된다:
-- new(set), begin(state), event(list, T), snap(b), frame(dt), stop(), backdrop(on), backdropFrame(dt, 카메라 자리), quality(q)
local Config = require("@game/ReplicatedStorage/Shared/Config")
local Units = require("@game/ReplicatedStorage/Shared/Units")
local World = require("@game/ReplicatedStorage/Shared/kankandara/World")
local A = require("../lib/Assets")
local Input = require("../lib/Input")
local Hud = require("../ui/Hud")
local Panels = require("../ui/Panels")
local Audio = require("./Audio")
local Avatar = require("./Avatar")
local Forest = require("./Forest")
local Game = require("./Game")
local Mood = require("./Mood")
local Rooms = require("./Rooms")
local Session = require("./Session")
local Stage = require("./Stage")
local K = Units.K
local D = {
	rules = require("@game/ReplicatedStorage/Shared/kankandara/data/Rules"),
	story = require("@game/ReplicatedStorage/Shared/kankandara/data/Story"),
	house = require("@game/ReplicatedStorage/Shared/kankandara/data/House"),
	map = require("@game/ReplicatedStorage/Shared/kankandara/data/Map"),
}
local Main = {}
Main.__index = Main
function Main.new(set, q)
	local self = setmetatable({ set = set, D = D, wait = {} }, Main)
	local w = World.new(D.map, D.house, D.rules, { nav = false })
	self.W, self.F, self.St = w, Forest.new(w, q), Stage.new(w)
	self.H, self.C = Rooms.new("house"), Rooms.new("class")
	self.ui, self.A, self.input = Hud.new(set, D.story), Audio.new(set, w), Input.new(set)
	self.panels = Panels.new(set, function(k)
		if self.onSet then
			self.onSet(k)
		end
	end)
	self.g = Game.new({ D = D, W = w, F = self.F, St = self.St, H = self.H, C = self.C, ui = self.ui, A = self.A, input = self.input, Set = set })
	self.g.onResult = function(e)
		self:result(e)
	end
	self:wire()
	self:meet({ game:GetService("Players").LocalPlayer })
	if next(A.missing) then
		local n = 0
		for _ in A.missing do
			n += 1
		end
		warn("[Assets] 찾지 못한 모델 " .. n .. "개. INSTALL.md의 검사 단계를 다시 해 주세요.")
	end
	return self
end
-- 함께할 사람들의 아바타를 미리 받아 둔다
function Main:meet(list: { Player })
	if Config.body == "avatar" then
		for _, p in list do
			Avatar.load(p.UserId)
		end
	end
end
function Main:wire()
	local g, h, ui = self.g, self.input.h, self.ui
	local function skip()
		if g.live and g.cuts.cur and not g.skipped then
			g.skipped = true
			g.ss:act({ a = "skip" })
		end
	end
	local function live(f)
		return function(down)
			if g.live and not (g.pause and f ~= skip) then
				f(down)
			end
		end
	end
	local function down(f)
		return live(function(d)
			if d then
				f()
			end
		end)
	end
	ui.bl.Activated:Connect(live(function()
		g:toggleLight()
	end))
	ui.bp.Activated:Connect(live(function()
		g:togglePaper()
	end))
	ui.bm.Activated:Connect(function()
		self:pause(true)
	end)
	ui.skipE.Activated:Connect(skip)
	h.F, h.ButtonY = down(function() g:toggleLight() end), down(function() g:toggleLight() end)
	h.R, h.ButtonB = down(function() g:togglePaper() end), down(function() g:togglePaper() end)
	h.Mouse = live(function(d)
		if not g.boxOn and not g.paperOn then
			g:key("E", d)
		end
	end)
	h.E = live(function(d)
		if g.boxOn then
			if d then
				g:turn(1)
			end
		else
			g:key("E", d)
		end
	end)
	h.ButtonX = h.E
	h.Q = live(function(d)
		if g.boxOn then
			if d then
				g:turn(-1)
			end
		else
			g:key("Q", d)
		end
	end)
	h.ButtonL1 = h.Q
	for i, n in { "One", "Two", "Three", "Four", "Five", "Six" } do
		h[n] = down(function()
			if g.boxOn then
				g:pickSlot(i)
			else
				g:key(tostring(i), true)
			end
		end)
	end
	h.Space = down(function()
		if g.cuts.cur then
			skip()
		elseif g.boxOn then
			g:placeStick()
		end
	end)
	h.Return, h.ButtonA = h.Space, h.Space
	-- Esc는 로블록스 메뉴가 쓴다. 우리 메뉴는 P(또는 화면의 단추)
	h.P = function(d)
		if not d or not g.live then
			return
		end
		if g.paperOn then
			g:togglePaper(false)
		elseif g.boxOn then
			g:closeBox()
		else
			self:pause(not g.pause)
		end
	end
	h.ButtonSelect = h.P
end
function Main:pause(on: boolean)
	local g = self.g
	if not g.live or g.over or g.pause == on then
		return
	end
	g.pause = on
	self.input.free = on or g.boxOn or g.paperOn
	if not on then
		return self.panels:close()
	end
	local function show()
		self.panels:open("잠시", {
			{ text = "다른 사람과 함께 하는 동안에도 시간은 흐릅니다." },
			{ button = "계속하기", main = true, f = function() self:pause(false) end },
			{ button = "설정", f = function() self.panels:settings(show) end },
			{ button = "로비로 나가기", f = function()
				g.ss:act({ a = "quit" })
			end },
		})
	end
	show()
end
-- 엔딩 화면(이야기 전체를 열었을 때)
function Main:result(e)
	local R, ed, list = D.story.result, D.story.endings[e.e], {}
	table.insert(list, { text = ed.sub })
	for _, q in e.res do
		local k = if q.seen then "seen" elseif q.lost then "lost" elseif q.taken then "taken" else "safe"
		table.insert(list, { text = require("@game/ReplicatedStorage/Shared/lib/Math").fillText(R[k], { S = q.name }) })
	end
	table.insert(list, { button = "로비로", main = true, f = function()
		self.g.ss:act({ a = "quit" })
	end })
	self.input.free = true
	self.panels:open(ed.name, list, true)
end
function Main:begin(st)
	self:backdrop(false)
	self.A:titleOff()
	self.g:begin(Session.new(st.me, st.first), st.ids)
	local w = self.wait
	self.wait = {}
	for _, e in w do
		self.g:ev(e)
	end
end
function Main:event(list)
	for _, e in list do
		if self.g.live then
			self.g:ev(e)
		else
			table.insert(self.wait, e) -- 시작 신호보다 먼저 온 일
		end
	end
end
function Main:snap(b: buffer)
	if self.g.live then
		self.g.ss:snap(b)
	end
end
function Main:stop()
	self.wait = {}
	if self.g.live then
		self.g.ss:close()
		self.panels:close()
		self.g:stop()
	end
end
function Main:frame(dt: number)
	if self.g.live then
		self.input:step(dt)
		self.g:frame(dt)
		self.A:step(dt)
	end
end
-- ── 로비 배경: 산 입구 ──
function Main:backdrop(on: boolean)
	if on then
		self.H:show(false)
		self.C:show(false)
		self.F:show(true)
		self.St:show(true)
		self.St:lead(false)
		self.g.sceneKind = ""
		Mood.set("night1")
		self.F.last = nil
		self.t = 0
		self.A:titleOn()
	end
	if on and not self.lamps then
		self.lamps = {}
		local cx, cz = self.W:trailAt(7)
		for i, q in { { -2.4, -3.0 }, { 2.7, 1.2 } } do
			local x, z = cx + q[1], cz + q[2]
			local y = self.W:ground(x, z)
			local n = A.node(nil)
			A.item(n, "stake", CFrame.new(x, y - 0.1, z), Vector3.new(1, 1.7, 1))
			local l = A.item(n, "chochin", CFrame.new(x, y + 1.62, z))
			self.g:glowing(l)
			local p = self.g:lightPart("PointLight")
			p.p.CFrame = CFrame.new(Vector3.new(x, y + 1.35, z) * K)
			p.l.Color, p.l.Range, p.l.Enabled = Mood.split(3.0, 1.55, 0.55), 40, true
			self.lamps[i] = { n = n, l = p }
		end
		self.lampF = Instance.new("Folder")
		self.lampF.Name = "LobbyLamps"
		for _, l in self.lamps do
			l.l.p.Parent = self.lampF
			l.n:sync(self.lampF)
		end
	end
	if self.lampF then
		self.lampF.Parent = if on then workspace else nil
	end
end
function Main:backdropFrame(dt: number, at: Vector3)
	self.t += dt
	local p = at / K
	self.F:update(p.X, p.Z)
	for i, l in self.lamps do
		l.l.l.Brightness = 3.0 * Mood.TUNE.point * (0.92 + 0.08 * math.sin(self.t * 11 + i) * math.sin(self.t * 4.3))
	end
	self.A.lpos = p
	if math.random() < dt * 0.05 then
		self.A:titleBell(p + Vector3.new(math.random() * 16 - 8, 1, -14))
	end
	self.A:step(dt)
end
function Main:quality(q)
	self.F:quality(q)
	for i, s in self.g.spots do
		s.l.Shadows = i == 1 and q.shadow
	end
end
function Main:volume()
	self.A:setVol()
	Mood.light(self.set.bright)
end
Main.playUntil = Config.playUntil
return Main
