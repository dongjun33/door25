--!nonstrict
-- 숲(웹판 src/client/forest.js). 땅은 처음에 한 번 놓고, 나무와 풀은 카메라 둘레의 것만 놓았다 거둔다.
-- 물건마다 이름표(key)를 붙여, 새로 생긴 것과 사라진 것만 바꾼다.
local M = require("@game/ReplicatedStorage/Shared/lib/Math")
local Units = require("@game/ReplicatedStorage/Shared/Units")
local Place = require("@game/ReplicatedStorage/Shared/kankandara/data/Place")
local A = require("../lib/Assets")
local rng, fbm, dist2, smooth = M.rng, M.fbm, M.dist2, M.smooth
local K, S = Units.K, 3
local floor, ceil, cos, sin, atan = math.floor, math.ceil, math.cos, math.sin, math.atan
local KINDS = {
	fir = { "sugi0", "sugi1", "sugi2" }, sacred = { "sugi0", "sugi1", "sugi2" }, fir2 = { "fir0", "fir1" },
	pine = { "pine0", "pine1" }, pine2 = { "pine1", "fir0" }, snag = { "snag0" },
}
local SHADE = { rock3 = true, log0 = true, stump0 = true, rock1 = true }

local Forest = {}
Forest.__index = Forest
function Forest.new(world, q)
	local self = setmetatable({ w = world, q = q, cells = {}, live = {}, pool = {}, queue = {}, last = nil, on = false }, Forest)
	self.folder = Instance.new("Folder")
	self.folder.Name = "Forest"
	-- 땅: 세상 좌표 그대로 만든 조각이라 원점에 맞춰 놓으면 된다
	self.ground = {}
	for obj, list in A.byObj do
		if list[1].file == "ground" and string.sub(obj, 1, 4) ~= "axis" then
			local t = A.thing(obj, false)
			t:put(CFrame.identity, 1)
			t:show(self.folder)
			table.insert(self.ground, t)
		end
	end
	self.trees = {}
	for i, t in world.map.trees do
		local r = rng((i - 1) * 77 + 5)
		local v = r.pick(KINDS[t.k])
		local s = t.r / 0.3
		local tx, tz = (r.next() - 0.5) * 0.07, (r.next() - 0.5) * 0.07
		local c = 0.72 + r.next() * 0.5
		self.trees[i] = {
			x = t.x, z = t.z, r = t.r, near = v .. "_l0", far = v .. "_l1", s = Vector3.new(s, t.s, s),
			cf = Units.cf(t.x, world:ground(t.x, t.z) - 0.12, t.z) * CFrame.fromEulerAnglesYXZ(tx, t.a, tz),
			root = if t.r >= 0.24 then "root" .. (if c > 0.97 then 1 else 0) else nil, a = t.a,
		}
	end
	self.thick = {}
	for i, t in world.map.thickets do
		local r, a = rng((i - 1) * 13 + 3), {}
		for _ = 1, 4 do
			local an, d = r.next() * 6.28, r.next() * t.r * 0.6
			local obj = "sasa" .. (1 + r.int(2))
			local yaw = r.next() * 6.28
			local s = t.r * (0.75 + r.next() * 0.5)
			r.next()
			table.insert(a, { obj, t.x + cos(an) * d, t.z + sin(an) * d, yaw, s })
		end
		local obj = "sap" .. r.int(2)
		local x, z = t.x + r.range(-0.5, 0.5), t.z + r.range(-0.5, 0.5)
		table.insert(a, { obj, x, z, r.next() * 6, 1 + r.next() * 0.7 })
		self.thick[i] = { x = t.x, z = t.z, a = a }
	end
	return self
