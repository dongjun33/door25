--!nocheck
-- 맵 데이터 한 벌
local map = table.clone(require("./MapBase"))
map.trees = require("./MapTrees")
map.ground = require("./MapGround")
return map
