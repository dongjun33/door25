--!nonstrict
-- 화면 글자와 단추를 만드는 작은 도구. 색과 글꼴은 여기 한곳에 둔다.
local Config = require("@game/ReplicatedStorage/Shared/Config")
local U = {}
U.bone, U.dim, U.ink, U.red = Color3.fromRGB(230, 223, 207), Color3.fromRGB(160, 154, 142), Color3.fromRGB(6, 8, 11), Color3.fromRGB(194, 65, 43)
U.name, U.far = Color3.fromRGB(210, 169, 140), Color3.fromRGB(185, 198, 204)
local function font(kind: string, weight: Enum.FontWeight?): Font
	local ok, f = pcall(Font.new, Config.fonts[kind], weight or Enum.FontWeight.Regular)
	return if ok then f else Font.fromEnum(Enum.Font.SourceSans)
end
U.body, U.bold, U.title = font("body"), font("body", Enum.FontWeight.Bold), font("title")
function U.new(class: string, props: { [string]: any }, kids: { Instance }?): any
	local o = (Instance.new :: any)(class) :: Instance
	if o:IsA("GuiObject") then
		o.BorderSizePixel = 0
		o.BackgroundTransparency = 1
		o.BackgroundColor3 = U.ink
	end
	if class == "TextLabel" or class == "TextButton" or class == "TextBox" then
		local t = o :: any
		t.FontFace, t.TextColor3, t.TextSize, t.Text, t.TextWrapped = U.body, U.bone, 18, "", true
	end
	if class == "TextButton" or class == "ImageButton" then
		(o :: any).AutoButtonColor = false
	end
	local parent = props.Parent
	for k, v in props do
		if k ~= "Parent" then
			(o :: any)[k] = v
		end
	end
	for _, k in kids or {} do
		k.Parent = o
	end
	o.Parent = parent
	return o
end
local new = U.new
function U.shadow(thickness: number?): Instance -- 바탕 없이도 읽히게 글자에 어두운 테두리
	return new("UIStroke", { Color = Color3.new(0, 0, 0), Transparency = 0.35, Thickness = thickness or 1.6, ApplyStrokeMode = Enum.ApplyStrokeMode.Contextual })
end
function U.line(c: Color3?, a: number?): Instance
	return new("UIStroke", { Color = c or U.bone, Transparency = a or 0.7, Thickness = 1, ApplyStrokeMode = Enum.ApplyStrokeMode.Border })
end
function U.round(px: number?): Instance
	return new("UICorner", { CornerRadius = if px then UDim.new(0, px) else UDim.new(0.5, 0) })
end
function U.list(gap: number, dir: Enum.FillDirection?, h: Enum.HorizontalAlignment?): Instance
	return new("UIListLayout", {
		Padding = UDim.new(0, gap), FillDirection = dir or Enum.FillDirection.Vertical, SortOrder = Enum.SortOrder.LayoutOrder,
		HorizontalAlignment = h or Enum.HorizontalAlignment.Center, VerticalAlignment = Enum.VerticalAlignment.Center,
	})
end
function U.pad(x: number, y: number): Instance
	return new("UIPadding", { PaddingLeft = UDim.new(0, x), PaddingRight = UDim.new(0, x), PaddingTop = UDim.new(0, y), PaddingBottom = UDim.new(0, y) })
end
-- 테두리 있는 단추
function U.button(text: string, props, f: () -> ()): TextButton
	local b = new("TextButton", {
		Text = text, Size = UDim2.fromOffset(250, 50), BackgroundTransparency = 0.45, TextSize = 19,
	}, { U.round(6), U.line(nil, 0.6) })
	for k, v in props or {} do
		(b :: any)[k] = v
	end
	b.Activated:Connect(f)
	return b
end
function U.esc(s: string): string
	return (string.gsub(string.gsub(string.gsub(s, "&", "&amp;"), "<", "&lt;"), ">", "&gt;"))
end
-- 화면 크기에 맞춰 글자가 함께 커지고 작아지는 바탕
function U.screen(name: string, order: number): (ScreenGui, Frame, { k: number })
	local gui = new("ScreenGui", {
		Name = name, DisplayOrder = order, ResetOnSpawn = false, IgnoreGuiInset = true, ZIndexBehavior = Enum.ZIndexBehavior.Sibling,
	})
	local scale = new("UIScale", {})
	local root = new("Frame", { Name = "Root" }, { scale })
	local st = { k = 1 }
	local function fit()
		local cam = workspace.CurrentCamera
		local v = if cam then cam.ViewportSize else Vector2.new(1280, 720)
		if v.X < 2 then
			return
		end
		local k = math.clamp(math.min(v.X, v.Y) * 0.0105 + 7, 12, 20) / 16
		st.k, scale.Scale = k, k
		root.Size = UDim2.fromScale(1 / k, 1 / k)
	end
	fit()
	local cam = workspace.CurrentCamera
	if cam then
		cam:GetPropertyChangedSignal("ViewportSize"):Connect(fit)
	end
	root.Parent = gui
	gui.Parent = game:GetService("Players").LocalPlayer:WaitForChild("PlayerGui")
	return gui, root, st
end
return U
