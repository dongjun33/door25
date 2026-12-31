--!nonstrict
-- 한 판의 화면(웹판 src/client/game.js): 서버가 보낸 모습을 그리고, 내 몸을 움직이고, 할 수 있는 일을 보여 준다.
-- 무엇이 맞는지는 서버가 정한다. 여기서 보내는 것은 내 자리와 "이것을 하겠다"는 말뿐이다.
local ContentProvider = game:GetService("ContentProvider")
local Config = require("@game/ReplicatedStorage/Shared/Config")
local Units = require("@game/ReplicatedStorage/Shared/Units")
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Rigs = require("@game/ReplicatedStorage/Shared/kankandara/data/Rigs")
local A = require("../lib/Assets")
local Glow = require("../lib/Glow")
local S = require("../lib/Space")
local Avatar = require("./Avatar")
local Cuts = require("./Cuts")
local Human = require("./Human")
local KK = require("./KK")
local Mood = require("./Mood")
local Stage = require("./Stage")
local clamp, lerp, damp, smooth, wrapPi, turnTo, yawTo, fwd, dist2, polyDist, hypot = M.clamp, M.lerp, M.damp, M.smooth, M.wrapPi, M.turnTo, M.yawTo, M.fwd, M.dist2, M.polyDist, M.hypot
local v3, sin, cos, pi, abs, max, min, exp = Vector3.new, math.sin, math.cos, math.pi, math.abs, math.max, math.min, math.exp
local K, EY = Units.K, 1.42
local IDS = { "susumu", "hiroshi", "yutaka" }
local OTHERS = { "mother", "fumi", "man1", "man2" }
local NIGHT1 = { wait = true, trail = true, fence = true, approach = true, box = true, peek = true, chase1 = true, rescue = true }
-- 컷신에서 얼굴 옆에 켜는 빛
local KEY = { night1 = { 0.34, 0.46, 0.66 }, night2 = { 0.16, 0.2, 0.22 }, grey = { 0.22, 0.25, 0.29 }, dawn = { 0.5, 0.45, 0.38 }, day = { 0.9, 0.75, 0.42 } }
-- 사람이 없어도 되는 컷신
local EMPTY = { truth = true, endB = true, endC = true, final = true, night2 = true }

local Game = {}
Game.__index = Game
-- o: { D, W, F 숲, St 무대, H 집, C 교실, ui, A 소리, input, Set 설정 }
function Game.new(o)
	local self = setmetatable(o, Game)
	self.b = { x = 0, z = 150, yaw = 0, pitch = 0, side = "out", tele = -1, v = 0, bob = 0, sp = 0 }
	self.kind, self.live, self.t = "out", false, 0
	self.cam = workspace.CurrentCamera
	self.cuts = Cuts.new(self)
	self.folder = Instance.new("Folder")
	self.folder.Name = "Match"
	self.ch = {}
	-- 불빛: 손전등 셋, 둥근 빛 넷
	self.spots, self.points, self.fl, self.stk, self.life, self.lamps = {}, {}, {}, {}, {}, {}
	for i = 1, 3 do
		local p = self:lightPart("SpotLight")
		p.l.Angle, p.l.Range, p.l.Face, p.l.Shadows = 48, 60, Enum.NormalId.Front, i == 1 and self.F.q.shadow
		p.l.Color = Mood.split(8.2, 7.0, 4.9)
		self.spots[i] = p
		self.fl[i] = A.node(nil)
		A.item(self.fl[i], "flashlight", S.yaw(pi), 1, false)
		self.stk[i] = A.item(nil, "stick", nil, 1, false)
		self.life[i] = { g = Glow.new(self.folder), k = 0 }
	end
	for i = 1, 4 do
		self.points[i] = self:lightPart("PointLight")
	end
	for _, k in { "man1", "man2" } do
		self.lamps[k] = A.item(nil, "chochin", nil, 1, false)
		self:glowing(self.lamps[k])
	end
	self:glowing(self.St.exitLamp)
	return self
end
function Game:glowing(node) -- 등불의 종이는 스스로 빛난다
	local p = node.things[1]:mat("lampshade")
	if p then
		p.Material, p.Color = Enum.Material.Neon, Color3.fromRGB(190, 95, 35)
		for _, c in p:GetChildren() do
			if c:IsA("SurfaceAppearance") then
				c:Destroy()
			end
		end
	end
end
function Game:lightPart(class: string)
	local p = Instance.new("Part")
	p.Name, p.Size, p.Transparency, p.Anchored = class, Vector3.one * 0.05, 1, true
	p.CanCollide, p.CanTouch, p.CanQuery, p.CastShadow = false, false, false, false
	local l = (Instance.new :: any)(class)
	l.Enabled = false
	l.Parent = p
	p.Parent = self.folder
	return { p = p, l = l }
end
-- 자리 i를 맡은 사람의 번호. AI면 nil
function Game:avatarOf(i: number): number?
	local id = Config.body == "avatar" and self.ids and self.ids[i]
	return if id and id ~= 0 then id else nil
end
-- 사람은 처음 쓸 때 만든다
function Game:person(k)
	local h = self.ch[k]
	if h then
		return h
	end
	-- 사람이 맡은 자리는 그 사람의 아바타, AI가 맡은 자리는 우리 모델
	local name = if type(k) == "number" then IDS[k] else k
	local id = if type(k) == "number" then self:avatarOf(k) else nil
	local scale = if type(k) == "number" then 1.09 else 1
	h = if id then Avatar.new(id, function() return A.rigged(name) end, Rigs[name], scale) else Human.new({ A.rigged(name) }, Rigs[name], scale)
	h.uid = id
	self.ch[k] = h
	return h
end
function Game:monster()
	if not self.kk then
		local rest = Config.playUntil ~= "night1"
		self.kk = KK.new({ A.rigged("kankandara") }, Rigs.kankandara, if rest then A.rigged("kk_tail") else nil, if rest then Rigs.kk_tail else nil, self.W)
	end
	return self.kk
end
-- ss: Session. ids: 자리마다의 UserId(아바타로 할 때만 쓴다)
function Game:begin(ss, ids)
	self.ss, self.me, self.ids = ss, ss.me, ids
	self.s = ss.last
	self.rt = self.s.T
	self.live, self.over, self.pause, self.paperOn = true, nil, false, false
	local b = self.b
	b.tele, b.v, b.pitch = -1, 0, 0
	self.light, self.stam, self.tired, self.gz, self.saw, self.paper, self.boxOn, self.boxLook = false, 1, false, 0, false, nil, false, false
	self.fade, self.fadeTo, self.fs = 0, 1, 1.2
	self.held, self.shk, self.near, self.mst, self.mt, self.slot, self.dir, self.eT, self.fear = 0, 0, 99, "", 0, 1, 0, 0, 0
	self.tk, self.cl, self.insp, self.glow, self.tutS, self.exK, self.gd, self.pz, self.hw, self.bk = {}, {}, {}, nil, nil, 0, 0, 0, 0, 0
	self.sceneKind, self.nineOn, self.red, self.cold, self.blur, self.grabL, self.ropeTut, self.lastStep = "", false, 0, 0, 0, 0, false, 0
	self.St.plK, self.St.lidK = nil, 0
	self.cuts.cur, self.cuts.act, self.cuts.sh = nil, {}, nil
	for i = 1, 3 do
		local h = self.ch[i]
		if h and h.uid ~= self:avatarOf(i) then -- 지난 판과 다른 사람이 앉았다
			h:destroy()
			self.ch[i] = nil
		end
		self:person(i)
	end
	for _, k in { "man1", "man2" } do
		self:person(k)
	end
	self:monster().mode = 0
	self:nine(0)
	self.St:boxOnTruck(false)
	self.folder.Parent = workspace
	self.ui:show(true)
	self.ui.onPaper = function()
		self:togglePaper(false)
	end
	self.input:start()
	self:apply(self.s.ph)
	self:preload()
	self.sm = self:sample()
end
-- 할머니 집부터 나오는 것들을 미리 받아 둔다. 안 그러면 장면이 바뀐 뒤 몇 초 동안 하얗게 보인다
function Game:preload()
	if self.loaded or Config.playUntil == "night1" then
		return
	end
	self.loaded = true
	task.delay(if NIGHT1[self.s.ph] then 12 else 0, function()
		ContentProvider:PreloadAsync(A.all({ "house", "fumi", "mother", "kk_tail", "class" }))
	end)
end
function Game:stop()
	if not self.live then
		return
	end
	self.live = false
	self:closeBox()
	self.input:stop()
	self.cuts:finish()
	self.ui:show(false)
	for _, h in self.ch do
		h:show(false)
	end
	if self.kk then
		self.kk:show(false)
	end
	for _, l in { self.fl, self.stk, self.lamps } do
		for _, n in l do
			n.visible = false
			n:sync(self.folder)
		end
	end
	for _, l in { self.spots, self.points } do
		for _, q in l do
			q.l.Enabled = false
		end
	end
	for _, e in self.life do
		e.g:off()
	end
	self.St.halo:off()
	self.St.exit.visible = false
	self.St:lead(false)
	self.folder.Parent = nil
	Mood.screen(0, 0, 0)
	self.A:leave()