end
-- 산길 정도(0~1): 1m 간격 표를 부드럽게 읽는다
function Forest:path(x: number, z: number): number
	local m = Place.mask
	local function at(i, j)
		if i < 0 or j < 0 or i >= m.w or j >= m.h then
			return 0
		end
		local b = string.byte(m.r, j * m.w + i + 1)
		return (if b >= 97 then b - 87 else b - 48) / 15
	end
	local fx, fz = x - m.x0 - 0.5, z - m.z0 - 0.5
	local i, j = floor(fx), floor(fz)
	local u, v = fx - i, fz - j
	return M.lerp(M.lerp(at(i, j), at(i + 1, j), u), M.lerp(at(i, j + 1), at(i + 1, j + 1), u), v)
end
function Forest:cell(ci: number, cj: number)
	local k = ci * 1000 + cj
	local a = self.cells[k]
	if a then
		return a
	end
	a = {}
	self.cells[k] = a
	local w = self.w
	local r = rng(bit32.bxor((ci * 7349 + cj * 9151) % 4294967296, 0x3a7))
	local x0, z0 = ci * S, cj * S
	local dn, wet = fbm(ci * 0.17 + 40, cj * 0.17 + 9, 3), fbm(ci * 0.11 + 3, cj * 0.11 + 70, 2)
	local function put(obj, reach, s0, s1, pmax, sink, tilt, flat)
		local x, z = x0 + r.next() * S, z0 + r.next() * S
		local p, rank = self:path(x, z), r.next()
		local sc, yaw = r.range(s0, s1), r.next() * 6.283
		r.next()
		if p > (pmax or 0.22) + r.next() * 0.12 then
			return
		end
		local hit = false
		w:near(x, z, 2, function(q)
			if dist2(q.x, q.z, x, z) < q.r + 0.06 then
				hit = true
			end
		end)
		if hit then
			return
		end
		local y = w:ground(x, z)
		local ex, ez = (w:ground(x, z + 0.4) - w:ground(x, z - 0.4)) / 0.8, (w:ground(x + 0.4, z) - w:ground(x - 0.4, z)) / 0.8
		local cy, sy, n = cos(yaw), sin(yaw), if flat then 1 else 0.3
		local tx = n * atan(ex * cy + ez * sy) + (if tilt then r.range(-tilt, tilt) else 0)
		local tz = n * -atan(ez * cy - ex * sy) + (if tilt then r.range(-tilt, tilt) else 0)
		table.insert(a, {
			obj = obj, reach = reach, rank = rank, x = x, z = z, s = sc, key = k .. "_" .. #a,
			cf = Units.cf(x, y - (sink or 0) * sc, z) * CFrame.fromEulerAnglesYXZ(tx, yaw, tz),
		})
	end
	local f = if dn > 0.48 then 1.5 elseif dn > 0.4 then 0.9 else 0.4
	for _ = 1, ceil(5 * f * (1.2 - wet * 0.5) + 1) do
		put("grass" .. r.int(2), 0.62, 0.55, 1.25, 0.5)
	end
	for _ = 1, ceil(4.2 * f * (0.4 + wet)) do
		put("fern" .. r.int(3), 0.85, 0.55, 1.35, 0.3)
	end
	if dn > 0.5 and r.next() < 0.5 then
		for _ = 1, 1 + r.int(3) do
			put("sasa" .. r.int(2), 1.15, 0.7, 1.2)
		end
	end
	if r.next() < 0.16 then
		put("sap" .. r.int(2), 1.8, 0.6, 1.4)
	end
	if r.next() < 0.3 then
		put("rock" .. r.pick({ 0, 2, 4, 4 }), 1.2, 0.5, 1.3, 0.7, 0.07, 0.4)
	end
	if r.next() < 0.06 then
		put("rock1", 1.6, 0.6, 1.2, nil, 0.1, 0.3)
	end
	if r.next() < 0.014 then
		put("rock3", 2.6, 0.7, 1.2, nil, 0.15, 0.2)
	end
	if r.next() < 0.035 then
		put("log0", 1.8, 0.7, 1.25, nil, nil, nil, true)
	end
	if r.next() < 0.03 then
		put("stump0", 1.6, 0.7, 1.2, nil, nil, nil, true)
	end
	return a
