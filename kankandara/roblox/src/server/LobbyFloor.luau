--!nonstrict
-- 로비의 바닥. 보이는 산 입구는 클라이언트가 그리고, 서버는 아바타가 디딜 보이지 않는 바닥과 벽만 둔다.
-- 다른 편의 배경으로 바꾸려면 이 파일과 client/lobby/Scene만 고친다.
local Units = require("@game/ReplicatedStorage/Shared/Units")
local World = require("@game/ReplicatedStorage/Shared/kankandara/World")
local Map = require("@game/ReplicatedStorage/Shared/kankandara/data/Map")
local R, STEP = 14, 2 -- m
local F = {}
function F.build(): Folder
	local w = World.new(Map, nil, nil, { nav = false })
	local folder = Instance.new("Folder")
	folder.Name = "Lobby"
	local cx, cz = w:trailAt(7)
	local K = Units.K
	local function part(size: Vector3, cf: CFrame): Part
		local p = Instance.new("Part")
		p.Size, p.CFrame, p.Anchored, p.Transparency, p.CastShadow = size, cf, true, 1, false
		p.Parent = folder
		return p
	end
	local n = math.ceil(R / STEP) + 1
	for i = -n, n do
		for j = -n, n do
			local x, z = cx + i * STEP, cz + j * STEP
			local y = w:ground(x, z)
			local nx, nz = (w:ground(x - 1, z) - w:ground(x + 1, z)) / 2, (w:ground(x, z - 1) - w:ground(x, z + 1)) / 2
			local up = Vector3.new(nx, 1, nz).Unit
			local right = up:Cross(Vector3.zAxis).Unit
			-- 땅의 기울기를 따라 눕힌 판. 이웃과 조금 겹쳐 틈이 없게 한다
			local cf = CFrame.fromMatrix(Units.v(x, y, z), right, up)
			part(Vector3.new(STEP * K * 1.12, 2, STEP * K * 1.12), cf * CFrame.new(0, -1, 0))
		end
	end
	for k = 0, 19 do
		local a = k / 20 * math.pi * 2
		local x, z = cx + math.cos(a) * R, cz + math.sin(a) * R
		part(Vector3.new(1, 40, R * K * 0.34), CFrame.new(Units.v(x, w:ground(x, z), z)) * CFrame.Angles(0, -a, 0))
	end
	for k = -1, 1 do
		local s = Instance.new("SpawnLocation")
		local x, z = cx + k * 1.4, cz + 2
		s.Size, s.CFrame = Vector3.new(4, 1, 4), CFrame.new(Units.v(x, w:ground(x, z), z) + Vector3.new(0, 0.2, 0))
		s.Anchored, s.Transparency, s.CanCollide, s.Neutral, s.Duration = true, 1, false, true, 0
		s.Parent = folder
	end
	folder.Parent = workspace
	return folder
end
return F
