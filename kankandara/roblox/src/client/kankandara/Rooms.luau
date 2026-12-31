--!nonstrict
-- 할머니 집과 교실. 재질마다 메시 하나로 묶여 있어 원점에 놓기만 하면 된다.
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
	if self.file == "class" then -- 창밖의 아침 하늘과 먼 산
		local p = Instance.new("Part")
		p.Name, p.Size, p.Color, p.Material = "sky", Vector3.new(26, 12, 0.05) * 3.57, Color3.new(), Enum.Material.SmoothPlastic
		p.Anchored, p.CanCollide, p.CanQuery, p.CanTouch, p.CastShadow = true, false, false, false, false
		p.CFrame = CFrame.lookAlong(Vector3.new(12, 2.2, 0) * 3.57, -Vector3.xAxis)
		local g, f, c = Instance.new("SurfaceGui"), Instance.new("Frame"), Instance.new("UIGradient")
		g.Face, g.LightInfluence, g.Brightness, g.CanvasSize = Enum.NormalId.Front, 0, 2.2, Vector2.new(64, 256)
		f.Size, f.BackgroundColor3, f.BorderSizePixel = UDim2.fromScale(1, 1), Color3.new(1, 1, 1), 0
		c.Rotation = 90
		c.Color = ColorSequence.new({
			ColorSequenceKeypoint.new(0, Color3.fromRGB(196, 222, 248)),
			ColorSequenceKeypoint.new(0.55, Color3.fromRGB(246, 247, 242)),
			ColorSequenceKeypoint.new(0.57, Color3.fromRGB(168, 184, 178)),
			ColorSequenceKeypoint.new(1, Color3.fromRGB(150, 168, 160)),
		})
		c.Parent, f.Parent, g.Parent, p.Parent = f, g, p, self.folder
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
-- 창호지와 유리는 스스로 빛난다
function Rooms:glow(c)
	for _, p in self.folder:GetDescendants() do
		if p:IsA("BasePart") and (string.find(p.Name, "__shoji", 1, true) or string.find(p.Name, "__glassd", 1, true)) then
			p.Material, p.Color = Enum.Material.Neon, Color3.fromRGB(table.unpack(c))
		end
	end
end
function Rooms:shoes(on: boolean)
	if self.geta then
		self.geta.visible = on
		self.geta:sync(self.folder)
	end
end
return Rooms