end
function Forest:quality(q)
	self.q, self.last = q, nil
end
function Forest:show(on: boolean)
	if self.on ~= on then
		self.on = on
		self.folder.Parent = if on then workspace else nil
	end
end
function Forest:free(l)
	local p = self.pool[l.obj]
	if not p then
		p = {}
		self.pool[l.obj] = p
	end
	l.thing:show(nil)
	table.insert(p, l.thing)
end
-- 카메라 둘레에 있어야 할 것을 정하고, 달라진 것만 줄 세운다
function Forest:update(x: number, z: number, all: boolean?)
	if not self.last or dist2(x, z, self.last[1], self.last[2]) > 1.1 then
		self.last = { x, z }
		local q, want = self.q, {}
		for i, t in self.trees do
			local d = dist2(t.x, t.z, x, z)
			if d < q.far then
				local near = d < q.near
				want[(if near then "t" else "u") .. i] = { if near then t.near else t.far, t.cf, t.s, near, d }
				if t.root and d < q.cover * 1.3 then
					local s = t.r * 2.3
					want["r" .. i] = { t.root, Units.cf(t.x, t.cf.Y / K + 0.1, t.z, t.a * 2), Vector3.new(s, s * 0.8, s), false, d }
				end
			end
		end
		local R = q.cover
		local n, ci, cj = ceil(R * 2.6 / S), floor(x / S), floor(z / S)
		for i = -n, n do
			for j = -n, n do
				local cd = dist2((ci + i + 0.5) * S, (cj + j + 0.5) * S, x, z)
				if cd <= R * 2.7 then
					for _, a in self:cell(ci + i, cj + j) do
						local lim, d = a.reach * R, dist2(a.x, a.z, x, z)
						if d <= lim then
							local dn = q.dens * (if d < 6 then 1.15 else 1.15 - 0.55 * (d / lim))
							if a.reach >= 1 or a.rank <= dn then
								-- 끝 쪽은 작게. 크기를 너무 자주 바꾸지 않게 네 단계로 나눈다
								local f = ceil(smooth(0, 0.22, 1 - d / lim) * 4) / 4
								if f > 0 then
									want[a.key] = { a.obj, a.cf, a.s * f, SHADE[a.obj], d }
								end
							end
						end
					end
				end
			end
		end
		for i, t in self.thick do
			local d = dist2(t.x, t.z, x, z)
			if d < R * 2.6 then
				for k, a in t.a do
					want["k" .. i .. "_" .. k] = { a[1], Units.cf(a[2], self.w:ground(a[2], a[3]) - 0.05, a[3], a[4]), a[5], false, d }
				end
			end
		end
		for key, l in self.live do
			if not want[key] then
				self:free(l)
				self.live[key] = nil
			end
		end
		self.queue = {}
		for key, v in want do
			local l = self.live[key]
			if not l or l.s ~= v[3] then
				table.insert(self.queue, { key, v })
			end
		end
		table.sort(self.queue, function(a, b)
			return a[2][5] > b[2][5]
		end)
	end
	-- 한 화면에 조금씩만 놓는다(뒤에서부터 꺼내므로 가까운 것이 먼저다)
	local list = self.queue
	for _ = 1, if all then #list else math.min(#list, 90) do
		local e = table.remove(list)
		local key, v = e[1], e[2]
		local l = self.live[key]
		if not l then
			local p = self.pool[v[1]]
			local t = p and table.remove(p) or A.thing(v[1], false)
			l = { obj = v[1], thing = t }
			self.live[key] = l
		end
		l.s = v[3]
		l.thing:put(v[2], v[3])
		for _, part in l.thing.parts do
			if part.CastShadow ~= (v[4] == true) then
				part.CastShadow = v[4] == true
			end
		end
		l.thing:show(self.folder)
	end
end
return Forest
