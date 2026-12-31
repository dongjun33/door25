--!nonstrict
-- 한 판을 여는 곳. 어떤 에피소드든 server/<id>/Host 모듈이 있으면 돌아간다.
-- Host.new({ players = {자리 = Player}, info, onEnd }) 가 돌려준 표에 input(p, ...), act(p, a), leave(p), stop()이 있어야 한다.
local Episodes = require("@game/ReplicatedStorage/Shared/Episodes")
local Net = require("@game/ReplicatedStorage/Shared/Net")
local HOSTS = {
	kankandara = require("./kankandara/Host"),
}
local Match = {}
local of: { [Player]: any } = {}

function Match.open(list: { Player }, info, done: ({ Player }) -> ())
	local e = Episodes.byId[info.ep]
	local seats = {}
	for i, p in list do
		local s = e.seats[i]
		if s then
			seats[s] = p
		end
	end
	local host
	host = HOSTS[e.id].new({
		players = seats, info = info,
		onEnd = function()
			local left = {}
			for _, p in list do
				if of[p] == host then
					of[p] = nil
					if p.Parent then
						table.insert(left, p)
					end
				end
			end
			done(left)
		end,
	})
	for _, p in seats do
		of[p] = host
	end
	host:start()
	return host
end
function Match.gone(p: Player)
	local h = of[p]
	if h then
		of[p] = nil
		h:leave(p)
	end
end
function Match.start()
	Net.Input.OnServerEvent:Connect(function(p, ...)
		local h = of[p]
		if h then
			h:input(p, ...)
		end
	end)
	Net.Act.OnServerEvent:Connect(function(p, a)
		local h = of[p]
		if h and type(a) == "table" and type(a.a) == "string" then
			if a.a == "quit" then
				Match.quit(p)
			else
				h:act(p, a)
			end
		end
	end)
end
Match.quit = function(_p: Player) end
return Match
