--!nonstrict
-- 그림 없이 만드는 부드러운 불빛 번짐: 옅은 동그라미를 겹친다.
local Glow = {}
Glow.__index = Glow
function Glow.new(parent: Instance, onTop: boolean?)
	local part = Instance.new("Part")
	part.Name, part.Size, part.Transparency, part.Anchored = "Glow", Vector3.one * 0.05, 1, true
	part.CanCollide, part.CanTouch, part.CanQuery, part.CastShadow = false, false, false, false
	local g = Instance.new("BillboardGui")
	g.LightInfluence, g.AlwaysOnTop, g.Enabled, g.Adornee = 0, onTop == true, false, part
	local rings = {}
	for i = 1, 9 do
		local f = Instance.new("Frame")
		local d = 1 - (i - 1) / 9
		f.AnchorPoint, f.Position, f.Size = Vector2.one * 0.5, UDim2.fromScale(0.5, 0.5), UDim2.fromScale(d, d)
		f.BorderSizePixel, f.BackgroundTransparency = 0, 0.96
		local c = Instance.new("UICorner")
		c.CornerRadius = UDim.new(0.5, 0)
		c.Parent = f
		f.Parent = g
		rings[i] = f
	end
	g.Parent = part
	part.Parent = parent
	return setmetatable({ part = part, gui = g, rings = rings }, Glow)
end
-- pos: 스터드, size: 스터드, color, k: 세기(0~1)
function Glow:set(pos: Vector3, size: number, color: Color3, k: number)
	self.gui.Enabled = k > 0.01
	if k <= 0.01 then
		return
	end
	self.part.CFrame = CFrame.new(pos)
	self.gui.Size = UDim2.fromScale(size, size)
	for i, f in self.rings do
		f.BackgroundColor3 = color
		f.BackgroundTransparency = 1 - math.clamp(k * (0.03 + 0.022 * i), 0, 1)
	end
end
function Glow:off()
	self.gui.Enabled = false
end
return Glow
