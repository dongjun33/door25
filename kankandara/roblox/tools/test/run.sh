#!/bin/bash
# 옮긴 규칙을 웹판과 한 줄씩 견준다. LUAU=luau 실행 파일, WORK=임시 폴더. run.sh [판 수]
set -e; cd "$(dirname "$0")"; HERE=$PWD; LUAU=${LUAU:-luau}; WORK=${WORK:-$(mktemp -d)}; N=${1:-2}
rm -rf "$WORK/tree" "$WORK/out"; mkdir -p "$WORK/tree/game/ReplicatedStorage" "$WORK/tree/game/ServerScriptService" "$WORK/out"
cp -r ../../src/shared "$WORK/tree/game/ReplicatedStorage/Shared"; cp -r ../../src/server "$WORK/tree/game/ServerScriptService/Server"
# 비교 시험용 math를 첫 줄 뒤에 끼운다(원본은 그대로 둔다)
grep -rlE '\bmath\.' "$WORK/tree/game" --include=*.luau | while read -r f; do sed -i '1a local math = require("@det")' "$f"; done
cp det.luau sim.luau "$WORK/tree/"; node -e "const v=JSON.parse(require('fs').readFileSync('cases.json'));const l=x=>Array.isArray(x)?'{'+x.map(l).join(',')+'}':JSON.stringify(x);console.log('return '+l(v))" > "$WORK/tree/cases.luau"
echo '{"aliases":{"game":"./game","det":"./det","cases":"./cases"}}' > "$WORK/tree/.luaurc"
total=$(node -p "JSON.parse(require('fs').readFileSync('cases.json')).length"); bad=0
one() { c=$1; s=$2; node web.mjs $c $s "$WORK/out/w_${c}_$s" > "$WORK/out/n_${c}_$s" 2>&1; (cd "$WORK/tree" && "$LUAU" -O2 sim.luau -a $c $s > "$WORK/out/l_${c}_$s" 2>&1) || true; if cmp -s "$WORK/out/w_${c}_$s" "$WORK/out/l_${c}_$s"; then echo "같음  $(cat "$WORK/out/n_${c}_$s") ($(wc -l < "$WORK/out/w_${c}_$s")줄)"; else echo "다름  $(cat "$WORK/out/n_${c}_$s")"; diff "$WORK/out/w_${c}_$s" "$WORK/out/l_${c}_$s" | head -4 | cut -c1-400; fi; }
export -f one; export LUAU WORK; for ((c=0;c<total;c++)); do for ((k=0;k<N;k++)); do echo "$c $((1000+k*77))"; done; done | xargs -P 4 -L1 bash -c 'one $0 $1' > "$WORK/result.txt"; sort "$WORK/result.txt" | grep -E '^(같음|다름)' ; grep -vE '^같음' "$WORK/result.txt" | head -${SHOW:-24} || true
echo "같음 $(grep -c '^같음' "$WORK/result.txt") / 다름 $(grep -c '^다름' "$WORK/result.txt" || true)"; ! grep -q '^다름' "$WORK/result.txt"
