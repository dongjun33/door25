--!strict
-- 에피소드 목록. 새 편을 만들면 여기에 한 줄을 더하고, server/<id>/Host와 client/<id>/Main을 만든다.
-- placeId: 다른 장소로 나눴을 때만 적는다. 비워 두면 로비와 같은 장소에서 돈다.
-- seats: 방에 들어온 순서대로 맡는 배역(1부터). 남는 배역은 AI가 맡는다.
export type Episode = {
	id: string,
	number: number,
	title: string,
	sub: string,
	about: string,
	maxPlayers: number,
	seats: { number },
	roles: { string },
	placeId: number?,
	ready: boolean,
}
local list: { Episode } = {
	{
		id = "kankandara",
		number = 1,
		title = "칸칸다라",
		sub = "かんかんだら",
		about = "1963년 늦여름, 산골 마을. 울타리 너머에 상자가 있다.",
		maxPlayers = 3,
		seats = { 2, 3, 1 },
		roles = { "스스무", "히로시", "유타카" },
		placeId = nil,
		ready = true,
	},
}
local byId: { [string]: Episode } = {}
for _, e in list do
	byId[e.id] = e
end
return { list = list, byId = byId }
