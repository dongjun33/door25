#!/bin/bash
# 모델 전부 다시 만들기(나란히 돌린다). PY=파이썬 LOG=기록 폴더
cd "$(dirname "$0")"; L=${LOG:-/tmp}; for p in ${@:-chars forest props stage ground rooms}; do ${PY:-python3} models.py $p > $L/$p.txt 2>&1 & done; wait; for p in ${@:-chars forest props stage ground rooms}; do tail -n 14 $L/$p.txt; done
