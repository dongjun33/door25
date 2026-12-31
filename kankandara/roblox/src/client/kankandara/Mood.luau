--!nonstrict
-- 장면마다의 빛과 색(웹판 src/client/mood.js). 웹판의 값(선형)을 그대로 두고, 로블록스의 조명 값으로 바꾸는 식만 따로 둔다.
-- 두 엔진의 식이 달라 똑같을 수는 없다. 밝기가 어긋나면 아래 TUNE만 고친다.
local Lighting = game:GetService("Lighting")
local v3 = Vector3.new
local Mood = {}
Mood.TUNE = {
	ambient = 1.15, -- 그늘의 밝기
	sun = 1.55, -- 달빛·햇빛의 세기
	fog = 1.0, -- 안개의 짙기
	exposure = 0, -- 전체 밝기(EV). 설정의 "밝기"가 여기에 더해진다
	flash = 2.4, -- 손전등
	point = 0.4, -- 등불
}
local MOOD = {
	night1 = { sky = { 0.095, 0.14, 0.225 }, gnd = { 0.030, 0.041, 0.060 }, sun = { 0.85, 1.12, 1.62 }, sd = { -0.42, 0.74, -0.52 }, fog = { 0.020, 0.034, 0.060 }, fogs = { 0.085, 0.125, 0.19 }, fd = 0.0185, top = { 0.012, 0.024, 0.055 }, hor = { 0.040, 0.066, 0.115 }, moon = true, cl = 0.5, exp = 1.95, tint = { 0.94, 1.0, 1.10 }, sat = 0.92, con = 1.06, bloom = 0.55, vig = 0.55,
		-- Studio에서 웹판 화면과 나란히 놓고 맞춘 값. 이 칸이 있는 장면은 아래 식 대신 이 값을 쓴다(warm 햇빛 색, fl 손전등 배수). pts는 방 안의 빛, glow는 창호지 색
		rb = { sun = 14, out = { 76, 99, 126 }, amb = { 62, 80, 104 }, den = 0.42, haze = 2.4, air = { 155, 155, 158 }, decay = { 122, 119, 116 }, ev = 0.6 } },
	day = { sky = { 0.98, 0.95, 0.72 }, gnd = { 0.34, 0.29, 0.17 }, sun = { 4.4, 3.7, 2.05 }, sd = { 0.55, 0.62, 0.42 }, fog = { 0.62, 0.54, 0.32 }, fogs = { 1.15, 0.88, 0.45 }, fd = 0.0095, top = { 0.40, 0.46, 0.40 }, hor = { 1.0, 0.86, 0.52 }, cl = 0.7, exp = 0.84, tint = { 1.08, 0.97, 0.76 }, sat = 0.80, con = 1.02, bloom = 0.45, vig = 0.42,
		rb = { sun = 3, warm = { 70, 45, 0 }, out = { 150, 139, 96 }, amb = { 130, 119, 84 }, den = 0.39, haze = 3, air = { 255, 197, 138 }, decay = { 255, 185, 108 }, ev = 0.7 } },
	house = { sky = { 0.20, 0.16, 0.095 }, gnd = { 0.10, 0.070, 0.035 }, sun = { 0, 0, 0 }, fog = { 0.2, 0.16, 0.09 }, fd = 0, top = { 0.4, 0.4, 0.3 }, hor = { 0.9, 0.7, 0.4 }, cl = 0, exp = 1.12, tint = { 1.07, 1.0, 0.85 }, sat = 0.84, con = 1.0, bloom = 0.30, vig = 0.5, ind = true,
		rb = { sun = 0, out = { 48, 40, 27 }, amb = { 60, 50, 34 }, den = 0, haze = 0, air = { 255, 205, 140 }, decay = { 255, 190, 110 }, ev = 0.45 },
		glow = { 178, 148, 96 }, pts = { { 3.9, 1.25, -0.2, 7, { 1.1, 0.8, 0.4 } }, { -5.4, 1.3, -0.4, 7, { 1.8, 1.33, 0.65 } }, { -1.7, 1.55, -4.4, 6, { 2.4, 1.75, 0.85 } } } },
	housegrey = { sky = { 0.24, 0.27, 0.32 }, gnd = { 0.10, 0.10, 0.10 }, sun = { 0, 0, 0 }, fog = { 0.2, 0.2, 0.2 }, fd = 0, top = { 0.4, 0.4, 0.4 }, hor = { 0.7, 0.7, 0.7 }, cl = 0, exp = 0.92, tint = { 0.93, 1.0, 1.10 }, sat = 0.34, con = 1.02, bloom = 0.32, vig = 0.55, ind = true,
		rb = { sun = 0, out = { 24, 26, 30 }, amb = { 46, 50, 56 }, den = 0, haze = 0, air = { 200, 210, 220 }, decay = { 190, 200, 210 }, ev = 0.3 },
		glow = { 170, 184, 200 }, pts = { { 3.9, 1.25, -0.2, 7, { 0.9, 1, 1.15 } }, { -5.4, 1.3, -0.4, 7, { 0.9, 1, 1.15 } }, { -1.7, 1.55, -4.4, 7, { 0.9, 1, 1.15 } } } },
	classm = { sky = { 0.40, 0.44, 0.50 }, gnd = { 0.14, 0.13, 0.12 }, sun = { 0, 0, 0 }, fog = { 0.2, 0.2, 0.2 }, fd = 0, top = { 0.4, 0.4, 0.4 }, hor = { 0.7, 0.7, 0.7 }, cl = 0, exp = 1.05, tint = { 0.99, 1.0, 1.03 }, sat = 0.74, con = 1.0, bloom = 0.38, vig = 0.45, ind = true,
		rb = { sun = 0, out = { 66, 70, 78 }, amb = { 76, 81, 90 }, den = 0, haze = 0, air = { 200, 210, 220 }, decay = { 190, 200, 210 }, ev = 0.35 },
		pts = { { 3.1, 1.9, 1.8, 8, { 1.5, 1.55, 1.6 } }, { 3.1, 1.9, -1.6, 8, { 1.5, 1.55, 1.6 } } } },
	night2 = { sky = { 0.040, 0.048, 0.049 }, gnd = { 0.014, 0.017, 0.017 }, sun = { 0, 0, 0 }, fog = { 0.0175, 0.0220, 0.0220 }, fogs = { 0.0175, 0.0220, 0.0220 }, fd = 0.030, top = { 0.008, 0.011, 0.013 }, hor = { 0.016, 0.020, 0.021 }, cl = 0, exp = 2.05, tint = { 0.99, 1.03, 0.97 }, sat = 0.62, con = 1.08, bloom = 0.6, vig = 0.60,
		rb = { sun = 0, out = { 74, 76, 68 }, amb = { 57, 60, 54 }, den = 0.55, haze = 2.6, air = { 160, 135, 112 }, decay = { 136, 119, 102 }, ev = 0.35 } },
	dawn = { sky = { 0.40, 0.44, 0.48 }, gnd = { 0.12, 0.11, 0.09 }, sun = { 3.4, 2.65, 1.75 }, sd = { -0.62, 0.42, 0.45 }, fog = { 0.46, 0.48, 0.50 }, fogs = { 1.35, 1.02, 0.66 }, fd = 0.0075, top = { 0.32, 0.48, 0.68 }, hor = { 0.98, 0.88, 0.70 }, cl = 0.7, exp = 1.32, tint = { 1.03, 1.0, 0.95 }, sat = 0.9, con = 1.03, bloom = 0.5, vig = 0.34,
		rb = { sun = 3.6, warm = { 50, 30, 0 }, out = { 176, 171, 163 }, amb = { 152, 149, 143 }, den = 0.42, haze = 2.8, air = { 255, 192, 154 }, decay = { 255, 192, 148 }, ev = 0.98 } },
	last = { sky = { 0.20, 0.26, 0.36 }, gnd = { 0.06, 0.06, 0.065 }, sun = { 3.0, 1.75, 0.80 }, sd = { 0.34, 0.20, 0.88 }, fog = { 0.105, 0.145, 0.205 }, fogs = { 0.95, 0.52, 0.23 }, fd = 0.017, top = { 0.10, 0.165, 0.29 }, hor = { 0.62, 0.44, 0.30 }, cl = 0.5, exp = 1.62, tint = { 1.05, 0.99, 0.99 }, sat = 0.95, con = 1.07, bloom = 0.6, vig = 0.52,
		rb = { sun = 2.4, warm = { 100, 62, 0 }, out = { 122, 130, 162 }, amb = { 104, 111, 138 }, den = 0.48, haze = 3, air = { 255, 160, 116 }, decay = { 255, 158, 84 }, ev = 0.75 } },
	grey = { sky = { 0.17, 0.19, 0.21 }, gnd = { 0.05, 0.05, 0.05 }, sun = { 0, 0, 0 }, fog = { 0.13, 0.15, 0.17 }, fogs = { 0.13, 0.15, 0.17 }, fd = 0.024, top = { 0.14, 0.17, 0.20 }, hor = { 0.22, 0.24, 0.26 }, cl = 0, exp = 1.35, tint = { 0.98, 1.0, 1.03 }, sat = 0.42, con = 1.02, bloom = 0.5, vig = 0.5,
		rb = { sun = 0, out = { 116, 114, 112 }, amb = { 98, 96, 96 }, den = 0.52, haze = 2.6, air = { 250, 205, 180 }, decay = { 230, 195, 175 }, ev = 0.65 } },
}
Mood.MOOD = MOOD
local function srgb(v: number): number
	v = math.clamp(v, 0, 1)
	return if v <= 0.0031308 then v * 12.92 else 1.055 * v ^ (1 / 2.4) - 0.055