end
-- ── 장면 ──
function Game:scene(kind: string, mood: string)
	local k = kind .. mood
	if self.sceneKind == k then
		return
	end
	self.sceneKind, self.kind, self.moodK = k, kind, mood
	self.F:show(kind == "out")
	self.St:show(kind == "out")
	self.H:show(kind == "house")
	self.C:show(kind == "class")
	Mood.set(mood)
	local room = Mood.MOOD[mood].glow
	if room then
		(if kind == "class" then self.C else self.H):glow(room)
	end
	for _, q in self.points do -- 방 안의 빛은 벽을 뚫지 않게 한다
		q.l.Shadows = kind ~= "out" and self.F.q.shadow
	end
	self.F.last = nil
	self.A:scene(kind, mood)
end
function Game:gy(x: number, z: number): number
	return if self.kind == "house" then (if z > 2.3 then -0.32 else 0) elseif self.kind == "class" then 0 else self.W:ground(x, z)
end
function Game:floorAt(x, z): string
	return if self.kind == "house" then "tatami" elseif self.F:path(x, z) > 0.4 then "soil" else "leaf"
end
function Game:apply(ph: string)
	local c = self.cuts.cur
	if c and (string.sub(c.id, 1, 3) == "end" or c.id == "final") then
		return
	end
	if NIGHT1[ph] then
		self:scene("out", "night1")
	elseif ph == "home" then
		self:scene("out", "day")
	elseif ph == "house" then
		self:scene("house", "house")
	elseif ph == "night2" then
		self:scene("out", "night2")
	end
end
function Game:nine(n: number)
	self.nineOn = n > 0
	self.St:setNine(n)
end
function Game:actorAt(k)
	local h = self.ch[k]
	if not h or not h.yaw then
		return nil
	end
	return { h = h, x = h.r.pos.X, z = h.r.pos.Z, yaw = h.yaw - pi }
end
-- 사람 i가 있는 곳(소리 낼 자리)
function Game:pp(i: number): Vector3
	local p = self.s.P[i]
	return v3(p.x, self:gy(p.x, p.z) + 1.1, p.z)
end
-- ── 사건 ──
local EV = {}
function Game:ev(e)
	local f = EV[e.t]
	if f then
		f(self, e, self.ui, self.A)
	end
end
function EV.say(self, e, ui)
	ui:say(e)
	if e.who ~= "cap" then
		self.tk[e.who] = e.d
	end
	if self.cuts.cur then
		self.cuts:say(e)
	end
	ui:inkCard(e.card or 0)
end
function EV.ph(self, e)
	self.fade, self.fadeTo = 0, 1
	self:apply(e.ph)
	self:closeBox()
	if e.ph == "house" or e.ph == "home" then
		self.light = false
	end
end
function EV.cut(self, e, ui, Au)
	self.fade, self.fadeTo, self.fs, self.light = 0, 1, 1.1, false
	local to = ({ endA = { "out", "dawn" }, endB = { "house", "housegrey" }, endC = { "class", "classm" }, endD = { "out", "grey" }, final = { "out", "last" } })[e.id]
	if to then
		self:scene(to[1], to[2])
	end
	self.cuts:start(e.id, e.d, e)
	if e.card and self.D.story.cards[e.card] then
		ui:title(self.D.story.cards[e.card], if e.card == "night1" then 2.6 elseif e.card == "day" then 2.4 else 4.6)
	end
	self.skipT, self.skipped = 1.4, false
	Au:cut(e.id)
end
function EV.cutend(self, e, ui, Au)
	self.cuts:finish()
	ui:inkCard(0)
	ui:showPaper(0)
	ui.skipE.Visible = false
	self.fade, self.fadeTo, self.fs = 0, 1, 1.8
	ui:clearSay()
	Au:cutend(e.id)
end
function EV.tobe(self, _, ui, Au) -- 이번 판은 여기까지
	self.over = { e = "night1" }
	self.fadeTo, self.fs = 0, 0.7
	ui:clearSay()
	Au:finish(nil)
	task.delay(1.6, function()
		if self.live then
			ui.card.ZIndex = 9
			ui:title({ self.D.story.cards.night1[1] .. " 끝", "다음 이야기를 준비하고 있습니다" }, 5)
		end
	end)
end
function EV.tut(self)
	local T = self.D.story.tutorial[if self.input.touch then "touch" else "pc"]
	self.tutS = { { "move", T.move }, { "look", T.look }, { "light", T.light } }
	self.tutM, self.tutT, self.tutSh = { move = 0, look = 0, light = false }, 0, ""
end
function EV.paper(self, e, ui)
	self.paper = e.k
	ui:drawPaper(e.k, self.D.story.drawingText)
end
function EV.drag(_, e, _, Au)
	Au:drag(e)
end
function EV.silence(_, _, _, Au)
	Au:silence()
end
function EV.panicbell(_, e, _, Au)
	Au:panic(e)
end
function EV.peek(self, _, _, Au)
	Au:peek()
	self.fear = 1
end
function EV.black(self)
	self.fadeTo, self.fs, self.held = 0, 2.4, 0
end
function EV.retry(self, _, _, Au)
	self.fade, self.fadeTo, self.fs = 0, 1, 0.9
	Au:chase(1, true)
end
function EV.snagfail(self, e, _, Au)
	local p = self:pp(e.i)
	Au:sfx("cloth", p)
	Au:play("panic", { g = 1.4, p = p, ref = 6 })
	Au:play("scream_far", { g = 1.1, p = p, ref = 8 })
	self.St:shake(e.x, self.W:ground(e.x, 22) + 1.3, 22, 1.5)
	self.shk, self.held, self.fadeTo, self.fs = 0.8, 0, 0, 0.62
end
function EV.slam(self, e, _, Au)
	local y = self.W:ground(e.x, 22) + 1.4
	self.St:shake(e.x, y, 22, 1.7)
	Au:slam(v3(e.x, y, 21.6))
	self.shk = max(self.shk, 0.65 * smooth(24, 4, dist2(self.b.x, self.b.z, e.x, 22)))
	self.clT = 0.25
end
function EV.clingend(self, _, _, Au)
	Au:clingend()
	self.fadeTo, self.fs = 0, 0.95
end
function EV.empty(_, _, _, Au)
	Au:sfx("paper")
end
function EV.chase(self, e, _, Au)
	Au:chase(e.n)
	self.St:shake(self.b.x, 1, self.b.z, 1)
	if e.n == 2 then
		self.shk = 0.7
	end
end
function EV.chaseend(_, _, _, Au)
	Au:chaseend()
end
function EV.snag(self, e, _, Au)
	Au:sfx("snag", self:pp(e.i))
	self.St:shake(e.x, self.W:ground(e.x, 22) + 1.4, 22, 1.4)
	if e.i == self.me then
		self.shk = 0.6
	end
end
function EV.freed(self, e, _, Au)
	self.cl[e.i] = { d = self.D.rules.night2.climb, t = e.t0 or 0 }
	Au:sfx("cloth", self:pp(e.i))
end
function EV.soft(self, e, _, Au)
	if e.i == self.me then
		if e.back then
			self.fadeTo, self.fs = 0, 2.4
		else
			self.fade, self.fadeTo, self.fs = 0, 1, 0.8
		end
		Au:grab(1)
		self.shk = 0.8
	end
end
function EV.climb(self, e, _, Au)
	self.cl[e.i] = { d = e.d, t = 0 }
	Au:climb(self:pp(e.i))
	local x = if e.i == self.me then self.b.x else self.s.P[e.i].x
	self.St:shake(x, self.W:ground(x, 22) + 1.2, 22, 0.55)
end
function EV.landed(self, e, _, Au)
	Au:sfx("land", self:pp(e.i))
end
function Game:boxP(): Vector3
	return v3(0, self.St.sy + 0.7, -32.9)
end
function EV.touch(self, e, ui, Au)
	Au:sfx("stick", self:boxP())
	if e.i == self.me then
		ui:hint("")
	end
end
function EV.open(self, _, _, Au)
	Au:sfx("lid", self:boxP())
end
function EV.grab(self, e, _, Au)
	if e.i == self.me then
		self.shk = 1
		Au:grab(2)
		self:closeBox()
	else
		Au:sfx("grabfar", self:pp(e.i))
	end
end
function EV.armfree(self, e, _, Au)
	Au:sfx("cloth", self:pp(e.i))
end
function EV.taken(self, e, _, Au)
	if e.i == self.me then
		self.shk, self.fade, self.fadeTo, self.fs = 1.2, 1, 0, 0.5
		Au:grab(2)
		task.delay(2.6, function()
			if self.live then
				self.fade, self.fadeTo, self.fs = 0, 1, 2
			end
		end)
	else
		Au:sfx("takenfar", self:pp(e.i))
	end
end
function EV.pick(self, e, _, Au)
	Au:sfx("pick", self:pp(e.by))
	if e.i == self.me and e.forceDark == 1 then
		self.light = false
	end
end
function EV.deposit(self, _, _, Au)
	Au:sfx("stick", self:boxP())
end
function EV.rope(self, e, _, Au)
	local p = v3(e.x, self.W:ground(e.x, e.z) + 0.5, e.z)
	local wind = e.by < 0
	self.St:shake(p.X, p.Y, p.Z, if wind then 0.5 else 0.95)
	Au:bells(p, if wind then 0.45 else 1, "s")
	if e.by == self.me then
		self.shk = max(self.shk, 0.2)
	end
