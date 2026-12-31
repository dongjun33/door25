--!nonstrict
-- 맵 규칙: 땅 높이, 충돌, 길찾기, 가림. 서버(규칙)와 클라이언트(화면)가 같은 것을 쓴다.
-- 웹판 src/core/world.js를 옮겼다. 단위는 m이다. 격자 번호는 웹판처럼 0부터 세고 buffer에 담는다.
local M = require("../lib/Math")
local clamp, lerp, polyDist, polyAt, dist2, hypot = M.clamp, M.lerp, M.polyDist, M.polyAt, M.dist2, M.hypot
local floor, ceil, abs, sqrt, max, min = math.floor, math.ceil, math.abs, math.sqrt, math.max, math.min
local readu8, writeu8 = buffer.readu8, buffer.writeu8

local World = {}
World.__index = World

local function unbase64(s: string): buffer
	local map = {}
	local abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
	for i = 1, 64 do
		map[string.byte(abc, i)] = i - 1
	end
	local n = #s
	while n > 0 and string.byte(s, n) == 61 do
		n -= 1
	end
	local out = buffer.create(floor(n * 3 / 4))
	local size, acc, bits, at = buffer.len(out), 0, 0, 0
	for i = 1, n do
		acc = acc * 64 + map[string.byte(s, i)]
		bits += 6
		if bits >= 8 then
			bits -= 8
			local p = 2 ^ bits
			if at < size then
				writeu8(out, at, floor(acc / p))
			end
			acc %= p
			at += 1
		end
	end
	return out
end
World.unbase64 = unbase64

-- opt.nav가 거짓이면 길찾기 격자를 만들지 않는다(클라이언트는 필요 없다)
function World.new(map, house, rules, opt)
	local self = setmetatable({}, World)
	self.map, self.house, self.rules = map, house, rules
	self.g = map.ground
	self.hs = unbase64(map.ground.heights)
	self.fenceLoop = table.clone(map.fence)
	table.insert(self.fenceLoop, map.fence[1])
	local _, _, _, _, len = polyDist(map.trail, 0, 0)
	self.trailLen = len
	-- 충돌 원: 나무, 덤불, 표식
	self.solid = {}
	for _, t in map.trees do
		table.insert(self.solid, { x = t.x, z = t.z, r = t.r, tree = true })
	end
	for _, t in map.thickets do
		table.insert(self.solid, { x = t.x, z = t.z, r = t.r * 0.92 })
	end
	for _, l in map.landmarks do
		table.insert(self.solid, { x = l.x, z = l.z, r = if l.id == "gate" then 0.01 else l.r })
	end
	self.cell = 6
	self.hash = {}
	for _, s in self.solid do
		local k = floor(s.x / 6) * 4096 + floor(s.z / 6)
		local a = self.hash[k]
		if not a then
			a = {}
			self.hash[k] = a
		end
		table.insert(a, s)
	end
	if not opt or opt.nav ~= false then
		self:buildNav()
	end
	return self
end

function World:near(x, z, rad, f)
	local c = self.cell
	local n, cx, cz = ceil(rad / c), floor(x / c), floor(z / c)
	for i = -n, n do
		for j = -n, n do
			local a = self.hash[(cx + i) * 4096 + cz + j]
			if a then
				for _, s in a do
					f(s)
				end
			end
		end
	end
end

function World:ground(x: number, z: number): number
	local g, h = self.g, self.hs
	local n = g.nx
	local fx, fz = clamp((x - g.x0) / g.step, 0, n - 1.001), clamp((z - g.z0) / g.step, 0, g.nz - 1.001)
	local i, j = floor(fx), floor(fz)
	local u, v, o = fx - i, fz - j, (j * n + i) * 2
	local a = lerp(buffer.readu16(h, o), buffer.readu16(h, o + 2), u)
	local b = lerp(buffer.readu16(h, o + n * 2), buffer.readu16(h, o + n * 2 + 2), u)
	return g.min + lerp(a, b, v) / 65535 * (g.max - g.min)
