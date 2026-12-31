--!nonstrict
-- 공통 수학. 웹판 src/core/math.js를 그대로 옮겼다. 난수까지 비트 단위로 같다.
local M = {}
local sqrt, floor, fmod, sin, cos, atan2, exp, abs = math.sqrt, math.floor, math.fmod, math.sin, math.cos, math.atan2, math.exp, math.abs
local PI, TAU, U32 = math.pi, math.pi * 2, 4294967296

function M.clamp(v: number, a: number?, b: number?): number
	local lo, hi = a or 0, b or 1
	return if v < lo then lo elseif v > hi then hi else v
end
local clamp = M.clamp
function M.lerp(a: number, b: number, t: number): number
	return a + (b - a) * t
end
local lerp = M.lerp
function M.smooth(a: number, b: number, v: number): number
	local t = clamp((v - a) / (b - a))
	return t * t * (3 - 2 * t)
end
function M.hypot(x: number, y: number): number
	return sqrt(x * x + y * y)
end
function M.dist2(ax: number, az: number, bx: number, bz: number): number
	local x, z = ax - bx, az - bz
	return sqrt(x * x + z * z)
end
function M.damp(a: number, b: number, k: number, dt: number): number
	return a + (b - a) * (1 - exp(-k * dt))
end
function M.wrapPi(a: number): number
	a = fmod(a + PI, TAU)
	if a < 0 then
		a += TAU
	end
	return a - PI
end
local wrapPi = M.wrapPi
-- 방향 약속: yaw=0이면 -z(북쪽)를 본다. 앞 = (-sin yaw, -cos yaw)
function M.fwd(yaw: number): (number, number)
	return -sin(yaw), -cos(yaw)
end
function M.yawTo(dx: number, dz: number): number
	return atan2(-dx, -dz)
end
function M.turnTo(a: number, b: number, max: number): number
	return wrapPi(a + clamp(wrapPi(b - a), -max, max))
end
function M.round2(v: number): number
	return floor(v * 100 + 0.5) / 100
end

-- 32비트 곱셈(자바스크립트의 Math.imul과 같은 아래쪽 32비트)
local function imul(a: number, b: number): number
	a %= U32
	b %= U32
	local ah, al = floor(a / 65536), a % 65536
	return (((ah * b) % 65536) * 65536 + al * b) % U32
end
M.imul = imul
local bxor, rshift, bor = bit32.bxor, bit32.rshift, bit32.bor

export type Rng = {
	next: () -> number,
	range: (number, number) -> number,
	int: (number) -> number,
	pick: ({ any }) -> any,
	shuffle: ({ any }) -> { any },
}
function M.rng(seed: number): Rng -- mulberry32
	local s = seed % U32
	local r = {} :: any
	function r.next(): number
		s = (s + 0x6d2b79f5) % U32
		local t = s
		t = imul(bxor(t, rshift(t, 15)), bor(t, 1))
		t = bxor(t, (t + imul(bxor(t, rshift(t, 7)), bor(t, 61))) % U32)
		return bxor(t, rshift(t, 14)) / U32
	end
	function r.range(a, b)
		return a + (b - a) * r.next()
	end
	function r.int(n) -- 0 이상 n 미만
		return floor(r.next() * n)
	end
	function r.pick(a)
		return a[r.int(#a) + 1]
	end
	function r.shuffle(a)
		a = table.clone(a)
		for i = #a, 2, -1 do
			local j = r.int(i) + 1
			a[i], a[j] = a[j], a[i]
		end
		return a
	end
	return r
end

local function hash(x: number, y: number): number
	local h = (imul(x, 374761393) + imul(y, 668265263)) % U32
	h = imul(bxor(h, rshift(h, 13)), 1274126177)
	return bxor(h, rshift(h, 16)) / U32
end
function M.noise2(x: number, y: number): number
	local xi, yi = floor(x), floor(y)
	local xf, yf = x - xi, y - yi
	local u, v = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf)
	return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v)
end
function M.fbm(x: number, y: number, o: number?): number
	local a, s, n = 0.5, 0, 0
	for _ = 1, o or 4 do
		s += a * M.noise2(x, y)
		n += a
		a *= 0.5
		x = x * 2.03 + 17.1
		y = y * 2.03 + 9.7
	end
	return s / n
end

-- 꺾은선에서 가장 가까운 곳. 돌려주는 값: 거리, 선을 따라 잰 길이, x, z, 전체 길이
function M.polyDist(p: { { number } }, x: number, z: number): (number, number, number, number, number)
	local best, along, bx, bz, acc = 1e9, 0, 0, 0, 0
	for i = 1, #p - 1 do
		local a, c = p[i], p[i + 1]
		local ax, az = a[1], a[2]
		local dx, dz = c[1] - ax, c[2] - az
		local L = sqrt(dx * dx + dz * dz)
		local t = clamp(((x - ax) * dx + (z - az) * dz) / (L * L))
		local px, pz = ax + dx * t, az + dz * t
		local ex, ez = x - px, z - pz
		local d = sqrt(ex * ex + ez * ez)
		if d < best then
			best, along, bx, bz = d, acc + L * t, px, pz
		end
		acc += L
	end
	return best, along, bx, bz, acc
end
-- 꺾은선을 따라 s만큼 간 자리와 그곳의 방향
function M.polyAt(p: { { number } }, s: number): (number, number, number)
	for i = 1, #p - 1 do
		local a, c = p[i], p[i + 1]
		local dx, dz = c[1] - a[1], c[2] - a[2]
		local L = sqrt(dx * dx + dz * dz)
		if s <= L or i + 1 == #p then
			local t = clamp(s / L)
			return lerp(a[1], c[1], t), lerp(a[2], c[2], t), atan2(-dx, -dz)
		end
		s -= L
	end
	return p[1][1], p[1][2], 0
end

-- 한국어 조사. "{A:이/가}" 형태를 이름 받침에 맞춘다.
function M.josa(name: string, pair: string): string
	local cut = string.find(pair, "/", 1, true) or #pair + 1
	local a, b = string.sub(pair, 1, cut - 1), string.sub(pair, cut + 1)
	local at = utf8.offset(name, -1)
	if not at or name == "" then
		return b
	end
	local c = utf8.codepoint(name, at)
	if c < 0xac00 or c > 0xd7a3 then
		return if string.find(name, "[136780lmnrLMNR]$") then a else b
	end
	local f = (c - 0xac00) % 28
	if a == "으로" then
		return if f ~= 0 and f ~= 8 then a else b
	end
	return if f ~= 0 then a else b
end
function M.fillText(s: string, names: { [string]: any }): string
	return (string.gsub(s, "{(%w+):?([^}]*)}", function(k, j)
		local n = names[k]
		if n == nil then
			n = if j ~= "" then "{" .. k .. ":" .. j .. "}" else "{" .. k .. "}"
		end
		n = tostring(n)
		return if j ~= "" then n .. M.josa(n, j) else n
	end))
end
return M
