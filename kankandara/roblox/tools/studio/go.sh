#!/bin/bash
# 장소 파일을 만들어 흉내 환경에서 돌린다. LUNE, ROJO 실행 파일. go.sh <결과 폴더> [plan] [fps]
set -e; cd "$(dirname "$0")"; O=$1; mkdir -p "$O"; P=${PLACE:-$O/place.rbxl}; [ -n "$PLACE" ] || "${ROJO:-rojo}" build ../.. -o "$P" > /dev/null
"${LUNE:-lune}" run play.luau "$P" "$O" "${2:-A}" "${3:-30}"
