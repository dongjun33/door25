--!nonstrict
-- 돌림을 다루는 작은 도구. 돌림은 자리가 없는 CFrame으로 적는다. 웹판의 쿼터니언과 뜻이 같다.
-- 곱하는 차례: 몸 공간에서 더 돌리면 앞에(q * d), 제 축으로 돌리면 뒤에(d * q) 붙인다.
local S = {}
local v3 = Vector3.new
S.ID = CFrame.identity
S.UP = v3(0, 1, 0)
function S.axis(x: number, y: number, z: number, a: number): CFrame
	local v = v3(x, y, z)
	if a == 0 or v.Magnitude < 1e-9 then
		return CFrame.identity
	end
	return CFrame.fromAxisAngle(v.Unit, a)
end
function S.about(v: Vector3, a: number): CFrame
	if a == 0 or v.Magnitude < 1e-9 then
		return CFrame.identity
	end
	return CFrame.fromAxisAngle(v.Unit, a)
end
-- Y, X, Z 차례(three.js의 'YXZ'와 같다)
function S.eul(x: number, y: number, z: number): CFrame
	return CFrame.fromEulerAnglesYXZ(x, y, z)
end
-- a 방향을 b 방향으로 옮기는 가장 짧은 돌림
function S.between(a: Vector3, b: Vector3): CFrame
	local d = a:Dot(b)
	if d > 0.9999999 then
		return CFrame.identity
	end
	if d < -0.999999 then
		local x = if math.abs(a.X) > math.abs(a.Z) then v3(-a.Y, a.X, 0) else v3(0, -a.Z, a.Y)
		return CFrame.fromAxisAngle(x.Unit, math.pi)
	end
	local c = a:Cross(b)
	local w = 1 + d
	local n = 1 / math.sqrt(c:Dot(c) + w * w)
	return CFrame.new(0, 0, 0, c.X * n, c.Y * n, c.Z * n, w * n)
end
function S.quat(x: number, y: number, z: number, w: number): CFrame
	local n = 1 / math.sqrt(x * x + y * y + z * z + w * w)
	return CFrame.new(0, 0, 0, x * n, y * n, z * n, w * n)
end
-- 세 축으로 돌림을 만든다
function S.basis(x: Vector3, y: Vector3, z: Vector3): CFrame
	return CFrame.fromMatrix(Vector3.zero, x, y, z)
end
function S.yaw(a: number): CFrame
	return CFrame.Angles(0, a, 0)
end
function S.damp(a: number, b: number, k: number, dt: number): number
	return a + (b - a) * (1 - math.exp(-k * dt))
end
return S
