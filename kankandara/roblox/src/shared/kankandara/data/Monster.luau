--!nocheck
-- 칸칸다라의 수치(data/monster.json)
-- 자동으로 만든 파일이다. 고치려면 tools/gen_data.mjs를 다시 돌린다.
return {
	note = "칸칸다라의 수치. n1은 첫째 밤(상반신, 줄과 나무를 탄다), n2는 둘째 밤(뱀의 몸).",
	n1 = { speed = 4.05, leapMin = 2.2, leapMax = 6.5, height = { 1.6, 3.6 }, grab = 1.5, startBehind = 13, rubberFar = 17, rubberNear = 6, setBack = 14 },
	n2 = {
		patrol = 1.6,
		patrolMax = 2.1,
		suspicious = 1.75,
		rush = 4.3,
		chase = 3.9,
		final = 4.35,
		turn = 2.4,
		lightRange = 34,
		lightClose = 11,
		hearRun = 15,
		hearWalk = 3.2,
		hearRope = 70,
		seeDark = 5,
		seeCone = 1.15,
		grab = 1.55,
		lose = 6,
		search = 7,
		retreat = 14,
		wrongBoost = 0.09,
		length = 11.5,
		clear = 0.85,
		minNotice = 1.3,
	},
}