end
function Game:bellAt(id: number): Vector3
	if id < 0 then
		return v3(0, self.St.sy + 1.8, -34)
	end
	local q = require("@game/ReplicatedStorage/Shared/kankandara/data/Place").bells[id + 1]
	return v3(q[1], q[2], q[3])
end
function EV.bell(self, e, _, Au)
	Au:bells(self:bellAt(e.id), 1.2, if e.id < 0 then "m" else "b")
end
function EV.set(self, _, _, Au)
	Au:sfx("set", self:boxP())
end
function EV.wrong(self, _, _, Au)
	Au:sfx("drop", self:boxP())
end
function EV.flash(_, e, ui, Au)
	ui:flash(e.l)
	Au:sfx("low")
end
function EV.glow(self, e)
	self.glow = { s = e.s, d = e.d, t = self.D.rules.hints[3].time }
end
function EV.m(_, e, _, Au)
	Au:monster(e)
end
function EV.hunt(_, _, _, Au)
	Au:hunt()
end
function EV.lost(_, _, _, Au)
	Au:lost()
end
function EV.left(self, e, ui)
	ui:hint(M.fillText(self.D.story.notices.left, { S = e.name }), 6)
end
EV["end"] = function(self, e, _, Au)
	self.fadeTo, self.fs = 0, 0.7
	Au:finish(e.e)
end
function EV.result(self, e)
	self.over = e
	self.onResult(e)
end
-- ── 한 화면 ──
function Game:frame(dt: number)
	if not self.live then
		return
	end
	dt = min(dt, 0.1)
	self.t += dt
	self.s = self.ss.last
	-- 서버보다 조금 늦은 시각을 그려서, 띄엄띄엄 오는 모습 사이를 잇는다
	self.rt += dt
	local want = self.s.T + (os.clock() - self.ss.at) - self.ss.delay
	if abs(want - self.rt) > 0.5 then
		self.rt = want
	else
		self.rt += (want - self.rt) * min(1, dt * 3)
	end
	local Sm = self:sample()
	self.sm = Sm
	self:control(dt)
	self:world(dt, Sm)
	self:view(dt, Sm)
	self:hud(dt, Sm)
	self:gaze(dt)
	self.fade = if self.fadeTo > self.fade then min(self.fadeTo, self.fade + dt * self.fs) else max(self.fadeTo, self.fade - dt * self.fs)
	self.ui:light(self.fade)
	Mood.screen(self.blur, self.red, self.cold)
