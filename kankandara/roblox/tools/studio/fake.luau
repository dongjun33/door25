-- Studio 없이 장소 파일을 돌려 보는 흉내. lune의 진짜 Instance·CFrame에 이 게임이 쓰는 엔진 기능만 얹는다.
-- 화면을 그리지는 않는다. 물리·네트워크·렌더링은 진짜와 다르므로 "코드가 끝까지 도는가"를 보는 용도다.
local roblox = require("@lune/roblox")
local fs = require("@lune/fs")
local luau = require("@lune/luau")
local V3, CF, Enum = roblox.Vector3, roblox.CFrame, roblox.Enum
local F = { place = { PlaceId = 0, JobId = "", PrivateServerId = "", PrivateServerOwnerId = 0 }, touch = false, now = 0, side = "server", logs = {}, errors = {}, kinds = {}, drop = 0, lag = 0.04, big = 0, sent = 0, snaps = 0 }
local R = { seed = 1 }
local function rnd()
	R.seed = (R.seed * 16807) % 2147483647
	return R.seed / 2147483647
end
F.rnd = rnd

-- ── 시간과 줄 세우기 ──
local queue, sideOf = {}, setmetatable({}, { __mode = "k" })
local function report(co, err)
	local t = debug.traceback(co, tostring(err))
	table.insert(F.errors, `[{F.side} {string.format("%.2f", F.now)}] {t}`)
	-- 같은 오류는 한 번만 보인다
	local k = string.gsub(tostring(err), "\n.*", "")
	F.kinds[k] = (F.kinds[k] or 0) + 1
	if F.kinds[k] == 1 then
		print("오류", F.errors[#F.errors])
	end
end
local function resume(co, side, ...)
	local was = F.side
	F.side = side
	sideOf[co] = side
	local ok, err = coroutine.resume(co, ...)
	F.side = was
	if not ok then
		report(co, err)
	end
end
local function later(t, side, f)
	table.insert(queue, { t = F.now + t, side = side, f = f })
end
F.later = later
local task = {}
local dead = setmetatable({}, { __mode = "k" })
function task.spawn(f, ...)
	local co = if type(f) == "thread" then f else coroutine.create(f)
	resume(co, sideOf[co] or F.side, ...)
	return co
end
function task.defer(f, ...)
	return task.delay(0, f, ...)
end
function task.delay(t, f, ...)
	local co, a, side = if type(f) == "thread" then f else coroutine.create(f), table.pack(...), F.side
	later(t or 0, side, function()
		if not dead[co] then
			resume(co, side, table.unpack(a, 1, a.n))
		end
	end)
	return co
end
function task.wait(t)
	local co, t0, side = coroutine.running(), F.now, F.side
	later(math.max(t or 0, 1 / 60), side, function()
		if not dead[co] then
			resume(co, side, F.now - t0)
		end
	end)
	return coroutine.yield()
end
function task.cancel(co)
	dead[co] = true
end
function F.pump()
	local again = true
	while again do
		again = false
		local list = queue
		queue = {}
		table.sort(list, function(a, b)
			return a.t < b.t
		end)
		for _, q in list do
			if q.t <= F.now + 1e-9 then
				again = true
				local was = F.side
				F.side = q.side
				q.f()
				F.side = was
			else
				table.insert(queue, q)
			end
		end
	end
end

-- ── 신호 ──
local Signal = {}
Signal.__index = Signal
function F.signal()
	return setmetatable({ list = {} }, Signal)
end
function Signal:Connect(f)
	assert(type(f) == "function", "Connect에 함수가 아닌 것")
	local c = { f = f, side = F.side, Connected = true }
	function c.Disconnect(q)
		q.Connected = false
		local i = table.find(self.list, q)
		if i then
			table.remove(self.list, i)
		end
	end
	table.insert(self.list, c)
	return c
end
function Signal:Once(f)
	local c
	c = self:Connect(function(...)
		c:Disconnect()
		f(...)
	end)
	return c
end
function Signal:Wait()
	local co, side = coroutine.running(), F.side
	self:Once(function(...)
		local a = table.pack(...)
		later(0, side, function()
			resume(co, side, table.unpack(a, 1, a.n))
		end)
	end)
	return coroutine.yield()
end
function Signal:Fire(...)
	for _, c in table.clone(self.list) do
		if c.Connected then
			resume(coroutine.create(c.f), c.side, ...)
		end
	end
end

-- ── 엔진 기능 ──
F.used = {}
local extra = {} -- 저장되지 않는 값
local ids = setmetatable({}, { __mode = "k" })
local function store(i)
	-- lune의 Instance는 부를 때마다 새 껍데기가 나올 수 있어 UniqueId 대신 속성 번호로 묶는다
	local k = i:GetAttribute("__k")
	if not k then
		F.n = (F.n or 0) + 1
		k = F.n
		i:SetAttribute("__k", k)
	end
	local s = extra[k]
	if not s then
		s = {}
		extra[k] = s
	end
	return s
end
F.store = store
local function method(class, name, f)
	local k = class .. ":" .. name
	if not F.used[k] then
		roblox.implementMethod(class, name, function(...)
			return F.used[k](...)
		end)
	end
	F.used[k] = f -- 시험마다 다르게 바꿔 끼울 수 있다
end
F.method = method
local function prop(class, name, get, set)
	F.used[class .. "." .. name] = true
	roblox.implementProperty(class, name, get, set or function()
		error(`{class}.{name}은 바꿀 수 없다`)
	end)
end
local function event(class, name)
	prop(class, name, function(i)
		local s = store(i)
		s[name] = s[name] or F.signal()
		return s[name]
	end)
end
F.event = event
local function value(class, name, default)
	prop(class, name, function(i)
		local v = store(i)[name]
		if v == nil then
			return if type(default) == "function" then default(i) else default
		end
		return v
	end, function(i, v)
		store(i)[name] = v
	end)
end
function F.fire(i, name, ...)
	local s = store(i)[name]
	if s then
		s:Fire(...)
	end
end
event("DataModel", "Loaded")
method("DataModel", "IsLoaded", function() return true end)
method("DataModel", "BindToClose", function() end)
method("Instance", "WaitForChild", function(i, n, t)
	local e = F.now + (t or 5)
	while true do
		local c = i:FindFirstChild(n)
		if c then
			return c
		end
		if F.now > e then
			if t then
				return nil
			end
			error(`{i:GetFullName()}에 {n}이 끝내 생기지 않는다`)
		end
		task.wait(0.05)
	end
end)
method("Instance", "GetPropertyChangedSignal", function(i, n)
	local s = store(i)
	s["ch" .. n] = s["ch" .. n] or F.signal()
	return s["ch" .. n]
end)
-- 자리
event("Humanoid", "Died")
method("WorldRoot", "BulkMoveTo", function(_, parts, cfs)
	assert(#parts == #cfs)
	for i, p in parts do
		p.CFrame = cfs[i]
	end
end)
method("Camera", "WorldToViewportPoint", function(c, p)
	local q, v = c.CFrame:Inverse() * p, c.ViewportSize
	local h = math.tan(math.rad(c.FieldOfView) / 2)
	local d = -q.Z
	local dd = if math.abs(d) < 1e-4 then 1e-4 else d
	local x, y = q.X / (dd * h * v.X / v.Y), q.Y / (dd * h)
	return V3.new((x + 1) / 2 * v.X, (1 - y) / 2 * v.Y, d), d > 0 and math.abs(x) < 1 and math.abs(y) < 1
end)
-- 서비스
method("RunService", "IsServer", function() return F.side == "server" end)
method("RunService", "IsClient", function() return F.side == "client" end)
method("RunService", "IsStudio", function() return true end)
event("RunService", "Heartbeat")
F.steps = {}
method("RunService", "BindToRenderStep", function(_, n, _, f) F.steps[n] = f end)
event("Players", "PlayerAdded")
event("Players", "PlayerRemoving")
method("Players", "GetPlayers", function() return if F.player then { F.player } else {} end)
event("Player", "CharacterAdded")

method("Player", "GetJoinData", function() return {} end)
method("Player", "LoadCharacterAsync", function(p)
	F.loads = (F.loads or 0) + 1
	local m = roblox.Instance.new("Model")
	m.Name = "시험"
	for _, n in { "HumanoidRootPart", "Head" } do
		local b = roblox.Instance.new("Part")
		b.Name = n
		b.Parent = m
	end
	roblox.Instance.new("Humanoid").Parent = m
	m.Parent = F.game:GetService("Workspace")
	p.Character = m
	F.fire(p, "CharacterAdded", m)
end)
event("TeleportService", "TeleportInitFailed")
method("TeleportService", "GetTeleportSetting", function() return nil end)
method("TeleportService", "SetTeleportSetting", function() end)
method("StarterGui", "SetCoreGuiEnabled", function() end)
for _, n in { "InputBegan", "InputChanged", "InputEnded", "WindowFocusReleased" } do
	event("UserInputService", n)
end
method("UserInputService", "GetFocusedTextBox", function() return nil end)
method("UserInputService", "GetMouseDelta", function() return roblox.Vector2.new(0, 0) end)
-- 해와 달: 진짜 식은 모른다. 시각과 위도로 도는 근사값
local function sky(l, off)
	local a, b = (l.ClockTime / 24) * math.pi * 2 + off, math.rad(l.GeographicLatitude)
	return (CF.Angles(b, 0, 0) * V3.new(-math.sin(a), -math.cos(a), 0)).Unit
end
method("Lighting", "GetSunDirection", function(l) return sky(l, 0) end)
method("Lighting", "GetMoonDirection", function(l) return sky(l, math.pi) end)
method("TweenService", "Create", function(_, o, info, goal)
	return {
		Play = function()
			for k, v in goal do
				local s = store(o)
				local id = (s["tw" .. k] or 0) + 1
				s["tw" .. k] = id
				local from = (o :: any)[k]
				local n = math.max(1, math.ceil(info.Time * 15))
				for i = 1, n do
					later(info.Time * i / n, F.side, function()
						if s["tw" .. k] == id then
							pcall(function() -- 지워진 것에 남은 움직임은 진짜에서도 아무 일도 없다
								o[k] = if type(from) == "number" then from + (v - from) * i / n else (from :: any):Lerp(v, i / n)
							end)
						end
					end)
				end
			end
		end,
	}
end)
-- 소리
F.heard = {}
event("Sound", "Ended")
method("Sound", "Play", function(i)
	store(i).on = true
	F.heard[i.Name] = (F.heard[i.Name] or 0) + 1
	if not i.Looped then
		later(2, F.side, function()
			F.fire(i, "Ended", "")
		end)
	end
end)
-- 단추
for _, n in { "Activated", "MouseButton1Down", "MouseButton1Up" } do
	event("GuiButton", n)
end
event("GuiObject", "MouseLeave")
-- 통신: 조금 늦게, 잃어도 되는 것은 가끔 잃어버리며 도착한다
local function check(v, d)
	local t = typeof(v)
	if t == "table" then
		local n, m = 0, #v
		for k, x in v do
			n += 1
			assert(type(k) == "number" or type(k) == "string", "보낼 수 없는 열쇠")
			check(x, d + 1)
		end
		assert(m == 0 or m == n, "번호와 이름이 섞인 표는 보낼 때 이름 쪽이 사라진다")
		for i = 1, m do
			assert(v[i] ~= nil, "중간이 빈 표")
		end
	elseif not (t == "number" or t == "string" or t == "boolean" or t == "nil" or t == "buffer") then
		error("보낼 수 없는 값 " .. t)
	end
end
local function size(v): number
	local t = type(v)
	if t == "buffer" then
		return buffer.len(v) + 3
	elseif t == "string" then
		return #v + 2
	elseif t == "table" then
		local n = 2
		for k, x in v do
			n += (if type(k) == "string" then #k + 2 else 0) + size(x)
		end
		return n
	end
	return 9
end
local function copy(v)
	if type(v) == "table" then
		local o = {}
		for k, x in v do
			o[k] = copy(x)
		end
		return o
	end
	return v
end
for _, class in { "RemoteEvent", "UnreliableRemoteEvent" } do
	local loose = class ~= "RemoteEvent"
	event(class, "OnServerEvent")
	event(class, "OnClientEvent")
	local last = 0
	local function send(i, to, side, ...)
		local a = table.pack(...)
		local n = 0
		for k = 1, a.n do
			check(a[k], 0)
			a[k] = copy(a[k])
			n += size(a[k])
		end
		if loose then
			F.sent += 1
			F.big = math.max(F.big, n)
			assert(n <= 1000, "잃어도 되는 통로에 " .. n .. "바이트")
			if rnd() < F.drop then
				return
			end
		end
		local t = F.lag * (if loose then 0.7 + rnd() * 0.9 else 1)
		later(t, side, function()
			F.fire(i, to, table.unpack(a, 1, a.n))
		end)
	end
	method(class, "FireClient", function(i, _p, ...) send(i, "OnClientEvent", "client", ...) end)
	method(class, "FireServer", function(i, ...)
		local a = table.pack(...)
		send(i, "OnServerFrom", "server", table.unpack(a, 1, a.n))
	end)
end
do -- 서버로 온 것에는 보낸 사람을 붙인다
	local fire = F.fire
	F.fire = function(i, name, ...)
		if name == "OnServerFrom" then
			return fire(i, "OnServerEvent", F.player, ...)
		end
		return fire(i, name, ...)
	end
end

-- ── 모듈 ──
local loaded = { server = {}, client = {} }
local Random = {}
function Random.new(seed)
	local s = seed or math.floor(rnd() * 1e9)
	local o = {}
	function o:NextNumber(a, b)
		s = (s * 48271 + 11) % 2147483647
		local k = s / 2147483647
		return if a then a + (b - a) * k else k
	end
	function o:NextInteger(a, b)
		return a + math.floor(o:NextNumber() * (b - a + 1))
	end
	return o
end
local base = {
	Vector3 = V3, Vector2 = roblox.Vector2, CFrame = CF, Color3 = roblox.Color3, UDim = roblox.UDim, UDim2 = roblox.UDim2, Enum = Enum, Instance = roblox.Instance,
	NumberSequence = roblox.NumberSequence, NumberSequenceKeypoint = roblox.NumberSequenceKeypoint, ColorSequence = roblox.ColorSequence, NumberRange = roblox.NumberRange,
	Font = setmetatable({ fromEnum = function(e) return roblox.Font.fromEnum(e) end }, { __index = roblox.Font }), Random = Random,
	TweenInfo = { new = function(t, style) return { Time = t, Style = style } end },
	__place = setmetatable({}, { __index = function(_, k) return F.place[k] end }),
	task = task, os = { clock = function() return F.now end, time = os.time, date = os.date },
	print = function(...) print(...) end,
	warn = function(...)
		local t = {}
		for i, v in { ... } do
			t[i] = tostring(v)
		end
		table.insert(F.logs, table.concat(t, " "))
		print("경고", table.concat(t, " "))
	end,
}
for _, n in { "assert", "error", "getmetatable", "setmetatable", "ipairs", "pairs", "next", "pcall", "xpcall", "rawequal", "rawget", "rawset", "rawlen", "select", "tonumber", "tostring", "type", "typeof", "unpack", "math", "string", "table", "coroutine", "bit32", "utf8", "buffer", "debug" } do
	base[n] = (getfenv() :: any)[n]
end
local lib = { assert = assert, error = error, getmetatable = getmetatable, setmetatable = setmetatable, ipairs = ipairs, pairs = pairs, next = next, pcall = pcall, xpcall = xpcall, rawequal = rawequal, rawget = rawget, rawset = rawset, rawlen = rawlen, select = select, tonumber = tonumber, tostring = tostring, type = type, typeof = typeof, unpack = unpack, math = math, string = string, table = table, coroutine = coroutine, bit32 = bit32, utf8 = utf8, buffer = buffer, debug = debug }
for k, v in lib do
	base[k] = v
end
local function find(from, path)
	local at
	if string.sub(path, 1, 5) == "@game" then
		at = F.game
		path = string.sub(path, 7)
	else
		at = from.Parent
	end
	for _, s in string.split(path, "/") do
		if s == ".." then
			at = at.Parent
		elseif s ~= "." then
			at = if at == F.game then at:GetService(s) else at:FindFirstChild(s)
		end
		assert(at, `{from:GetFullName()}: {path}를 찾을 수 없다`)
	end
	return at
end
function F.run(inst, side, patch)
	local cache = loaded[side]
	local name = inst:GetFullName()
	if cache[name] then
		assert(cache[name].done, "서로 부르는 모듈: " .. name)
		return cache[name].v
	end
	local slot = { done = false, v = nil }
	cache[name] = slot
	local env = setmetatable({
		game = F.game, workspace = F.game:GetService("Workspace"), script = inst,
		require = function(q)
			return F.run(if type(q) == "string" then find(inst, q) else q, side)
		end,
	}, { __index = base })
	env._G = env
	local src = inst.Source
	if patch then
		src = patch(src)
	end
	-- 흉내 환경의 game에는 이 값들의 기본값이 없다
	src = string.gsub(src, "game%.(P?%a+Id)%f[%W]", "__place.%1")
	-- 함께 쓰는 표에 없는 이름은 바로 오류로 알린다
	setmetatable(env, { __index = function(_, k)
		local v = base[k]
		if v == nil then
			error(`{name}: 모르는 이름 {k}`, 2)
		end
		return v
	end })
	local f = luau.load(src, { debugName = name, environment = env, injectGlobals = false, codegenEnabled = true })
	slot.v = f()
	slot.done = true
	return slot.v
end
function F.module(path)
	return loaded.client[path] or loaded.server[path]
end
F.loaded = loaded
function F.open(file)
	F.game = roblox.deserializePlace(fs.readFile(file))
	-- 저장되지 않아 기본값이 없는 것들
	for class, l in { UserInputService = { TouchEnabled = F.touch, MouseEnabled = not F.touch, MouseBehavior = Enum.MouseBehavior.Default, MouseIconEnabled = true }, GuiService = { TouchControlsEnabled = true } } do
		for k, v in l do
			F.game:GetService(class)[k] = v
		end
	end
	local w = F.game:GetService("Workspace")
	local cam = roblox.Instance.new("Camera")
	cam.Name = "Camera"
	cam.Parent = w
	roblox.implementProperty("Workspace", "CurrentCamera", function() return cam end, function() end)
	F.camera = cam
	cam.ViewportSize, cam.FieldOfView, cam.CFrame = roblox.Vector2.new(1280, 720), 70, CF.identity
	return F.game
end
function F.join()
	local p = roblox.Instance.new("Player")
	p.Name, p.UserId, p.DisplayName = "Tester", 7001, "시험"
	local g = roblox.Instance.new("PlayerGui")
	g.Name = "PlayerGui"
	g.Parent = p
	p.Parent = F.game:GetService("Players")
	F.player = p
	F.game:GetService("Players").LocalPlayer = p
	local was = F.side
	F.side = "server"
	F.fire(F.game:GetService("Players"), "PlayerAdded", p)
	F.side = was
	return p
end
function F.step(dt)
	F.now += dt
	F.pump()
	F.fire(F.game:GetService("RunService"), "Heartbeat", dt)
	for _, f in F.steps do
		resume(coroutine.create(f), "client", dt)
	end
end
function F.spawn(side, f)
	resume(coroutine.create(f), side)
end
return F
