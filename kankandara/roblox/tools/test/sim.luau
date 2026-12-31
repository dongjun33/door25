-- web.mjs와 같은 판을 옮긴 규칙(Luau)으로 돌린다. luau sim.luau -a 번호 씨앗
local Shared = "@game/ReplicatedStorage/Shared"
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local World = require("@game/ReplicatedStorage/Shared/kankandara/World")
local Sim = require("@game/ServerScriptService/Server/kankandara/Sim")
local Bot = require("@game/ServerScriptService/Server/kankandara/Bot")
local D = {
	map = require("@game/ReplicatedStorage/Shared/kankandara/data/Map"),
	rules = require("@game/ReplicatedStorage/Shared/kankandara/data/Rules"),
	story = require("@game/ReplicatedStorage/Shared/kankandara/data/Story"),
	monster = require("@game/ReplicatedStorage/Shared/kankandara/data/Monster"),
	house = require("@game/ReplicatedStorage/Shared/kankandara/data/House"),
}
local C = require("@cases")
local W, PL = World.new(D.map, D.house, D.rules), D.rules.player
local dist2 = M.dist2
local function n(v)
	local r = math.floor(v * 1e9 + 0.5)
	return string.format("%.0f", if r == 0 then 0 else r)
end
local ci, seed = ...
local case = C[tonumber(ci) + 1]
local humans, plan, lv = case[2], case[3], case[4]
local isH, seats, body, bots, out = {}, {}, {}, {}, {}
for _, h in humans do
	isH[h + 1] = true
end
for i = 1, 3 do
	seats[i] = { human = isH[i] == true }
end
local sim = Sim.new({ data = D, world = W, seats = seats, seed = tonumber(seed) })
for i = 1, 3 do
	bots[i] = Bot.new(W, D, i, if type(plan) == "table" then plan[i] else plan, sim.layout)
	body[i] = { x = 0, z = 0, yaw = 0, side = "out", tele = -1 }
end
print("layout " .. table.concat(sim.layout, ",") .. " known " .. table.concat(sim.known, ","))
local dt, T, left, finish, tick = 1 / 20, 0, false, nil, 0
while T < 2400 do
	local s = sim:snapshot()
	for i, a in s.p do
		if not isH[i] or a[13] == 0 then
			continue
		end
		local p, b = Sim.P(a), body[i]
		if b.tele ~= p.tele or p.ck >= 0 or p.state ~= "free" then
			b.x, b.z, b.side, b.tele, b.yaw = p.x, p.z, p.side, p.tele, p.yaw
		end
		local o = bots[i]:think(s, b, dt)
		local sp = 0
		if o.mx ~= 0 or o.mz ~= 0 then
			sp = if o.run then PL.run elseif o.slow then PL.slow else PL.walk
		end
		if p.state == "free" and p.ck < 0 and not sim.cutId then
			local x, z = W:move(b.side, b.x, b.z, o.mx * sp * dt, o.mz * sp * dt)
			sp = dist2(x, z, b.x, b.z) / dt
			b.x, b.z, b.yaw = x, z, o.yaw
		end
		sim:input(i, { x = b.x, z = b.z, w = b.yaw, p = o.pitch, s = sp, l = o.light, e = b.tele })
		for _, act in o.acts do
			sim:act(i, act)
		end
	end
	if lv and T > lv[1] and not left and sim.ph == lv[2] then
		left = true
		sim:leave(lv[3] + 1)
	end
	sim:step(dt)
	tick += 1
	for _, e in sim.events do
		local l = `ev {tick} {e.t}`
		if e.t == "say" then
			l ..= ` {e.who} {e.name} {e.text} {n(e.d)}`
		end
		if e.i then
			l ..= " i" .. e.i
		end
		if e.x then
			l ..= " x" .. n(e.x)
		end
		if e.t == "paper" then
			local k = {}
			for j, q in e.k do
				k[j] = `{q[1]}:{q[2]}`
			end
			l ..= " " .. table.concat(k, ",")
		end
		print(l)
		if e.t == "result" then
			finish = e
		end
	end
	table.clear(sim.events)
	if tick % 10 == 0 then
		local Mo, g, l = sim.M, sim.goal, {}
		table.insert(l, `{tick} | {sim.ph} | {sim.sub} | {if g then g.k .. (g.n or "") else "-"} | {n(sim.pain)} | {n(sim.pull)} | {sim.fails} | {sim.snagged or 0}`)
		for _, p in sim.P do
			table.insert(l, table.concat({ n(p.x), n(p.z), n(p.yaw), n(p.spd), p.side, p.state, if p.light then 1 else 0, p.arm, p.sticks, p.tele, if p.seen then 1 else 0 }, " "))
		end
		table.insert(l, if Mo.on then table.concat({ Mo.st, n(Mo.x), n(Mo.y), n(Mo.z), n(Mo.yaw), n(Mo.v), #Mo.path }, " ") else "off")
		table.insert(l, table.concat(sim.box.slots, ""))
		print(table.concat(l, " | "))
	end
	if finish then
		local r = {}
		for i, q in finish.res do
			r[i] = (if q.seen then "S" else "") .. (if q.taken then "T" else "") .. (if q.lost then "L" else "-")
		end
		print(`end {finish.e} {tick} {table.concat(r, " ")}`)
		break
	end
	T += dt
end
