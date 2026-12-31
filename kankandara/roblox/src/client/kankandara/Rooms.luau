--!nonstrict
-- 할머니 집과 교실. 재질마다 메시 하나로 묶여 있어 원점에 놓기만 하면 된다. 나중 이야기에 쓴다.
local A = require("../lib/Assets")
local Rooms = {}
Rooms.__index = Rooms
function Rooms.new(file: string)
	return setmetatable({ file = file, on = false }, Rooms)
end
function Rooms:build()
	self.folder = Instance.new("Folder")
	self.folder.Name = self.file
	for obj, list in A.byObj do
		if list[1].file == self.file and string.sub(obj, 1, 4) ~= "axis" then
			local t = A.thing(obj, list[1].mat ~= "shoji" and list[1].mat ~= "glassd")
			-- 문간의 천은 눈높이를 가리지 않게 문틀 위로 올려 건다
			t:put(CFrame.new(0, if obj == "noren" then 0.2 * 3.57 else 0, 0), 1)
			t:show(self.folder)
		end
	end
	if self.file == "house" then
		self.geta = A.item(nil, "geta", CFrame.new(0.02, -0.12, 2.72) * CFrame.Angles(0, math.pi + 0.06, 0))
		self.geta.visible = false
	end
end
function Rooms:show(on: boolean)
	if self.on == on then
		return
	end
	self.on = on
	if on and not self.folder then
		self:build()
	end
	self.folder.Parent = if on then workspace else nil
end
function Rooms:shoes(on: boolean)
	if self.geta then
		self.geta.visible = on
		self.geta:sync(self.folder)
	end
end
return Rooms