end

function World:inside(x, z): boolean
	local p, c = self.map.fence, false
	local j = #p
	for i = 1, #p do
		local xi, zi, xj, zj = p[i][1], p[i][2], p[j][1], p[j][2]
		if (zi > z) ~= (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi then
			c = not c
		end
		j = i
	end
	return c
end
function World:fenceDist(x, z)
	return polyDist(self.fenceLoop, x, z)
end

-- 상자(q0..q3) 밖으로 가장 가까운 쪽으로 민다
local function pushOut(nx, nz, x0, z0, x1, z1)
	local a, b, c, d = nx - x0, x1 - nx, nz - z0, z1 - nz
	local m = min(a, b, c, d)
	if m == a then
		return x0, nz
	elseif m == b then
		return x1, nz
	elseif m == c then
		return nx, z0
	end
	return nx, z1
end

-- 몸을 옮긴다. side: 'out' 산길, 'in' 울타리 안, 'house' 집
function World:move(side, x, z, dx, dz, r)
	r = r or 0.32
	local nx, nz = x + dx, z + dz
	if side == "house" then
		return self:houseMove(x, z, nx, nz, r)
	end
	local cs, hash, map = self.cell, self.hash, self.map
	local q = map.shrineRect
	for _ = 1, 3 do
		local n, cx, cz = ceil(3 / cs), floor(nx / cs), floor(nz / cs)
		for i = -n, n do
			for j = -n, n do
				local a = hash[(cx + i) * 4096 + cz + j]
				if a then
					for _, s in a do
						local ex, ez = nx - s.x, nz - s.z
						local d, m = sqrt(ex * ex + ez * ez), s.r + r
						if d < m then
							if d < 1e-4 then
								nx += m
							else
								nx, nz = s.x + ex / d * m, s.z + ez / d * m
							end
						end
					end
				end
			end
		end
		if nx > q[1] - r and nx < q[3] + r and nz > q[2] - r and nz < q[4] + r then
			nx, nz = pushOut(nx, nz, q[1] - r, q[2] - r, q[3] + r, q[4] + r)
		end
		if side == "out" then
			local d, _, tx, tz = polyDist(map.trail, nx, nz)
			local half = if nz < 30 then lerp(5.4, 4.4, clamp((nz - 22) / 8)) else 4.4
			if d > half then
				nx, nz = tx + (nx - tx) / d * half, tz + (nz - tz) / d * half
			end
			nz = clamp(nz, 22.75, 157)
		else
			local fd, _, fx, fz = self:fenceDist(nx, nz)
			local inn = self:inside(nx, nz)
			if not inn or fd < 0.75 then
				local ux, uz = nx - fx, nz - fz
				local d = hypot(ux, uz)
				if d == 0 then
					d = 1
				end
				if not inn then
					ux, uz = -ux, -uz
				end
				if d < 0.02 then
					ux, uz = map.center[1] - fx, map.center[2] - fz
					d = hypot(ux, uz)
				end
				nx, nz = fx + ux / d * 0.76, fz + uz / d * 0.76
			end
		end
	end
	return nx, nz
end

function World:houseMove(x, z, nx, nz, r)
	local H = self.house
	if not H then
		return nx, nz
	end
	local n = max(1, ceil(hypot(nx - x, nz - z) / 0.15))
	local cx, cz, sx, sz = x, z, (nx - x) / n, (nz - z) / n
	for _ = 1, n do
		cx += sx
		cz += sz
		for _ = 1, 2 do
			for _, b in H.solid do
				local px, pz = clamp(cx, b[1], b[3]), clamp(cz, b[2], b[4])
				local ex, ez = cx - px, cz - pz
				local d = hypot(ex, ez)
				if d < r then
					if d > 1e-5 then
						cx, cz = px + ex / d * r, pz + ez / d * r
					else
						local a, bb, c, dd = cx - b[1], b[3] - cx, cz - b[2], b[4] - cz
						local m = min(a, bb, c, dd)
						if m == a then
							cx = b[1] - r
						elseif m == bb then
							cx = b[3] + r
						elseif m == c then
							cz = b[2] - r
						else
							cz = b[4] + r
						end
					end
				end
			end
		end
	end
	return cx, cz
end

-- 집 안 길찾기(20cm 격자, 너비 우선)
function World:housePath(ax, az, bx, bz)
	local x0, z0, st, nx, nz = -6.6, -6.6, 0.2, 55, 62
	local N = nx * nz
	if not self.hn then
		local hn = buffer.create(N)
		for j = 0, nz - 1 do
			for i = 0, nx - 1 do
				local x, z = x0 + (i + 0.5) * st, z0 + (j + 0.5) * st
				for _, b in self.house.solid do
					local ex, ez = x - clamp(x, b[1], b[3]), z - clamp(z, b[2], b[4])
					if ex * ex + ez * ez < 0.3 * 0.3 then
						writeu8(hn, j * nx + i, 1)
						break
					end
				end
			end
		end
		self.hn = hn
	end
	local hn = self.hn
	local function cl(x, z)
		return clamp(floor((z - z0) / st), 0, nz - 1) * nx + clamp(floor((x - x0) / st), 0, nx - 1)
	end
	local function ps(c)
		return { x0 + (c % nx + 0.5) * st, z0 + (c // nx + 0.5) * st }
	end
	local function free(x, z)
		local c = cl(x, z)
		if readu8(hn, c) == 0 then
			return c
		end
		local b, d = c, 1e9
		for i = 0, N - 1 do
			if readu8(hn, i) == 0 then
				local q = ps(i)
				local e = dist2(q[1], q[2], x, z)
				if e < d then
					d, b = e, i
				end
			end
		end
		return b
	end
	local s, e = free(ax, az), free(bx, bz)
	local from, q, h = { [s] = -1 }, { s }, 1
	local dirs = { 1, -1, nx, -nx, nx + 1, nx - 1, -nx + 1, -nx - 1 }
	while h <= #q do
		local c = q[h]
		if c == e then
			break
		end
		for _, d in dirs do
			local n = c + d
			if n < 0 or n >= N or from[n] or readu8(hn, n) == 1 then
				continue
			end
			if abs(d) ~= 1 and abs(d) ~= nx then
				local v = math.sign(d) * nx
				if readu8(hn, c + v) == 1 or readu8(hn, n - v) == 1 then
					continue
				end
			end
			from[n] = c
			table.insert(q, n)
		end
		h += 1
	end
	if not from[e] then
		return { { bx, bz } }
	end
	local back, c = {}, e
	while c >= 0 do
		table.insert(back, ps(c))
		c = from[c]
	end
	local out, n = {}, #back
	for i = 1, n - 1 do -- 출발점(0번)은 뺀다
		if i % 3 == 0 or i == n - 1 then
			table.insert(out, back[n - i])
		end
	end
	return out
end

-- 시야가 나무에 얼마나 가리는지 (0 트임 ~ 1 막힘)
function World:block(ax, az, bx, bz): number
	local dx, dz = bx - ax, bz - az
	local L = hypot(dx, dz)
	if L < 0.5 then
		return 0
	end
	local ux, uz, o = dx / L, dz / L, 0
	local steps, seen = ceil(L / self.cell), {}
	for i = 0, steps do
		local t = i / steps * L
		self:near(ax + ux * t, az + uz * t, 1, function(s)
			if seen[s] then
				return
			end
			seen[s] = true
			local px, pz = s.x - ax, s.z - az
			local a = px * ux + pz * uz
			if a < 0.6 or a > L - 0.4 then
				return
			end
			if abs(px * uz - pz * ux) < s.r * 0.8 then
				o += if s.tree then 0.7 else 1
			end
		end)
	end
	return min(1, o)
end

-- 울타리 안 길찾기 격자. m은 괴물(여유 .95m), p는 사람(여유 .42m)
local X0, Z0, N = -66, -102, 132
function World:buildNav()
	self.navs = {}
	local q = self.map.shrineRect
	local kinds = { { "m", 0.95, 1.5 }, { "p", 0.42, 0.9 } }
	for _, k in kinds do
		self.navs[k[1]] = buffer.create(N * N)
	end
	for j = 0, N - 1 do
		for i = 0, N - 1 do
			local x, z = X0 + i + 0.5, Z0 + j + 0.5
			local inn = self:inside(x, z)
			local fd = if inn then self:fenceDist(x, z) else 0
			for _, k in kinds do
				local c = k[2]
				local b = not inn or fd < k[3]
				if not b then
					self:near(x, z, 3, function(s)
						if dist2(s.x, s.z, x, z) < s.r + c then
							b = true
						end
					end)
				end
				if x > q[1] - c and x < q[3] + c and z > q[2] - c and z < q[4] + c then
					b = true
				end
				writeu8(self.navs[k[1]], j * N + i, if b then 1 else 0)
			end
		end
	end
	-- 이어져 있는 칸만 남긴다(고립된 칸으로 들어가 끼는 일을 막는다)
	for _, k in kinds do
		local a, s = self.navs[k[1]], self:cellOf(0, -20)
		local seen, stack = { [s] = true }, { s }
		while #stack > 0 do
			local c = table.remove(stack) :: number
			for _, d in { 1, -1, N, -N } do
				local e = c + d
				if e >= 0 and e < N * N and readu8(a, e) == 0 and not seen[e] then
					seen[e] = true
					table.insert(stack, e)
				end
			end
		end
		for i = 0, N * N - 1 do
			if not seen[i] then
				writeu8(a, i, 1)
			end
		end
	end
end
function World:cellOf(x, z): number
	return clamp(floor(z - Z0), 0, N - 1) * N + clamp(floor(x - X0), 0, N - 1)
end
function World:cellPos(c)
	return { X0 + (c % N) + 0.5, Z0 + (c // N) + 0.5 }
end
function World:blocked(k, x, z): boolean
	return readu8(self.navs[k], self:cellOf(x, z)) == 1
end
function World:freeCell(k, x, z, maxR)
	local a, c = self.navs[k], self:cellOf(x, z)
	if readu8(a, c) == 0 then
		return c
	end
	local ci, cj, best, bd = c % N, c // N, -1, 1e9
	for r = 1, maxR or 14 do
		if best >= 0 then
			break
		end
		for i = -r, r do
			for j = -r, r do
				if max(abs(i), abs(j)) ~= r then
					continue
				end
				local x2, z2 = ci + i, cj + j
				if x2 < 0 or z2 < 0 or x2 >= N or z2 >= N then
					continue
				end
				local e = z2 * N + x2
				if readu8(a, e) == 0 then
					local p = self:cellPos(e)
					local d = dist2(p[1], p[2], x, z)
					if d < bd then
						bd, best = d, e
					end
				end
			end
		end
	end
	return if best < 0 then self:cellOf(0, -20) else best
end

-- A* 길찾기
function World:path(k, ax, az, bx, bz, raw)
	local a = self.navs[k]
	local s, e = self:freeCell(k, ax, az), self:freeCell(k, bx, bz)
	if not self.gs then
		self.gs, self.from, self.mark, self.stamp = buffer.create(N * N * 4), buffer.create(N * N * 4), buffer.create(N * N * 4), 0
	end
	self.stamp += 1
	local g, from, mark, st = self.gs, self.from, self.mark, self.stamp
	local rf, wf, ri, wi, ru, wu = buffer.readf32, buffer.writef32, buffer.readi32, buffer.writei32, buffer.readu32, buffer.writeu32
	local ex, ez = e % N, e // N
	local hp, hf, hn = {}, {}, 0 -- 0부터 세는 이진 힙
	local function push(c, f)
		local i = hn
		hn += 1
		while i > 0 do
			local p = (i - 1) // 2
			if hf[p] <= f then
				break
			end
			hp[i], hf[i] = hp[p], hf[p]
			i = p
		end
		hp[i], hf[i] = c, f
	end
	local function pop()
		local r = hp[0]
		hn -= 1
		local c, f = hp[hn], hf[hn]
		if hn > 0 then
			local i = 0
			while true do
				local q = 2 * i + 1
				if q >= hn then
					break
				end
				if q + 1 < hn and hf[q + 1] < hf[q] then
					q += 1
				end
				if hf[q] >= f then
					break
				end
				hp[i], hf[i] = hp[q], hf[q]
				i = q
			end
			hp[i], hf[i] = c, f
		end
		return r
	end
	local function H(c)
		local dx, dz = abs(c % N - ex), abs(c // N - ez)
		return max(dx, dz) + 0.414 * min(dx, dz)
	end
	wf(g, s * 4, 0)
	wu(mark, s * 4, st)
	wi(from, s * 4, -1)
	push(s, H(s))
	local ok = false
	while hn > 0 do
		local c = pop()
		if c == e then
			ok = true
			break
		end
		local ci, cj = c % N, c // N
		local gc = rf(g, c * 4)
		for i = -1, 1 do
			for j = -1, 1 do
				if i == 0 and j == 0 then
					continue
				end
				local x, z = ci + i, cj + j
				if x < 0 or z < 0 or x >= N or z >= N then
					continue
				end
				local d = z * N + x
				if readu8(a, d) == 1 then
					continue
				end
				local diag = i ~= 0 and j ~= 0
				if diag and (readu8(a, cj * N + x) == 1 or readu8(a, z * N + ci) == 1) then
					continue
				end
				local w = gc + (if diag then 1.414 else 1)
				if ru(mark, d * 4) ~= st or w < rf(g, d * 4) - 1e-4 then
					wu(mark, d * 4, st)
					wf(g, d * 4, w)
					wi(from, d * 4, c)
					push(d, w + H(d))
				end
			end
		end
	end
	if not ok then
		return { self:cellPos(s) }
	end
	local back, c = {}, e
	while c ~= -1 do
		table.insert(back, c)
		c = ri(from, c * 4)
	end
	local pts, n = {}, #back
	for i = n, 1, -1 do
		table.insert(pts, self:cellPos(back[i]))
	end
	if raw then
		return pts
	end
	-- 줄 당기기: 곧게 갈 수 있으면 중간 점을 버린다
	local out, i = { pts[1] }, 1
	while i < n do
		local j = min(n, i + 14)
		while j > i + 1 and not self:clearLine(k, pts[i], pts[j]) do
			j -= 1
		end
		table.insert(out, pts[j])
		i = j
	end
	return out
end
function World:clearLine(k, p, q): boolean
	local n = ceil(dist2(p[1], p[2], q[1], q[2]) / 0.35)
	for i = 0, n do
		if self:blocked(k, lerp(p[1], q[1], i / n), lerp(p[2], q[2], i / n)) then
			return false
		end
	end
	return true
end
-- 산길: 거리, 길을 따라 잰 길이, x, z
function World:onTrail(x, z)
	return polyDist(self.map.trail, x, z)
end
function World:trailS(x, z): number
	local _, s = polyDist(self.map.trail, x, z)
	return s
end
function World:trailAt(s)
	return polyAt(self.map.trail, s)
end
function World:landmarkNear(x, z)
	local b, d = nil, 1e9
	for _, l in self.map.landmarks do
		local e = dist2(l.x, l.z, x, z)
		if e < d then
			d, b = e, l
		end
	end
	return b
end
return World
