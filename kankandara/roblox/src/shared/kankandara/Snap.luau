--!nonstrict
-- 서버의 snapshot에서 사람 한 줄을 읽기 쉬운 표로 바꾼다. 줄의 차례는 Sim:snapshot()과 같다.
local Snap = {}
function Snap.row(a)
	return {
		x = a[1], z = a[2], yaw = a[3], pitch = a[4], spd = a[5], light = a[6] == 1, side = a[7], state = a[8], ck = a[9],
		arm = a[10], sticks = a[11], tele = a[12], human = a[13] == 1, hidden = a[14] == 1, taken = a[15] == 1, mash = a[16],
	}
end
return Snap
