-- 가져오기(Importer)가 만들 모습을 표에서 흉내 낸다: 파일마다 Model, 그 안에 "이름_Node" Model, 그 안에 MeshPart.
-- 일부러 옮기고 돌려 놓아, 설치 스크립트가 바로잡는지도 본다.
local roblox = require("@lune/roblox")
local V3, CF, new = roblox.Vector3, roblox.CFrame, roblox.Instance.new
local K = 3.57
return function(game, Models, Materials, Rigs, opt)
	local ws = game:GetService("Workspace")
	local files = {}
	for key, e in Models do
		if string.sub(key, 1, 5) == "axis_" then
			continue
		end
		files[e.file] = files[e.file] or {}
		files[e.file][key] = e
	end
	local n = 0
	for f, list in files do
		n += 1
		local off = CF.new(n * 300, 40, -120) * CF.Angles(0, opt.turn or 0, 0)
		local top = new("Model")
		top.Name = f
		local first
		local function mesh(key, c, s, mat)
			local hold = new("Model")
			hold.Name = key .. "_Node"
			local p = new("MeshPart")
			p.Name, p.Size = key, s
			p.CFrame = off * CF.new(c)
			if Materials[mat] and not Materials[mat].flat then
				new("SurfaceAppearance").Parent = p
			end
			p.Parent = hold
			hold.Parent = top
			return p
		end
		for key, e in list do
			local p = mesh(key, V3.new(e.center[1], e.center[2], e.center[3]), V3.new(e.size[1], e.size[2], e.size[3]), e.mat)
			first = first or p
		end
		if Rigs[f] then
			local s = if f == "susumu" or f == "hiroshi" or f == "yutaka" then 1.09 else 1
			local root = new("Bone")
			root.Name = "Root"
			root.CFrame = first.CFrame:Inverse() * off
			root.Parent = first
			local made, at = {}, {}
			for i, q in Rigs[f] do
				local b = new("Bone")
				b.Name = q[1]
				local w = V3.new(q[3], q[4], q[5]) * (K * s)
				b.CFrame = CF.new(w - (at[q[2]] or V3.zero))
				b.Parent = made[q[2]] or root
				made[i], at[i] = b, w
			end
		else
			for k, c in { axis_o__dark = V3.zero, axis_x__dark = V3.new(10, 0, 0), axis_z__dark = V3.new(0, 0, 10) } do
				mesh(k, c, V3.one * 0.1, "dark")
			end
		end
		top.Parent = ws
	end
end
