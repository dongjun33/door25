-- det.mjs와 한 줄씩 같은 계산. 비교 시험에서만 math 대신 쓴다.
local sqrt, floor, PI = math.sqrt, math.floor, math.pi
local T = PI * 2
local D = table.clone(math) :: any
function D.sin(x)
	x = x - T * floor(x / T + 0.5)
	local y, s = x * x, 0
	for k = 27, 3, -2 do
		s = -(1 + s) * y / (k * (k - 1))
	end
	return x * (1 + s)
end
function D.cos(x)
	x = x - T * floor(x / T + 0.5)
	local y, s = x * x, 0
	for k = 28, 2, -2 do
		s = -(1 + s) * y / (k * (k - 1))
	end
	return 1 + s
end
local function at(x)
	x = x / (1 + sqrt(1 + x * x))
	x = x / (1 + sqrt(1 + x * x))
	local y, s = x * x, 0
	for k = 41, 1, -2 do
		s = 1 / k - y * s
	end
	return 4 * x * s
end
function D.atan2(y, x)
	if x == 0 and y == 0 then
		return 0
	end
	local a, b = math.abs(x), math.abs(y)
	local r = if a >= b then at(b / a) else PI / 2 - at(a / b)
	if x < 0 then
		r = PI - r
	end
	return if y < 0 then -r else r
end
return D