end
function Game:sample()
	local B = self.ss.buf
	local i = #B
	while i > 1 and B[i].T > self.rt do
		i -= 1
	end
	local a, b = B[i], B[min(#B, i + 1)]
	local k = if a == b then 1 else clamp((self.rt - a.T) / max(1e-3, b.T - a.T))
	local P = {}
	for j, p in a.P do
		local q = table.clone(b.P[j])
		if q.tele == p.tele and q.side == p.side then
			q.x, q.z = lerp(p.x, q.x, k), lerp(p.z, q.z, k)
			q.yaw = p.yaw + wrapPi(q.yaw - p.yaw) * k
			q.pitch, q.spd = lerp(p.pitch, q.pitch, k), lerp(p.spd, q.spd, k)
			if p.ck >= 0 and q.ck >= 0 then
				q.ck = lerp(p.ck, q.ck, k)
			end
		end
		P[j] = q
	end
	local m, n = b.m, a.m
	if m and n and n.m == m.m and dist2(n.x, n.z, m.x, m.z) < 3 then
		local o = table.clone(m)
		o.x, o.y, o.z, o.v = lerp(n.x, m.x, k), lerp(n.y, m.y, k), lerp(n.z, m.z, k), lerp(n.v, m.v, k)
		o.w = n.w + wrapPi(m.w - n.w) * k
		if m.m == 1 and n.k <= m.k then
			o.k = lerp(n.k, m.k, k)
		end
		m = o
	end
	return { P = P, m = m, s = b }
end
-- 서버가 내 자리를 바꿨으면 따른다
function Game:sync()
	local p, b = self.s.P[self.me], self.b
	if b.tele ~= p.tele or p.ck >= 0 or p.state ~= "free" then
		local jump = b.tele ~= p.tele
		if jump or p.state == "snag" or p.state == "grabbed" then
			b.x, b.z, b.side = p.x, p.z, p.side
		end
		if jump then
			b.yaw, b.v = p.yaw, 0
			if self.cuts.cur or abs(b.pitch) > 0.4 then
				b.pitch = 0
			end
		end
		b.tele = p.tele
		if p.ck >= 0 then
			b.x, b.z = p.x, p.z
			b.yaw = turnTo(b.yaw, p.yaw, 0.12)
		end
	end
	b.side = p.side
	return p
end
function Game:control(dt: number)
	local p, b, s, I, R = self:sync(), self.b, self.s, self.input:read(), self.D.rules.player
	local cut = self.cuts.cur
	if self.paperOn or self.pause or self.over then
		I.x, I.z, I.dx, I.dy = 0, 0, 0, 0
	end
	local free = p.state == "free" and p.ck < 0 and not cut and not self.boxOn
	local moved = I.dx ~= 0 or I.dy ~= 0
	if self.auto then
		moved = self.auto(self, dt, p, I, free) -- 시험용 자동 플레이어
	end
	if not cut and not self.boxOn then
		b.yaw = wrapPi(b.yaw - I.dx)
		b.pitch = clamp(b.pitch - I.dy * (if self.Set.invert then -1 else 1), -1.35, 1.25)
		if self.tutM and moved then
			self.tutM.look += abs(I.dx) + abs(I.dy)
		end
	end
	if s.ph == "peek" and free and self.sm.m then
		self:guide(dt, moved)
	elseif free and self:pulling(s) then
		self:guide(dt, moved and not (self.held > 0), true)
	else
		self.gd = 0
	end
	local sp = 0
	if free and (I.x ~= 0 or I.z ~= 0) then
		local l = min(1, hypot(I.x, I.z))
		local v = if I.slow then R.slow else R.walk * max(0.45, l)
		if I.run and I.z > 0.3 then
			v = if self.stam > 0 and not self.tired then R.run else R.tired
		end
		if p.arm > 0 then
			v = min(v, R.run * 0.94)
		end
		if I.z < -0.1 then
			v *= 0.72
		end
		local fx, fz = fwd(b.yaw)
		local L = hypot(I.x, I.z)
		local dx, dz = (fx * I.z - fz * I.x) / L, (fz * I.z + fx * I.x) / L
		b.sp = damp(b.sp, v, 9, dt)
		local x, z = self.W:move(b.side, b.x, b.z, dx * b.sp * dt, dz * b.sp * dt)
		sp = dist2(x, z, b.x, b.z) / dt
		b.x, b.z = x, z
		if self.tutM then
			self.tutM.move += sp * dt
		end
	else
		b.sp = 0
	end
	b.v = damp(b.v, sp, 14, dt)
	if b.v < 0.02 then
		b.v = 0
	end
	if b.v > 3.4 then
		self.stam -= dt / R.stamina
		if self.stam <= 0 then
			self.stam, self.tired = 0, true
		end
	else
		self.stam = min(1, self.stam + dt * R.staminaBack / R.stamina * (if b.v > 0.2 then 1 else 1.8))
	end
	if self.stam > 0.35 then
		self.tired = false
	end
	if s.ph == "chase1" or s.c2 == 1 then -- 쫓길 때는 지쳐서 잡히는 일이 없게 한다
		self.stam, self.tired = max(self.stam, 0.25), false
	end
	if (p.arm > 0 and p.sticks > 0) or s.ph == "house" or s.ph == "home" then
		self.light = false
	end
	self.eT -= dt
	if self.eT <= 0 then
		self.eT = 1 / 20
		self.ss:input(b.x, b.z, b.yaw, b.pitch, b.v, self.light, b.tele)
	end
	self.held = max(0, self.held - dt)
end
-- 울타리에 걸린 친구 앞에 있는가
function Game:pulling(s): boolean
	return s.sn > 0 and s.sn ~= self.me and self.b.side == "out" and dist2(self.b.x, self.b.z, s.P[s.sn].x, s.P[s.sn].z) < 4.5
end
-- 고개가 천천히 그쪽으로 돌아간다. 직접 둘러보면 멈춘다
function Game:guide(dt: number, moved: boolean, friend: boolean?)
	local b = self.b
	self.gd = if moved then -1.2 else min(1, self.gd + dt * 0.55)
	if self.gd <= 0 then
		return
	end
	local h
	if friend then
		h = self.ch[self.s.sn]:at("Bip01_Head")
	elseif self.kk.r.shown then
		h = self.kk:at("Head")
	else
		h = v3(self.sm.m.x, 0, self.sm.m.z)
	end
	b.yaw = turnTo(b.yaw, yawTo(h.X - b.x, h.Z - b.z), 2.3 * self.gd * dt)
	local to = if friend then clamp(math.atan2(h.Y - self:gy(b.x, b.z) - EY, max(0.8, dist2(h.X, h.Z, b.x, b.z))), -0.6, 0.58) else 0.06
	b.pitch = damp(b.pitch, to, (if friend then 3 else 1.5) * max(0.1, self.gd), dt)
end
function Game:toggleLight()
	local p = self.s.P[self.me]
	if self.cuts.cur or p.state ~= "free" or self.kind == "house" or self.over then
		return
	end
	if p.arm > 0 and p.sticks > 0 then
		self.ui:hint("한 손으로는 막대와 손전등을 같이 들 수 없다", 3)
		return
	end
	self.light = not self.light
	if self.tutM then
		self.tutM.light = true
	end
	self.A:sfx("click")
end
-- ── 세상 ──
function Game:hasCast(): boolean
	return next(self.cuts.act) ~= nil or (self.cuts.cur ~= nil and EMPTY[self.cuts.cur.id] == true)
end
function Game:eyesOn(Sm): boolean
	local p = Sm.P[self.me]
	return (p.state == "eyes" or (p.state == "taken" and self.fade > 0 and self.fadeTo > 0)) and self.s.ph == "night2" and not self.cuts.cur
end
-- 넘는 사람에게 울타리 자리를 알려 준다. into: 바깥에서 안으로
function Game:fenceAt(i: number, x: number, z: number, into: boolean, dt: number, p)
	local N, F = self.D.rules.night2, self.D.map.climb.z
	local G, sg = self:gy(x, F), if into then 1 else -1
	local c = self.cl[i]
	if not c then
		c = { d = if p and p.arm > 0 then N.injuredClimb else N.climb, t = 0 }
		self.cl[i] = c
	end
	if p then
		c.t += dt
		local q = p.ck * c.d
		c.t = if abs(q - c.t) > 0.16 then q else c.t + (q - c.t) * min(1, dt * 4)
	end
	local r = {}
	for k, q in self.St:ropeAt(x, F) do
		r[k] = { q[1] - G, (F - q[2]) * sg }
	end
	return { t = c.t, d = c.d, z = (F - z) * sg, y = G - self:gy(x, z), r = r, y1 = self:gy(x, F - 0.8 * sg) - G }
end
-- 사람 i가 지금 할 자세. 돌려주는 값: 보이는가, x, z, yaw, 자세
function Game:bodyOf(i: number, Sm, dt: number, cut)
	local s, me, b = Sm.s, self.me, self.b
	local p, mine = Sm.P[i], i == me and not cut
	local vis = not p.hidden and s.ph ~= "ending" and s.ph ~= "result" and not (self.boxOn and i == me)
	if p.state == "bed" then
		vis = not mine
	end
	local x, z, yaw = p.x, p.z, p.yaw
	local v, pitch = p.spd, p.pitch
	if mine then
		x, z, yaw, v, pitch = b.x, b.z, b.yaw, b.v, b.pitch
	end
	local o = {
		vz = v, talk = (self.tk[i] or 0) > 0.25 and not mine, light = (if mine then self.light else p.light) and not cut,
		lookP = -pitch * 0.8, fear = if p.state == "free" then self.fear * (if v > 3 then 0.2 else 1) else 0,
	} :: any
	local sn = if s.sn > 0 and s.sn ~= i then self.ch[s.sn] else nil
	if mine and self.held > 0 and sn then
		o.reach, o.light = sn:at("Bip01_R_Hand"), false
	end
	if p.state == "snag" then
		o.st, yaw = "snag", pi
		o.c = self:fenceAt(i, x, z, false, dt)
		o.pull, o.light, o.lookP = clamp(s.pl / self.D.rules.night1.pullNeed), false, -0.3
		local d = 4.5
		for k, r in Sm.P do
			local rx, rz = if k == me then b.x else r.x, if k == me then b.z else r.z
			local q = dist2(rx, rz, x, z) - (if k == me then 0.8 else 0)
			if k ~= i and r.state == "free" and not r.hidden and r.side == "out" and q < d then
				d = q
				o.reach = v3(rx - 0.16, self:gy(rx, rz) + 1.40, rz - 0.12)
			end
		end
	elseif p.state == "grabbed" then
		o.st, o.fear = "grabbed", 1
	elseif p.ck >= 0 then
		o.st, o.light, o.fear, yaw = "climb", false, 0, p.yaw
		o.c = self:fenceAt(i, x, z, cos(yaw) > 0, dt, p)
	elseif p.state == "bed" then
		o.st, o.closed, o.fear, o.lookY, yaw = "lie", true, 0, 0.25 * sin(self.t * 0.5), pi
	end
	-- 걸린 친구의 손을 잡는 AI 친구
	if not mine and sn and p.state == "free" and p.ck < 0 and p.side == "out" then
		local q = Sm.P[s.sn]
		if dist2(q.x, q.z, x, z) < 1.75 then
			o.reach = sn:at("Bip01_R_Hand") - v3(0, 0.04, 0)
			o.lookP, o.lean, o.light, o.fear = 0.7, -0.10, false, 0
			o.lookY = clamp(wrapPi(yawTo(q.x - x, q.z - z) - yaw), -1, 1)
		end
	end
	if s.ph == "box" and not mine then
		local q = self.St.boxAt.Position
		o.lookY, o.lookP = clamp(wrapPi(yawTo(q.X - x, q.Z - z) - yaw), -1, 1), 0.4
		if s.sub == "touch" and not p.human and dist2(x, z, 0.5, -31.6) < 1 then
			o.reach, o.lean = self.St.box:point(v3(0.14, 0.10, 0.02)), 0.28
		end
	end
	if s.ph == "peek" and Sm.m and not mine then
		o.lookY = clamp(wrapPi(yawTo(Sm.m.x - x, Sm.m.z - z) - yaw), -1.1, 1.1)
	end
	return vis, x, z, yaw, o
end
function Game:grandma(s, dt: number)
	local b, st, o = self.b, if s.ga ~= "" then s.ga else "sit", {} :: any
	if st == "back" then
		local t = min(1, (self.fbT or 0) + dt * 0.42)
		self.fbT = t
		local x, z = lerp(3.4, 1.75, smooth(0.35, 1, t)), lerp(-1.6, -0.15, smooth(0, 0.6, t))
		o.vz = if t < 1 then 1 else 0
		return x, z, if t < 1 then yawTo(1.75 - 3.4, 1.45) else yawTo(b.x - x, b.z - z), o
	end
	self.fbT = 0
	if st == "phone" then
		o.hands, o.hunch, o.talk = { L = { 0.10, 1.44, 0.10 } }, 0.2, sin(self.t * 0.7) > 0
		return 3.45, -4.25, 0, o
	end
	o.st = "sit"
	return 0, -1.22, pi, o
end
function Game:world(dt: number, Sm)
	local s, me, cut = Sm.s, self.me, self.cuts.cur
	self.cv = self.cuts:tick(dt)
	cut = self.cuts.cur
	self.St:step(dt)
	if not self.nineOn then
		self.St:setBox(if cut and cut.id == "final" then { o = 0, s = s.b.s } else s.b, dt)
	end
	for k, v in self.tk do
		self.tk[k] = v - dt
	end
	self.fear = damp(self.fear, if s.ph == "chase1" or s.ph == "peek" then 1 elseif s.ph == "night2" then 0.35 else 0, 1, dt)
	local act, cast = self.cuts.act, cut ~= nil and self:hasCast()
	-- 사람
	local function draw(k, vis: boolean, x: number, z: number, yaw: number, o)
		local h = if vis then self:person(k) else self.ch[k]
		if not h then
			return
		end
		h:show(vis, self.folder)
		if not vis then
			return
		end
		local y = self:gy(x, z)
		if self.kind ~= "house" and not o.st then
			local cs, sn = cos(yaw + pi) * h.s, sin(yaw + pi) * h.s
			o.g = function(a, b)
				return (self:gy(x + a * cs + b * sn, z - a * sn + b * cs) - y) / h.s
			end
		end
		local fp = k == me and not cut and not self:eyesOn(Sm) -- 잡혀서 칸칸다라의 눈으로 볼 때는 내 몸도 머리까지 보인다
		h:hideHead(fp)
		local px, pz = x, z
		if fp then
			local fx, fz = fwd(yaw)
			local bk = if o.c then 0 else 0.16
			px -= fx * bk
			pz -= fz * bk
			o.lookP, o.fp = 0, true
		end
		h:place(v3(px, y, pz), yaw + pi)
		h:pose(min(dt, 0.05), o)
	end
	for i = 1, 3 do
		if cast then
			local a = act[i]
			if a then
				a.talk = (self.tk[i] or 0) > 0.25
				draw(i, true, a.x, a.z, a.yaw, table.clone(a))
			else
				draw(i, false, 0, 0, 0, nil)
			end
		else
			draw(i, self:bodyOf(i, Sm, dt, cut))
		end
	end
	for _, k in OTHERS do
		local a = act[k]
		if cast and a then
			a.talk = (self.tk[k] or 0) > 0.25
			draw(k, true, a.x, a.z, a.yaw, table.clone(a))
		elseif k == "fumi" and s.ph == "house" and not cut then
			draw(k, true, self:grandma(s, dt))
		else
			draw(k, false, 0, 0, 0, nil)
		end
	end
	self:lights(dt, Sm, cut, act)
	self:things(s, Sm, cut)
	self:signs(dt, s, Sm.m, self.kind == "out" and not cut)
	self:beast(dt, Sm, cut)
	self.St:sync()
end
function Game:lights(dt: number, Sm, cut, act)
	local s, me, cam = Sm.s, self.me, self.cam.CFrame
	-- 손전등
	local lit = {}
	for i = 1, 3 do
		local h, p, mine, f = self.ch[i], Sm.P[i], i == me, self.fl[i]
		local on = not cut and h and h.r.shown and (if mine then self.light and not (self.held > 0 and s.sn > 0) else p.light and p.state ~= "snag")
		f.visible = on == true
		if on then
			local hd, d = h:at("Bip01_R_Hand"), nil
			if mine then
				local cd = cam.LookVector
				self.ld = (self.ld or cd):Lerp(cd, 1 - exp(-13 * dt))
				self.ld = if self.ld.Magnitude > 0.01 then self.ld.Unit else cd
				d = (cam.Position / K + self.ld * 8 - hd).Unit
			else
				local w = p.yaw + sin(self.t * 0.9 + i) * 0.05
				d = v3(-sin(w) * cos(p.pitch), sin(p.pitch) - 0.10, -cos(w) * cos(p.pitch)).Unit
			end
			local gp = h:torch()
			local at = if gp then gp + d * 0.03 else hd + d * 0.06
			f.cf = CFrame.lookAlong(at, d)
			table.insert(lit, { p = at + d * 0.16, d = d, mine = mine, k = if mine then 1 else 0.8 })
		end
		f:sync(self.folder)
	end
	if self.boxLook or self.boxOn then
		table.insert(lit, 1, { p = v3(-0.30, self.St.sy + 2.0, -32.42), d = v3(0.24, -1.45, -0.42).Unit, mine = true, k = 1.1 })
	end
	table.sort(lit, function(a, b)
		return (if a.mine then 1 else 0) > (if b.mine then 1 else 0)
	end)
	local t, rb = self.t, Mood.MOOD[self.moodK].rb
	local fl = Mood.TUNE.flash * (rb and rb.fl or 1)
	local flick = 0.97 + 0.03 * sin(t * 31) * sin(t * 7.3) - (if sin(t * 1.7) > 0.995 then 0.4 else 0)
	for i, q in self.spots do
		local l = lit[i]
		q.l.Enabled = l ~= nil
		if l then
			q.p.CFrame = CFrame.lookAlong(l.p * K, l.d)
			q.l.Brightness = fl * l.k * flick
		end
	end
	self.lit = lit
	-- 등불과 창빛
	local n = 0
	local function point(p: Vector3, r: number, a)
		n += 1
		local q = self.points[n]
		if not q then
			return
		end
		local c, k = Mood.split(a[1], a[2], a[3])
		q.p.CFrame, q.l.Range, q.l.Color, q.l.Brightness, q.l.Enabled = CFrame.new(p * K), min(60, r * K), c, k * Mood.TUNE.point, true
	end
	for k, l in self.lamps do
		local a = act[k]
		l.visible = a ~= nil and a.lamp == true
		if l.visible then
			local h = a.h:at("Bip01_R_Hand")
			local f = 1 + 0.08 * sin(t * 13 + n)
			l.cf = CFrame.new(h - v3(0, 0.10, 0)) * CFrame.Angles(0, 0, sin(t * 2 + (if k == "man1" then 0 else 1)) * 0.06)
			point(h - v3(0, 0.3, 0), 9, { 3.0 * f, 1.55 * f, 0.55 * f })
		end
		l:sync(self.folder)
	end
	for _, q in Mood.MOOD[self.moodK].pts or {} do -- 방 안: 창으로 들어오는 빛
		point(v3(q[1], q[2], q[3]), q[4], q[5])
	end
	local b = self.b
	if Sm.m and self.kk.r.shown then
		local h = self.kk:at("Head")
		local L = max(0.01, dist2(b.x, b.z, h.X, h.Z))
		local to = v3((b.x - h.X) / L, 0, (b.z - h.Z) / L)
		if s.ph == "peek" and not cut then -- 나무 뒤의 얼굴이 보이게 옅은 빛
			local e = smooth(0.4, 3, self.mt)
			point(h + to * 1.1 + v3(0, 0.25, 0), 2.4, { 0.62 * e, 0.78 * e, 1.05 * e })
		end
		if self.grabL > 0.02 then
			local e = self.grabL
			point(h + to * 0.55 + v3(0, 0.05, 0), 2, { 0.26 * e, 0.31 * e, 0.30 * e })
		end
	end
	if self.exitLight then
		point(self.exitLight[1], 13, self.exitLight[2])
	end
	local v, key = self.cv, KEY[self.moodK]
	if cut and v and key and self.kind == "out" and v.fov < 45.5 then
		local d = v.p - v.l
		local side = v3(d.Z, 0, -d.X)
		side = if side.Magnitude > 0 then side.Unit else Vector3.xAxis
		local q = v.l + d * 0.75 + side * (d.Magnitude * 0.55)
		point(v3(q.X, v.l.Y + 0.55, q.Z), 4.2, key)
	end
	for i = n + 1, 4 do
		self.points[i].l.Enabled = false
	end
end
-- 막대
function Game:things(s, Sm, cut)
	local n2 = s.ph == "night2"
	for i, g in self.stk do
		local p, h = Sm.P[i], self.ch[i]
		g.visible = n2 and p.sticks > 0 and h ~= nil and h.r.shown and not cut
		if g.visible then
			local side = if (i == self.me and self.light) or p.light then "L" elseif p.arm > 0 then "R" else "L"
			local yaw = if i == self.me then self.b.yaw else p.yaw
			local fx, fz = fwd(yaw)
			g.cf = CFrame.new(h:at("Bip01_" .. side .. "_Hand") + v3(fx * 0.05, 0.04, fz * 0.05)) * S.eul(0.5, yaw, 0.4)
		end
		g:sync(self.folder)
	end
	for k, o in self.St.loose do
		local q = s.st[k]
		o.visible = n2 and q ~= nil and q[4] == 0
		if o.visible then
			o.cf = CFrame.new(q[2] + 0.04, self.W:ground(q[2], q[3]) + 0.20, q[3] + 0.06) * S.eul(0.35, (k - 1) * 1.9, 0.28)
		end
	end
end
-- 괴물
function Game:beast(dt: number, Sm, cut)
	local m, kk, me, b = Sm.m, self.kk, self.me, self.b
	local on = m ~= nil and not cut and self.kind == "out" and m.st ~= "hide"
	kk:show(on, self.folder)
	local ey = self:eyesOn(Sm)
	-- 괴물의 눈에는 움직이는 사람과 불빛이 환하게 번져 보인다
	for i, e in self.life do
		local p = Sm.P[i]
		local see = ey and i ~= me and not p.hidden and not p.taken and p.state ~= "eyes"
		e.k = damp(e.k, if see then min(1, p.spd / 2.6) * 0.8 + (if p.light then 1.6 else 0) else 0, 4, dt)
		e.g:set(v3(p.x, self:gy(p.x, p.z) + (if p.light then 1.25 else 0.95), p.z) * K, (if p.light then 1.7 else 1.35) * K, Color3.new(1, 1, 1), if ey then min(1, e.k) else 0)
	end
	if not on then
		self.near = 99
		return
	end
	if m.st ~= self.mst then
		self.mst, self.mt = m.st, 0
	end
	self.mt += dt
	local pm = table.clone(m)
	pm.pt = self.mt
	local tg, bd = nil, 1e9
	for i, p in Sm.P do
		if not p.hidden and p.state ~= "eyes" then
			local x, z = if i == me then b.x else p.x, if i == me then b.z else p.z
			local d = dist2(x, z, m.x, m.z)
			if d < bd then
				bd = d
				tg = v3(x, self:gy(x, z) + EY, z)
			end
		end
	end
	tg = tg or v3(m.x - sin(m.w) * 5, m.y + 1.2, m.z - cos(m.w) * 5)
	local grab = nil
	if m.st == "grab" and m.tg and m.tg > 0 then
		local p, h = Sm.P[m.tg], self.ch[m.tg]
		grab = if h and h.r.shown then h:at("Bip01_R_Hand") else v3(p.x + (m.x - p.x) * 0.28, self:gy(p.x, p.z) + 1.12, p.z + (m.z - p.z) * 0.28)
	end
	self.grabL = damp(self.grabL, if m.st == "grab" and m.tg == me then 1 else 0, 4, dt)
	local ropes = nil
	if m.st == "cling" then
		ropes = {}
		for i, r in self.St:ropeAt(m.x, 22) do
			ropes[i] = r[1]
		end
	end
	kk:update(dt, pm, tg, { grab = grab, ropes = ropes, eyes = if ey then { wrapPi(b.yaw - m.w), b.pitch } else nil })
	if self.kkHid ~= ey then
		self.kkHid = ey
		kk.r:hide("head", ey)
		kk.r:hide("hair", ey)
	end
	self.near = dist2(b.x, b.z, m.x, m.z)
end
-- 알려 주는 것들: 종이 길, 딱딱 소리, 울타리의 등불과 방울, 매달린 괴물이 흔드는 줄
function Game:signs(dt: number, s, m, on: boolean)
	local St, Au, b, n2, me = self.St, self.A, self.b, s.ph == "night2", self.sm.P[self.me]
	St:lead(n2)
	if n2 then
		St:setPlaces(s.lm, dt)
	end
	if on and n2 and s.lo == 0 and s.c2 == 0 and me.state == "free" then
		self.ckT = (self.ckT or 2) - dt
		if self.ckT <= 0 then
			self.ckT = 3.4 + math.random() * 1.6
			local q, d = nil, 24
			for _, k in s.st do
				local e = dist2(k[2], k[3], b.x, b.z)
				if k[4] == 0 and e < d then
					d, q = e, k
				end
			end
			if q then
				Au:clack(v3(q[2], self.W:ground(q[2], q[3]) + 0.4, q[3]))
			end
		end
	end
	if on and n2 and b.side == "in" and not self.ropeTut and me.state == "free" then
		for _, r in self.D.map.ropes do
			if polyDist({ r.a, r.b }, b.x, b.z) < 3.4 then
				self.ropeTut = true
				self.ui:hint(self.D.story.tutorial[if self.input.touch then "touch" else "pc"].rope, 6)
				break
			end
		end
	end
	local ex = n2 and s.ex == 1 and on
	St.exit.visible = ex
	self.exitLight = nil
	if ex then
		self.exK = min(1, self.exK + dt * 0.8)
		local p = St.exitP
		local d, f = dist2(p.X, p.Z, b.x, b.z), self.exK * (0.93 + 0.07 * sin(self.t * 11) * sin(self.t * 4.3))
		self.exitLight = { p + v3(0, 0, 0.1), { 4.4 * f, 2.2 * f, 0.75 * f } }
		self.hb = damp(self.hb or 0, self.W:block(b.x, b.z, p.X, p.Z), 3, dt)
		St.halo:set(p * K, clamp(d * 0.24, 2.6, 13) * K, Color3.fromRGB(255, 176, 96), f * (0.8 - 0.4 * self.hb))
		if b.side == "in" and me.state == "free" then
			self.exT = (self.exT or 0.8) - dt
			if self.exT <= 0 then -- 울타리 쪽으로 차례차례 방울
				self.exT = 2.9
				local ps = {}
				for k = 1, 4 do
					local u = min(1, k * 5 / max(1, d))
					local x, z = lerp(b.x, 0, u), lerp(b.z, 21, u)
					ps[k] = v3(x, self.W:ground(x, z) + 1.5, z)
				end
				Au:lead(ps)
			end
		end
	else
		self.exK, self.exT = 0, nil
		St.halo:off()
	end
	if on and m and m.st == "cling" and not Au.hush then
		self.clT = (self.clT or 0) - dt
		if self.clT <= 0 then
			local u = sin(self.t * 1.9) ^ 2
			local x, y = m.x + (math.random() - 0.5) * 3.4, self.W:ground(m.x, 22)
			self.clT = (0.09 + 0.20 * math.random()) * (1.5 - 0.8 * u)
			St:shake(x, y + 1.3, 22, 0.55 + 0.8 * u)
			Au:rattle(v3(x, y + 1.3, 22), 0.55 + 0.6 * u)
		end
	end
end
-- ── 카메라 ──
function Game:view(dt: number, Sm)
	local p, b, still, s, t = Sm.P[self.me], self.b, self.Set.motion, Sm.s, self.t
	local fov, cf = 68, nil
	self.shk = max(0, self.shk - dt * 1.4)
	local sk = self.shk * self.shk * (if still then 0.25 else 1)
	local nx, ny = (sin(t * 37) + sin(t * 23.3)) * 0.5, (sin(t * 41 + 2) + cos(t * 29)) * 0.5
	local size = self.cam.ViewportSize
	local tall = size.X < size.Y
	if self.cuts.cur then
		local v = self.cv
		if v then
			cf = CFrame.lookAt(v.p + v3(sin(t * 0.8) * 0.004, sin(t * 1.1) * 0.004, 0), v.l)
			fov = v.fov or 45
		end
	elseif self:eyesOn(Sm) and Sm.m and self.kk.r.shown then
		local m = Sm.m
		local h = self.kk:at("Head") + v3(-sin(b.yaw) * 0.16, 0.10, -cos(b.yaw) * 0.16)
		self.cp = (self.cp or h):Lerp(h, 1 - exp(-9 * dt))
		if (self.cp - h).Magnitude > 2 then
			self.cp = h
		end
		b.yaw = wrapPi(m.w + clamp(wrapPi(b.yaw - m.w), -1.9, 1.9) + wrapPi(m.w - (self.lmw or m.w)))
		self.lmw = m.w
		cf = CFrame.new(self.cp) * S.eul(b.pitch, b.yaw, sin(t * 0.7) * 0.03)
		fov = 58
	elseif self.boxOn then
		local y = self.St.sy
		self.bk = min(1, self.bk + dt * 2.6)
		local e = self.bk * self.bk * (3 - 2 * self.bk)
		local from, look = v3(b.x, self:gy(b.x, b.z) + EY, b.z), v3(b.x - sin(b.yaw) * 0.8, y + 0.5, b.z - cos(b.yaw))
		cf = CFrame.lookAt(from:Lerp(v3(0, y + (if tall then 2.25 else 1.52), -32.52), e), look:Lerp(v3(0, y + 0.5, -32.905), e))
		fov = 50
	else
		local x, z, y, h, roll, yw, pt, v = b.x, b.z, self:gy(b.x, b.z), EY, 0, b.yaw, b.pitch, b.v
		local bobK = if still then 0 else 1
		b.bob += v * dt * (if v > 3 then 2.25 else 2.75)
		local am = min(1, v / 2) * bobK
		h += sin(b.bob * 2) * (if v > 3 then 0.042 else 0.018) * am + sin(t * 1.4) * 0.005
		x += cos(b.yaw) * cos(b.bob) * 0.014 * am
		z -= sin(b.yaw) * cos(b.bob) * 0.014 * am
		roll += cos(b.bob) * 0.0035 * am
		self.gyS = damp(self.gyS or y, y, 14, dt)
		if abs(self.gyS - y) > 0.8 then
			self.gyS = y
		end
		y = self.gyS
		local st = math.floor(b.bob / pi)
		if st ~= self.lastStep then
			self.lastStep = st
			if v > 0.5 then
				self.A:foot(v, self:floorAt(b.x, b.z), nil)
			end
		end
		local on, H = p.ck >= 0 or p.state == "snag", self.ch[self.me]
		if p.ck >= 0 then
			local k = p.ck
			pt = lerp(b.pitch, if k < 0.4 then 0.30 else -0.45, 0.55 * smooth(0, 0.2, k) * smooth(1, 0.85, k))
			roll += sin(k * 9) * 0.03 * bobK
		end
		if p.state == "snag" then
			roll = (0.10 + sin(t * 2.3) * 0.03) * bobK
			b.yaw = wrapPi(pi + clamp(wrapPi(b.yaw - pi), -1.75, 1.75))
			yw = b.yaw
		end
		if on or self.hw > 0.01 then -- 넘는 동안은 눈이 머리를 따라간다
			local fx, fz = fwd(if on then H.yaw - pi else b.yaw)
			local sn = if p.state == "snag" then 1 else 0
			self.hw = damp(self.hw, if on then 1 else 0, if on then 9 else 7, dt)
			local q = H:at("Bip01_Head") + v3(fx * (0.10 + 0.08 * sn), 0.07 + 0.05 * sn, fz * (0.10 + 0.08 * sn))
			self.hq = if self.hw < 0.05 or not self.hq or (self.hq - q).Magnitude > 1.2 then q else self.hq:Lerp(q, 1 - exp(-16 * dt))
			x, z, h = lerp(x, self.hq.X, self.hw), lerp(z, self.hq.Z, self.hw), lerp(h, self.hq.Y - y, self.hw)
		end
		if p.state == "grabbed" and Sm.m and self.kk.r.shown then
			local a = self.kk:at("Head")
			b.yaw = turnTo(b.yaw, yawTo(a.X - x, a.Z - z), 5 * dt)
			b.pitch = damp(b.pitch, clamp(math.atan2(a.Y - (y + h), dist2(a.X, a.Z, x, z)), -0.5, 0.6), 6, dt)
			local q = if still then 0.3 else 1
			yw, pt, roll = b.yaw + nx * 0.018 * q, b.pitch + ny * 0.014 * q, nx * 0.03 * q
			h -= 0.06
		elseif p.state == "taken" then
			h, roll, pt = 0.35, 0.8, 0.3
		elseif p.state == "bed" then
			x, y, z, h, roll = -5.0, 0, 0.95, 0.34, sin(t * 0.4) * 0.06
		end
		cf = CFrame.new(x + nx * sk * 0.05, y + h + ny * sk * 0.05, z) * S.eul(pt + ny * sk * 0.03, yw + nx * sk * 0.03, roll)
		if v > 3.4 and not still then
			fov = 71
		end
	end
	self.pz = damp(self.pz, if s.ph == "peek" and Sm.m and self.gd > 0.3 and not still then 1 else 0, 1.5, dt)
	fov *= 1 - 0.56 * self.pz
	if tall then
		fov = min(88, fov * 1.28)
	end
	self.fv = damp(self.fv or fov, fov, if self.cuts.cur then 60 else 6, dt)
	local cam = self.cam
	cam.CameraType = Enum.CameraType.Scriptable
	cam.FieldOfView = self.fv
	if cf then
		cam.CFrame = cf.Rotation + cf.Position * K
		cam.Focus = cam.CFrame
	end
	local at = cam.CFrame.Position / K
	-- 화면 느낌
	local eyes = self:eyesOn(Sm)
	local vig = if self.near < 9 and s.ph == "night2" then 0.82 else Mood.MOOD[self.moodK].vig
	if s.ph == "night2" and s.c2 == 0 and not self.cuts.cur then
		vig = max(vig, 0.55 + 0.5 * smooth(0.6, 1, s.pn))
	end
	self.vg = damp(self.vg or 0.55, vig, 2, dt)
	self.ui:vignette(self.vg)
	self.red = damp(self.red, if p.state == "grabbed" then 0.55 elseif eyes then clamp((s.pn - 0.45) * 1.3) * (0.7 + 0.3 * sin(t * 5)) elseif p.arm > 0 then 0.10 else 0, 4, dt)
	self.blur = damp(self.blur, if self.gz > self.D.rules.gaze.warn then 0.25 else 0, 5, dt)
	if self.kind == "out" then
		self.F:update(at.X, at.Z)
	end
	self.A:listen(at, dt, self, Sm)
end
-- 세상의 점(m) → 화면 비율(-1~1, 오른쪽·위가 +)과 앞뒤 거리(m)
function Game:project(p: Vector3): (number, number, number)
	local q, size = self.cam:WorldToViewportPoint(p * K), self.cam.ViewportSize
	return q.X / size.X * 2 - 1, 1 - q.Y / size.Y * 2, q.Z / K
end
-- ── 할 수 있는 일 ──
function Game:prompts(Sm)
	local s, p, b, L, W, D = Sm.s, Sm.P[self.me], self.b, {}, self.W, self.D
	if self.cuts.cur or self.paperOn or self.over or self.pause then
		return L
	end
	local function add(id, label, key, f, up)
		table.insert(L, { id = id, label = label, key = key, f = f, up = up })
	end
	local function act(a)
		return function()
			self.ss:act(a)
		end
	end
	local fx, fz = fwd(b.yaw)
	if p.state == "grabbed" then
		add("mash", "뿌리친다", "E", function()
			self.ss:act({ a = "mash" })
			self.shk = max(self.shk, 0.35)
			self.A:sfx("strain")
		end)
		return L
	elseif p.state == "snag" then
		add("mash", "빠져나온다", "E", function()
			self.ss:act({ a = "mash" })
			self.St:shake(b.x, W:ground(b.x, 22) + 1.4, 22, 0.7)
			self.A:sfx("strain")
		end)
		return L
	elseif p.state == "bed" then
		for i, q in D.story.nightmare.say do
			add("dream" .. q.id, q.label, tostring(i), act({ a = "dream", id = q.id }))
		end
		return L
	end
	if self:eyesOn(Sm) then
		local bc = s.bc[self.me]
		if self:pickBell() and s.lo == 0 then
			add("ring", if bc > 0 then "방울 " .. math.ceil(bc) else "방울을 울린다", "E", function()
				local q = self:pickBell()
				if q and self.s.bc[self.me] <= 0 then
					self.ss:act({ a = "ring", id = q })
				end
			end)
		end
		if s.lo == 0 then
			add("hold", if s.hc > 0 then "버티기 " .. math.ceil(s.hc) else "붙잡고 버틴다", "Q", function()
				if self.s.hc <= 0 then
					self.ss:act({ a = "hold" })
				end
			end)
		end
		return L
	end
	if p.state ~= "free" or p.ck >= 0 then
		return L
	end
	local cz = D.map.climb.z
	for i, q in Sm.P do
		if i ~= self.me and s.ph == "night2" and q.state == "grabbed" and dist2(q.x, q.z, b.x, b.z) < 2.6 then
			add("help", "떼어 낸다", "E", function()
				self.ss:act({ a = "help", on = 1, i = i })
				self.A:sfx("strain")
			end, act({ a = "help", on = 0, i = i }))
			return L
		end
	end
	if s.sn > 0 and s.sn ~= self.me and b.side == "out" and Sm.P[s.sn].state == "snag" and dist2(Sm.P[s.sn].x, cz, b.x, b.z) < 3 then
		add("pull", "손을 잡아 당긴다", "E", function()
			self.held = 0.9
			self.ss:act({ a = "pull" })
			self.St:shake(Sm.P[s.sn].x, W:ground(b.x, cz) + 1.3, cz, 0.45)
			self.shk = max(self.shk, 0.16)
			self.A:sfx("strain")
		end)
		return L
	end
	if abs(b.z - cz) < 1.75 and abs(b.x) < 5 and (cz - b.z) * fz / max(1e-3, abs(cz - b.z)) > 0.3 then
		local ok = if s.ph == "fence" or s.ph == "trail" then b.side == "out" elseif s.ph == "chase1" then b.side == "in" else s.ph == "night2"
		if ok then
			local help = false
			for i, q in Sm.P do
				help = help or (i ~= self.me and q.state == "free" and not q.hidden and dist2(q.x, q.z, b.x, b.z) < 4.5)
			end
			add("climb", if p.arm > 0 then (if help then "부축을 받아 넘는다" else "한 팔로 넘는다") else "울타리를 넘는다", "E", act({ a = "climb" }))
		end
	end
	local db, all = dist2(b.x, b.z, 0, -32), true
	for _, q in Sm.P do
		all = all and q.human
	end
	if s.sub == "open" and db < 2.6 and s.ph == "approach" then
		add("open", "상자를 연다", "E", act({ a = "open" }))
	elseif s.sub == "touch" and s.ph == "box" and all and db < 2.6 then
		add("touch", "막대를 만져 본다", "E", act({ a = "touch" }))
	end
	if s.ph == "house" and s.sub == "show" then
		if dist2(b.x, b.z, 1.75, -0.15) < 2.3 and (self.fbT or 0) >= 1 then
			add("show", "문양을 보여준다", "E", act({ a = "show" }))
		end
	elseif s.ph == "house" and s.sub == "explore" then
		local q, bd, size = nil, 9, self.cam.ViewportSize
		for _, t in D.house.things do
			local d = dist2(t.p[1], t.p[3], b.x, b.z)
			if d <= 1.9 then
				local x, y, z = self:project(v3(t.p[1], t.p[2], t.p[3]))
				local e = hypot(x * size.X / size.Y, y)
				if z > 0 and e < 0.62 and e + d * 0.15 < bd then
					bd, q = e + d * 0.15, t
				end
			end
		end
		if q then
			add("look:" .. q.id, "살펴본다", "E", function()
				self:inspect(q)
			end)
		end
	end
	if s.ph == "night2" and s.lo == 0 then
		for _, q in s.st do
			if q[4] == 0 and dist2(q[2], q[3], b.x, b.z) < 1.9 then
				add("pick", "막대를 줍는다", "E", act({ a = "pick", id = q[1] }))
				break
			end
		end
		if db < 2.7 and s.c2 == 0 and table.find(s.b.s, 0) then
			add("box", "상자를 들여다본다", "E", function()
				self:openBox()
			end)
		end
	end
	return L
end
function Game:inspect(q)
	local tx = self.D.story.inspect[q.id]
	self.ss:act({ a = "look", id = q.id })
	if not tx or q.id == "tansu" then
		self.A:sfx("drawer")
		return
	end
	self.A:sfx(({ tv = "tv", clock = "tick", radio = "tv", kettle = "clink", calendar = "paper", photo = "paper", phonebox = "low" })[q.id] or "wood")
	self.insp[q.id] = (self.insp[q.id] or 0) % #tx + 1
	self.ui:say({ who = "cap", text = tx[self.insp[q.id]], d = 3.6 })
end
-- 지금 바라보는 쪽의 방울. 방울 id를 돌려준다
function Game:pickBell(): number?
	local m, r, bs = self.sm.m, nil, -9
	if not m then
		return nil
	end
	for _, q in self.D.map.bells do
		local at = self:bellAt(q.id)
		local d = dist2(at.X, at.Z, m.x, m.z)
		if d >= 6 then
			local sc = -abs(wrapPi(yawTo(at.X - m.x, at.Z - m.z) - self.b.yaw)) * 2.2 - d * 0.012
			if sc > bs then
				bs, r = sc, q.id
			end
		end
	end
	return r
end
function Game:key(k: string, down: boolean)
	for _, a in self.pl or {} do
		if a.key == k then
			if down then
				a.f()
			elseif a.up then
				a.up()
			end
			return
		end
	end
end
-- ── 막대 놓기 ──
function Game:openBox()
	if self.boxOn then
		return
	end
	self.ss:act({ a = "boxin" })
	self.boxOn, self.bk, self.input.free, self.light, self.dir = true, 0, true, false, 0
	self.slot = table.find(self.s.b.s, 0) or 1
	self.ui:openBox(self)
	self.A:sfx("wood")
end
function Game:closeBox()
	if not self.boxOn then
		return
	end
	self.boxOn, self.input.free = false, false
	self.ui:closeBox()
	self.St.ghost.visible = false
	for i = 1, 6 do
		self.St:mark(i, 0, Color3.new())
	end
	self.b.yaw, self.b.pitch = 0, -0.35
end
function Game:pickSlot(i: number)
	if self.s.b.s[i] == 0 then
		self.slot = i
		self.A:sfx("click")
	end
end
function Game:placeStick()
	local s = self.s.b
	if s.s[self.slot] ~= 0 or s.t < 1 then
		self.ui:hint(if s.t < 1 then "놓을 막대가 없다" else "이미 맞는 자리다", 2.4)
		return
	end
	self.ss:act({ a = "place", s = self.slot, d = self.dir })
end
function Game:turn(d: number)
	self.dir = (self.dir + d) % 8
	self.A:sfx("tock")
end
function Game:togglePaper(v: boolean?)
	if not self.paper then
		return
	end
	self.paperOn = if v ~= nil then v else not self.paperOn
	self.ui:showPaper(if self.paperOn then 1 else 0)
	self.A:sfx("paper")
	self.input.free = self.paperOn or self.boxOn
end
function Game:boxTick(dt: number, s)
	local St, b = self.St, s.b
	local near = s.ph == "night2" and dist2(self.b.x, self.b.z, 0, -32.5) < 9
	if self.glow then
		self.glow.t -= dt
		if self.glow.t <= 0 then
			self.glow = nil
		end
	end
	-- 맞춘 막대의 붉은 끝이 빛난다. 도움말은 겹쳐 놓은 붉은 막대로 보인다
	for i, h in St.hints do
		local o, d = 0, 0
		if near and b.s[i] == 0 then
			if self.glow and self.glow.s == i then
				o, d = 0.75 * smooth(0, 0.4, self.glow.t), self.glow.d
			elseif b.h then
				o, d = 0.20 + 0.08 * sin(self.t * 2 + i), b.h[i]
			end
		end
		h.visible = o > 0.01
		if h.visible then
			h.cf = CFrame.new(h.cf.Position) * Stage.dirRot(d)
			for _, p in h.things[1].parts do
				p.Transparency = 1 - o
			end
		end
	end
	if not self.boxOn then
		return
	end
	if b.s[self.slot] ~= 0 then
		self.slot = table.find(b.s, 0) or self.slot
	end
	local g = St.ghost
	g.visible = b.s[self.slot] == 0 and b.t > 0
	if g.visible then
		local x, z = Stage.slotPos(self.slot)
		St.ghostRot = St.ghostRot:Lerp(Stage.dirRot(self.dir), 1 - exp(-16 * dt))
		g.cf = CFrame.new(x, 0.105 + sin(self.t * 2.4) * 0.004, z) * St.ghostRot
	end
	for i = 1, 6 do
		local bad = b.l == i and b.w > 0
		St:mark(i, if b.s[i] ~= 0 then 0 elseif i == self.slot then 0.9 elseif bad then 0.55 else 0.28, if bad then Color3.new(0.95, 0.16, 0.10) else Color3.new(0.75, 0.62, 0.42))
	end
	local q = self.s.P[self.me]
	if q.state ~= "free" or s.c2 == 1 or s.lo == 1 or not table.find(b.s, 0) then
		return self:closeBox()
	end
	local pts = {}
	for i = 1, 6 do
		local x, z = Stage.slotPos(i)
		local at = self.cam:WorldToViewportPoint(St.box:point(v3(x, 0.1, z)) * K)
		pts[i] = Vector2.new(at.X, at.Y)
	end
	self.ui:boxTick(pts, self.slot, b)
end
-- ── 허리 아래를 보았는가 ── 화면 안에 들어왔는지는 여기서만 알 수 있고, 거리와 상태는 서버가 다시 확인한다
function Game:gaze(dt: number)
	local R, s, hit = self.D.rules.gaze, self.s, false
	local p = s.P[self.me]
	if s.ph == "night2" and not self.cuts.cur then
		if self:eyesOn(self.sm) then
			hit = self.b.pitch < R.bDown
		elseif p.state == "free" and self.kk.r.shown and self.near < R.maxDist and not self.boxOn and self.sm.m and self.sm.m.st ~= "cling" and self.sm.m.st ~= "lunge" then
			local n, c, size = 0, self.cam.CFrame.Position / K, self.cam.ViewportSize
			for _, q in self.kk:lower(9) do
				local d = (q - c).Magnitude
				local x, y, z = self:project(q)
				if d <= R.maxDist and z > 0 and abs(x) <= R.half * min(1, size.Y / size.X * 1.5) * 1.15 and abs(y) <= R.half * 1.15 then
					local lit = d < R.darkDist
					for _, l in self.lit or {} do
						local e = q - l.p
						lit = lit or (e.Magnitude < 24 and e.Unit:Dot(l.d) > 0.955)
					end
					if lit and self.W:block(c.X, c.Z, q.X, q.Z) <= 0.6 and self.W:ground((c.X + q.X) / 2, (c.Z + q.Z) / 2) <= (c.Y + q.Y) / 2 + 0.1 then
						n += 1
					end
				end
			end
			hit = n >= 2
		end
	end
	self.gz = clamp(self.gz + (if hit then dt else -dt * R.decay), 0, R.limit + 0.1) -- 오래 보아도 푸른 화면이 몇 초 뒤에는 풀린다
	local w = smooth(R.warn * 0.6, R.limit, self.gz) * (if hit then 1 else 0.55)
	self.cold = damp(self.cold, if self.saw then max(0.10, w) else w, if hit then 9 else 3, dt)
	self.A.cold = self.cold
	if self.gz >= R.limit and not self.saw then
		self.saw = true
		self.ss:act({ a = "seen" })
		self.A:seen()
		self.ui:seen()
		self.shk = 0.5
	end
end
-- ── 화면 글자 ──
function Game:hud(dt: number, Sm)
	local s, ui, p, cut = Sm.s, self.ui, Sm.P[self.me], self.cuts.cur
	ui.touch = self.input.touch
	self:boxTick(dt, s)
	self.pl = if self.boxOn then {} else self:prompts(Sm)
	ui:acts(self.pl, function(a, down)
		for _, q in self.pl do
			if q.id == a.id then
				a = q
			end
		end
		if down then
			a.f()
		elseif a.up then
			a.up()
		end
	end)
	local eyes, touch, free = self:eyesOn(Sm), self.input.touch, p.state == "free"
	local g = s.g
	if cut or self.over then
		g = nil
	elseif p.state == "bed" then
		g = { text = self.D.story.nightmare.goal }
	elseif eyes then
		g = { text = self.D.story.goals.eyes }
	end
	ui:goal(g)
	ui.bl.Visible = touch and free and not (cut or self.kind == "house" or eyes or self.boxOn or self.over)
	ui.bl.BackgroundColor3 = if self.light then Color3.fromRGB(150, 124, 70) else Color3.fromRGB(6, 8, 11)
	ui.bp.Visible = touch and self.paper ~= nil and s.ph == "night2" and free and not (cut or eyes or self.boxOn)
	ui.bm.Visible = not self.over
	ui.bm.Text = if touch then "메뉴" else "메뉴 [P]"
	local st, k = self.input.stick, ui.scale.k
	local ghost = touch and not cut and free and not self.boxOn and s.ph == "trail" and self.tutM ~= nil and self.tutM.move < 1
	ui.stickE.Visible = st.on or ghost
	if st.on then
		ui.stickE.Position = UDim2.fromOffset(st.ox / k, st.oy / k)
		ui.nub.Position = UDim2.new(0.5, st.x * 40, 0.5, st.y * 40)
	else
		ui.stickE.Position, ui.nub.Position = UDim2.new(0, 112, 1, -118), UDim2.fromScale(0.5, 0.5)
	end
	if cut then
		self.skipT -= dt
		ui.skipE.Visible = self.skipT <= 0 and cut.id ~= "box" and not self.over
		local humans = 0
		for _, q in s.P do
			humans += if q.human then 1 else 0
		end
		ui.skipE.Text = if not self.skipped then (if touch then "건너뛰기" else "건너뛰기 [Space]") elseif humans > 1 then "다른 사람을 기다리는 중" else "건너뛰는 중"
	else
		ui.skipE.Visible = false
	end
	local pull = p.state == "snag" or (s.sn > 0 and self.pl[1] ~= nil and self.pl[1].id == "pull")
	ui:mash(if p.state == "grabbed" then p.mash / self.D.rules.night2.grabMash elseif pull then s.pl / self.D.rules.night1.pullNeed else nil)
	ui.cross.BackgroundTransparency = if not cut and not self.boxOn and self.pl[1] and self.pl[1].id ~= "mash" then 0.4 else 1
	ui:dream(p.state == "bed" and s.sub == "explore" and not cut)
	local bx = nil
	if eyes and s.lo == 0 then
		local id = self:pickBell()
		if id then
			local x, y, z = self:project(self:bellAt(id))
			x = if z < 0 then (if x > 0 then -0.82 else 0.82) else clamp(x, -0.82, 0.82)
			bx = Vector2.new(x * 0.5 + 0.5, clamp(-y, -0.6, 0.3) * 0.5 + 0.5)
		end
	end
	ui:eyes(bx)
	ui:time(if s.ph == "night2" and s.sub ~= "enter" and s.sub ~= "" and s.c2 == 0 and s.lo == 0 and not cut then 1 - s.pn else nil)
	ui:heavy()
	if self.tutS and not cut then
		self.tutT += dt
		local q = self.tutS[1]
		if not q then
			self.tutS = nil
			ui:hint("")
		else
			if self.tutSh ~= q[1] then
				self.tutSh, self.tutT = q[1], 0
				ui:hint(q[2], 0)
			end
			local m = self.tutM
			local done = if q[1] == "move" then m.move > 3 elseif q[1] == "look" then m.look > 0.7 else m.light
			if (done and self.tutT > 1.6) or self.tutT > 14 then
				table.remove(self.tutS, 1)
			end
		end
	end
end
return Game
