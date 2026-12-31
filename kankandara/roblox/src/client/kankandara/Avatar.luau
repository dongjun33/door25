--!nonstrict
-- 우리 모델 대신 로블록스 아바타(R15)를 쓰는 몸. Config.body = "avatar"일 때만 쓴다.
-- 자세 계산은 Human과 똑같이 하고(보이지 않는 뼈대), 팔다리의 방향만 아바타의 관절에 옮긴다.
local Players = game:GetService("Players")
local S = require("../lib/Space")
local K = require("@game/ReplicatedStorage/Shared/Units").K
local Human = require("./Human")
local v3, ID = Vector3.new, CFrame.identity
local DOWN, UP = v3(0, -1, 0), v3(0, 1, 0)
local Avatar = setmetatable({}, { __index = Human })
Avatar.__index = Avatar
-- 아바타 부위 → 어느 뼈에서 어느 뼈로 가는 방향인가
local LIMB = {
	LeftUpperArm = { "Bip01_L_UpperArm", "Bip01_L_Forearm" }, LeftLowerArm = { "Bip01_L_Forearm", "Bip01_L_Hand" },
	RightUpperArm = { "Bip01_R_UpperArm", "Bip01_R_Forearm" }, RightLowerArm = { "Bip01_R_Forearm", "Bip01_R_Hand" },
	LeftUpperLeg = { "Bip01_L_Thigh", "Bip01_L_Calf" }, LeftLowerLeg = { "Bip01_L_Calf", "Bip01_L_Foot" },
	RightUpperLeg = { "Bip01_R_Thigh", "Bip01_R_Calf" }, RightLowerLeg = { "Bip01_R_Calf", "Bip01_R_Foot" },
}
local TURN = { LowerTorso = "Bip01_Pelvis", UpperTorso = "Bip01_Spine2", Head = "Bip01_Head", LeftFoot = "Bip01_L_Foot", RightFoot = "Bip01_R_Foot" }
local AT = { Bip01_Head = "Head", Bip01_R_Hand = "RightHand", Bip01_L_Hand = "LeftHand" }
function Avatar.new(userId: number, bones, scale: number)
	local self = setmetatable(Human.new({}, bones, scale), Avatar)
	self.mode = "avatar"
	task.spawn(function()
		local ok, m = pcall(function()
			return Players:CreateHumanoidModelFromUserIdAsync(userId)
		end)
		if not ok or not m then
			warn("[Avatar]", m)
			return
		end
		local hum = m:FindFirstChildOfClass("Humanoid")
		if hum then
			hum.DisplayDistanceType = Enum.HumanoidDisplayDistanceType.None
		end
		for _, s in m:GetDescendants() do
			if s:IsA("LuaSourceContainer") then
				s:Destroy()
			elseif s:IsA("BasePart") then
				s.CanCollide, s.CanQuery, s.CanTouch = false, false, false
			end
		end
		local root = m:FindFirstChild("HumanoidRootPart")
		root.Anchored = true
		self.joints = {}
		for _, j in m:GetDescendants() do
			if j:IsA("Motor6D") and j.Part0 and j.Part1 then
				table.insert(self.joints, { j = j, a = j.Part0.Name, b = j.Part1.Name, c0 = j.C0.Rotation, c1 = j.C1.Rotation })
			elseif j:IsA("AnimationConstraint") and j.Attachment0 and j.Attachment1 then
				table.insert(self.joints, { j = j, a = j.Attachment0.Parent.Name, b = j.Attachment1.Parent.Name, c0 = j.Attachment0.CFrame.Rotation, c1 = j.Attachment1.CFrame.Rotation })
			end
		end
		local _, size = m:GetBoundingBox()
		self.high = if hum then hum.HipHeight + root.Size.Y / 2 else size.Y / 2
		self.root, self.m = root, m
		if self.want then
			m.Parent = self.want
		end
	end)
	return self
end
function Avatar:show(on: boolean, parent)
	self.want = if on then parent or workspace else nil
	self.r.shown = on
	if self.m then
		self.m.Parent = self.want
	end
end
function Avatar:at(n: string): Vector3
	local p = self.m and AT[n] and self.m:FindFirstChild(AT[n])
	return if p and self.m.Parent then p.CFrame.Position / K else self.r:at(n)
end
function Avatar:hideHead(on: boolean)
	if self.hid == on or not self.m then
		return
	end
	self.hid = on
	for _, p in self.m:GetDescendants() do
		if p:IsA("BasePart") and (p.Name == "Head" or p:FindFirstAncestorOfClass("Accessory")) then
			p.LocalTransparencyModifier = if on then 1 else 0
		end
	end
end
function Avatar:torch(): Vector3?
	return nil
end
function Avatar:pose(dt: number, p)
	Human.pose(self, dt, p)
	if not self.m then
		return
	end
	local r = self.r
	local hp = r:get("Bip01_Pelvis")
	local off = hp.p - r.b.Bip01_Pelvis.rp
	self.root.CFrame = (r.rot * S.yaw(math.pi)) + r.pos * K + UP * self.high
	-- 부위마다 몸 공간에서의 돌림. 아바타는 앞이 -z라서 뒤집어 적는다
	local flip = S.yaw(math.pi)
	local rot = { HumanoidRootPart = ID } :: { [string]: CFrame }
	for part, b in TURN do
		rot[part] = flip * r:get(b).d * flip
	end
	for part, b in LIMB do
		local d = r:get(b[2]).p - r:get(b[1]).p
		rot[part] = flip * S.between(DOWN, if d.Magnitude > 1e-4 then d.Unit else DOWN) * flip
	end
	rot.LeftHand, rot.RightHand = rot.LeftLowerArm, rot.RightLowerArm
	for _, j in self.joints do
		local a, b = rot[j.a], rot[j.b]
		if a and b then
			local t = j.c0:Inverse() * a:Inverse() * b * j.c1
			if j.a == "HumanoidRootPart" then
				t += j.c0:Inverse() * (flip * off * (self.s * K))
			end
			j.j.Transform = t
		end
	end
end
return Avatar
