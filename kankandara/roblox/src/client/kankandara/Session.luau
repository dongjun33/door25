--!nonstrict
-- 서버가 보낸 모습을 풀어서 시각 순서대로 쌓아 두고, 내가 하는 일을 서버로 보낸다.
local Net = require("@game/ReplicatedStorage/Shared/Net")
local Pack = require("@game/ReplicatedStorage/Shared/lib/Pack")
local Snap = require("@game/ReplicatedStorage/Shared/kankandara/Snap")
local Session = {}
Session.__index = Session
local function read(b: buffer)
	local s = Pack.decode(b)
	local P = {}
	for i, row in s.p do
		P[i] = Snap.row(row)
	end
	s.P = P
	return s
end
function Session.new(me: number, first: buffer)
	local s = read(first)
	return setmetatable({ me = me, last = s, buf = { s }, at = os.clock(), delay = 0.11, open = true }, Session)
end
function Session:snap(b: buffer)
	local ok, s = pcall(read, b)
	if not ok or not self.open or s.T <= self.last.T then
		return -- 순서가 뒤바뀌어 늦게 온 것은 버린다
	end
	self.last, self.at = s, os.clock()
	table.insert(self.buf, s)
	while #self.buf > 12 do
		table.remove(self.buf, 1)
	end
end
function Session:input(x, z, w, pitch, v, light: boolean, tele)
	if self.open then
		Net.Input:FireServer(x, z, w, pitch, v, light, tele)
	end
end
function Session:act(a)
	if self.open then
		Net.Act:FireServer(a)
	end
end
function Session:close()
	self.open = false
end
return Session
