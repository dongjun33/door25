--!strict
-- 규칙과 자리는 전부 미터로 센다. 화면에 놓을 때만 스터드로 바꾼다. 1m = 3.57스터드
local K = 3.57
local U = { K = K }
function U.v(x: number, y: number, z: number): Vector3
	return Vector3.new(x * K, y * K, z * K)
end
function U.cf(x: number, y: number, z: number, yaw: number?): CFrame
	return CFrame.new(x * K, y * K, z * K) * CFrame.Angles(0, yaw or 0, 0)
end
return U
