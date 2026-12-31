--!strict
-- 서버와 클라이언트가 말을 주고받는 통로. 서버가 만들고 클라이언트는 기다린다.
-- Hello  C→S 준비됐다            State  S→C 로비와 방의 모습, 화면 바꾸기
-- Party  C→S 방 만들기·들어가기   Event  S→C 진행에서 일어난 일(순서대로, 빠짐없이)
-- Act    C→S 한 번 하는 일        Input  C→S 움직임(잃어도 된다)
-- Snap   S→C 지금 모습(잃어도 된다)
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local kinds = {
	Hello = "RemoteEvent", State = "RemoteEvent", Party = "RemoteEvent", Event = "RemoteEvent", Act = "RemoteEvent",
	Input = "UnreliableRemoteEvent", Snap = "UnreliableRemoteEvent",
}
local Net = {} :: { [string]: any }
if RunService:IsServer() then
	local folder = Instance.new("Folder")
	folder.Name = "Net"
	for name, class in kinds do
		local r = (Instance.new :: any)(class) :: Instance
		r.Name = name
		r.Parent = folder
		Net[name] = r
	end
	folder.Parent = ReplicatedStorage
else
	local folder = ReplicatedStorage:WaitForChild("Net")
	for name in kinds do
		Net[name] = folder:WaitForChild(name)
	end
end
return Net
