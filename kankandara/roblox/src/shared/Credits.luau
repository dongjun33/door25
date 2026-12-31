--!strict
-- 만든 사람들 화면에 나오는 글. 라이선스 표는 roblox/LICENSES.md, 원본은 kankandara/CREDITS.md.
-- Microsoft Rocketbox의 저작권 문구와 MIT 전문은 라이선스의 조건이므로 지우면 안 된다.
export type Part = { title: string, lines: { string }, small: boolean? }
local credits: { Part } = {
	{ title = "칸칸다라", lines = { "일본 인터넷 괴담에서 이름과 큰 줄기만 빌렸습니다.\n대사, 인물, 지명, 그림, 문양은 새로 만든 것이며 실제 가문이나 장소와 관계가 없습니다." } },
	{ title = "사람과 동작", lines = { "Microsoft Rocketbox Avatar Library\nCopyright (c) 2020 Microsoft · MIT License\n얼굴, 옷, 머리, 팔을 고쳐 썼습니다." } },
	{ title = "숲과 재질", lines = {
		"Pine Forest — Poly Haven (CC0 1.0)",
		"Plywood, Old Wooden Floor 02 — Poly Haven (CC0 1.0)",
		"Rock023 — ambientCG (CC0 1.0)",
	} },
	{ title = "할머니 집의 물건", lines = {
		"Television 01, Vintage Grandfather Clock 01, Wooden Bucket 01, Tea Set 01, Brass Candleholders 01, Round Spectacles — Poly Haven (CC0 1.0)",
	} },
	{ title = "직접 만든 것", lines = { "울타리, 방울, 사당, 상자, 부적, 집과 교실, 칸칸다라의 몸, 먹그림, 모든 소리와 음악" } },
	{ title = "제목 글씨", lines = { "East Sea Dokdo — YoonDesign (SIL Open Font License 1.1)", "Yuji Syuku, Yuji Boku — Kinuta Font Factory (SIL Open Font License 1.1)" } },
	{
		title = "MIT License — Microsoft Rocketbox",
		small = true,
		lines = {
			"MIT License\n\nCopyright (c) 2020 Microsoft",
			'Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:',
			"The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.",
			'THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.',
		},
	},
}
return credits
