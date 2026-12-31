--!nonstrict
-- 표를 작은 buffer로 묶고 푼다. UnreliableRemoteEvent는 1,000바이트를 넘으면 버려지기 때문이다.
-- 표는 배열이거나 글자 키만 쓴다. 숫자는 정수면 1~2바이트, 아니면 f32로 적는다.
local Pack = {}
local buf = buffer.create(8192)
local at = 0
local floor = math.floor
local function u8(v)
	buffer.writeu8(buf, at, v)
	at += 1
end
local function str(s: string)
	assert(#s < 256, "Pack: 글이 너무 길다")
	u8(#s)
	buffer.writestring(buf, at, s)
	at += #s
end
local put
function put(v)
	local t = type(v)
	if v == nil then
		u8(0)
	elseif t == "boolean" then
		u8(if v then 1 else 2)
	elseif t == "number" then
		if v == floor(v) and v >= -32768 and v < 32768 then
			if v >= 0 and v < 100 then
				u8(100 + v)
			elseif v >= -128 and v < 128 then
				u8(3)
				buffer.writei8(buf, at, v)
				at += 1
			else
				u8(4)
				buffer.writei16(buf, at, v)
				at += 2
			end
		else
			u8(5)
			buffer.writef32(buf, at, v)
			at += 4
		end
	elseif t == "string" then
		u8(6)
		str(v)
	elseif t == "table" then
		local n = #v
		if n > 0 or next(v) == nil then
			assert(n < 256, "Pack: 배열이 너무 길다")
			u8(7)
			u8(n)
			for i = 1, n do
				put(v[i])
			end
		else
			u8(8)
			local p, c = at, 0
			at += 1
			for k, x in v do
				str(k)
				put(x)
				c += 1
			end
			buffer.writeu8(buf, p, c)
		end
	else
		error("Pack: 묶을 수 없는 값 " .. t)
	end
end
function Pack.encode(v): buffer
	at = 0
	put(v)
	local out = buffer.create(at)
	buffer.copy(out, 0, buf, 0, at)
	return out
end
local function get(b: buffer, p: number): (any, number)
	local k = buffer.readu8(b, p)
	p += 1
	if k >= 100 then
		return k - 100, p
	elseif k == 0 then
		return nil, p
	elseif k <= 2 then
		return k == 1, p
	elseif k == 3 then
		return buffer.readi8(b, p), p + 1
	elseif k == 4 then
		return buffer.readi16(b, p), p + 2
	elseif k == 5 then
		return buffer.readf32(b, p), p + 4
	elseif k == 6 then
		local n = buffer.readu8(b, p)
		return buffer.readstring(b, p + 1, n), p + 1 + n
	elseif k == 7 then
		local n, o = buffer.readu8(b, p), {}
		p += 1
		for i = 1, n do
			o[i], p = get(b, p)
		end
		return o, p
	end
	local n, o = buffer.readu8(b, p), {}
	p += 1
	for _ = 1, n do
		local l = buffer.readu8(b, p)
		local key = buffer.readstring(b, p + 1, l)
		o[key], p = get(b, p + 1 + l)
	end
	return o, p
end
function Pack.decode(b: buffer): any
	return (get(b, 0))
end
return Pack
