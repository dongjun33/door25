#!/bin/sh
# sim 점검을 네 갈래로 나눠 동시에 돌린다
cd "$(dirname "$0")"; for i in 0 1 2 3; do node sim_test.mjs ${1:-2} $i > /tmp/kk_$i.txt 2>&1 & done; wait; cat /tmp/kk_?.txt