end
local function color(c, k: number): Color3
	return Color3.new(srgb(c[1] * k), srgb(c[2] * k), srgb(c[3] * k))
end
-- 가장 밝은 색을 1로 맞춘 색과 그 세기
function Mood.split(r: number, g: number, b: number): (Color3, number)
	local m = math.max(r, g, b, 1e-6)
	return Color3.new(srgb(r / m), srgb(g / m), srgb(b / m)), m
end
local fx = {}
local function effect(class: string, parent: Instance)
	if not fx[class] then
		local e = (Instance.new :: any)(class)
		e.Name = "Kankandara" .. class
		e.Parent = parent
		fx[class] = e
	end
	return fx[class]
end
-- 달이나 해가 sd 쪽에 오는 시각과 위도를 찾는다. 엔진이 알려 주는 방향을 재서 맞추므로 식을 몰라도 된다
local aimed = {}
local function aim(name: string, sd, moon: boolean)
	local best = aimed[name]
	if not best then
		local want, bs = v3(sd[1], sd[2], sd[3]).Unit, -2
		best = { if moon then 0 else 14, 35 }
		pcall(function()
			for lat = -90, 90, 6 do
				Lighting.GeographicLatitude = lat
				for h = 0, 23.75, 0.25 do
					if (h < 5.5 or h > 18.5) == moon then
						Lighting.ClockTime = h
						local d = (if moon then Lighting:GetMoonDirection() else Lighting:GetSunDirection()):Dot(want)
						if d > bs then
							bs, best = d, { h, lat }
						end
					end
				end
			end
		end)
		aimed[name] = best
	end
	Lighting.ClockTime, Lighting.GeographicLatitude = best[1], best[2]
