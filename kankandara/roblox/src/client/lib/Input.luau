--!nonstrict
-- 조작(웹판 src/client/input.js): 터치는 왼쪽으로 걷고 오른쪽으로 둘러본다. 키보드·마우스와 게임패드도 된다.
local UIS = game:GetService("UserInputService")
local Input = {}
Input.__index = Input
local KC = Enum.KeyCode
function Input.new(set)
	local self = setmetatable({ S = set, on = false, free = false, keys = {}, h = {}, dx = 0, dy = 0, touch = UIS.TouchEnabled and not UIS.MouseEnabled, stick = { on = false, x = 0, y = 0, ox = 0, oy = 0 }, pad = Vector2.zero, padL = Vector2.zero, holds = {} }, Input)
	UIS.InputBegan:Connect(function(i, done)
		if not self.on then
			return
		end
		if i.UserInputType == Enum.UserInputType.Touch then
			self.touch = true
			if done then
				return
			end
			local cam = workspace.CurrentCamera
			local x, y = i.Position.X, i.Position.Y
			if x < cam.ViewportSize.X * 0.42 and not self.mv then
				self.mv = i
				local s = self.stick
				s.on, s.ox, s.oy, s.x, s.y = true, x, y, 0, 0
			elseif not self.lk then
				self.lk, self.lkx, self.lky = i, x, y
			end
			return
		end
		if done or UIS:GetFocusedTextBox() then
			return
		end
		if i.UserInputType == Enum.UserInputType.MouseButton1 then
			self.touch = false
			self:fire("Mouse", true)
		elseif i.UserInputType == Enum.UserInputType.Keyboard then
			self.touch = false
			self.keys[i.KeyCode] = true
			self:fire(i.KeyCode.Name, true)
		elseif i.UserInputType == Enum.UserInputType.Gamepad1 then
			self.touch = false
			self:fire(i.KeyCode.Name, true)
			self.keys[i.KeyCode] = true
		end
	end)
	UIS.InputChanged:Connect(function(i)
		if not self.on then
			return
		end
		if i.UserInputType == Enum.UserInputType.Touch then
			if i == self.mv then
				local s = self.stick
				local x, y = (i.Position.X - s.ox) / 58, (i.Position.Y - s.oy) / 58
				local l = math.sqrt(x * x + y * y)
				if l > 1.35 then
					s.ox += (x - x / l * 1.35) * 58
					s.oy += (y - y / l * 1.35) * 58
					x, y = x / l * 1.35, y / l * 1.35
				end
				s.x, s.y = x, y
			elseif i == self.lk then
				local k = 0.0050 * self.S.sens
				self.dx += (i.Position.X - self.lkx) * k
				self.dy += (i.Position.Y - self.lky) * k
				self.lkx, self.lky = i.Position.X, i.Position.Y
			end
		elseif i.UserInputType == Enum.UserInputType.Gamepad1 then
			if i.KeyCode == KC.Thumbstick1 then
				self.padL = Vector2.new(i.Position.X, i.Position.Y)
			elseif i.KeyCode == KC.Thumbstick2 then
				self.pad = Vector2.new(i.Position.X, i.Position.Y)
			end
		end
	end)
	UIS.InputEnded:Connect(function(i)
		if i == self.mv then
			self.mv = nil
			self.stick.on, self.stick.x, self.stick.y = false, 0, 0
		elseif i == self.lk then
			self.lk = nil
		elseif i.UserInputType == Enum.UserInputType.MouseButton1 then
			self:fire("Mouse", false)
		elseif self.keys[i.KeyCode] then
			self.keys[i.KeyCode] = nil
			self:fire(i.KeyCode.Name, false)
		end
	end)
	UIS.WindowFocusReleased:Connect(function()
		table.clear(self.keys)
	end)
	return self
end
function Input:fire(name: string, down: boolean)
	if self.on or not down then
		local f = self.h[name]
		if f then
			f(down)
		end
	end
end
-- 1인칭 동안 마우스를 가운데에 묶는다. 창을 띄우면(free) 푼다
function Input:step(dt: number)
	if not self.on then
		return
	end
	local lock = not self.free and not self.touch
	UIS.MouseBehavior = if lock then Enum.MouseBehavior.LockCenter else Enum.MouseBehavior.Default
	UIS.MouseIconEnabled = not lock
	if lock then
		local d = UIS:GetMouseDelta()
		self.dx += math.clamp(d.X, -160, 160) * 0.0021 * self.S.sens
		self.dy += math.clamp(d.Y, -160, 160) * 0.0021 * self.S.sens
	end
	if self.pad.Magnitude > 0.15 then
		self.dx += self.pad.X * dt * 2.4 * self.S.sens
		self.dy -= self.pad.Y * dt * 1.8 * self.S.sens
	end
end
function Input:read()
	local k = self.keys
	local x = (if k[KC.D] or k[KC.Right] then 1 else 0) - (if k[KC.A] or k[KC.Left] then 1 else 0)
	local z = (if k[KC.W] or k[KC.Up] then 1 else 0) - (if k[KC.S] or k[KC.Down] then 1 else 0)
	local run = k[KC.LeftShift] or k[KC.RightShift] or k[KC.ButtonL3] or false
	local slow = k[KC.LeftControl] or k[KC.C] or false
	local l = math.sqrt(x * x + z * z)
	if l > 1 then
		x /= l
		z /= l
	end
	if self.padL.Magnitude > 0.18 then
		x, z = self.padL.X, self.padL.Y
		slow = slow or self.padL.Magnitude < 0.5
	end
	if self.stick.on then
		local s = self.stick
		local d = math.sqrt(s.x * s.x + s.y * s.y)
		if d > 0.12 then
			local m = math.min(1, d)
			x, z = s.x / d * m, -s.y / d * m
			run = d > 1.12 and -s.y / d > 0.3
			slow = d < 0.52
		end
	end
	local o = { x = x, z = z, run = run, slow = slow, dx = self.dx, dy = self.dy }
	self.dx, self.dy = 0, 0
	return o
end
function Input:start()
	self.on, self.free = true, false
	self:reset()
end
function Input:stop()
	self.on = false
	self:reset()
	UIS.MouseBehavior, UIS.MouseIconEnabled = Enum.MouseBehavior.Default, true
end
function Input:reset()
	self.dx, self.dy, self.mv, self.lk = 0, 0, nil, nil
	self.stick.on, self.stick.x, self.stick.y = false, 0, 0
	table.clear(self.keys)
	self.pad, self.padL = Vector2.zero, Vector2.zero
end
return Input