end
Mood.now, Mood.bright = nil :: string?, 1
function Mood.set(name: string)
	local m, T = MOOD[name], Mood.TUNE
	Mood.now = name
	local sunC, sunK = Mood.split(m.sun[1], m.sun[2], m.sun[3])
	if m.sun[1] == 0 then
		sunK = 0
	end
	if m.sd then
		aim(name, m.sd, m.moon == true)
	else -- 해도 달도 없는 하늘
		Lighting.ClockTime, Lighting.GeographicLatitude = 0, 0
	end
	local a = { (m.sky[1] + m.gnd[1]) / 2, (m.sky[2] + m.gnd[2]) / 2, (m.sky[3] + m.gnd[3]) / 2 }
	Lighting.OutdoorAmbient = color(m.sky, m.exp * T.ambient * 0.5)
	Lighting.Ambient = color(a, m.exp * T.ambient * (if m.ind then 1 else 0.5))
	Lighting.Brightness = sunK * T.sun * (if m.moon then 1 else 0.6)
	Lighting.ColorShift_Top = Color3.new(0, 0, 0)
	Lighting.EnvironmentDiffuseScale = if m.ind then 0 else 0.25
	Lighting.EnvironmentSpecularScale = if m.ind then 0.1 else 0.3
	Lighting.GlobalShadows = true
	Lighting.FogStart, Lighting.FogEnd = 0, 1e5
	-- 안개: 웹판은 exp(-fd * 거리(m)). 20m 앞이 같은 만큼 흐려지게 맞춘다
	local at = effect("Atmosphere", Lighting)
	at.Density = math.clamp((1 - math.exp(-m.fd * 20 * 1.6)) * 0.72 * T.fog, 0, 0.7)
	at.Offset = 0
	at.Color = color(m.fog, m.exp * 2.4)
	at.Decay = color(m.fogs or m.fog, m.exp * 1.2)
	at.Glare, at.Haze = 0, if m.fd > 0 then 2 else 0
	local rb = m.rb
	if rb then
		Lighting.Brightness = rb.sun
		Lighting.ColorShift_Top = Color3.fromRGB(table.unpack(rb.warm or { 0, 0, 0 }))
		Lighting.OutdoorAmbient, Lighting.Ambient = Color3.fromRGB(table.unpack(rb.out)), Color3.fromRGB(table.unpack(rb.amb))
		at.Density, at.Haze = rb.den * T.fog, rb.haze
		at.Color, at.Decay = Color3.fromRGB(table.unpack(rb.air)), Color3.fromRGB(table.unpack(rb.decay))
	end
	local cc = effect("ColorCorrectionEffect", Lighting)
	cc.TintColor = Color3.new(math.min(1, m.tint[1] / 1.1), math.min(1, m.tint[2] / 1.1), math.min(1, m.tint[3] / 1.1))
	cc.Saturation, cc.Contrast, cc.Brightness = m.sat - 1, m.con - 1, 0
	local b = effect("BloomEffect", Lighting)
	b.Intensity, b.Size, b.Threshold = m.bloom * 0.6, 28, 1.4
	local sky = effect("Sky", Lighting)
	sky.CelestialBodiesShown, sky.StarCount = m.moon == true or m.sun[1] > 0, if m.moon then 900 else 0
	sky.MoonAngularSize, sky.SunAngularSize = 6, 6
	Mood.light(Mood.bright)
end
-- 설정의 밝기(0.7~1.8)
function Mood.light(k: number)
	Mood.bright = k
	local rb = Mood.now and MOOD[Mood.now].rb
	Lighting.ExposureCompensation = Mood.TUNE.exposure + (if rb then rb.ev else 0) + math.log(k, 2)
end
-- 화면 전체의 느낌: 흐림, 붉음, 차가움
function Mood.screen(blur: number, red: number, cold: number)
	if not Mood.now then
		return
	end
	effect("BlurEffect", Lighting).Size = blur * 24
	local m, cc = MOOD[Mood.now], effect("ColorCorrectionEffect", Lighting)
	local t = m.tint
	cc.TintColor = Color3.new(
		math.clamp(t[1] / 1.1 * (1 - cold * 0.35), 0, 1),
		math.clamp(t[2] / 1.1 * (1 - red * 0.55 - cold * 0.12), 0, 1),
		math.clamp(t[3] / 1.1 * (1 - red * 0.6), 0, 1)
	)
	cc.Saturation = m.sat - 1 - cold * 0.6
end
return Mood
