#!/bin/bash
# 점검 렌더 여러 장: ./r.sh out.jpg "front side" [night]
cd "$(dirname "$0")"; for m in $2; do echo $m; done | xargs -P 4 -I{} /opt/bl/bin/python kk_view.py {} /tmp/kkout/v_{}.jpg $3 >/dev/null 2>&1
/opt/bl/bin/python -c "
import sys; sys.path.insert(0,'.')
from kk import *
sheet(['/tmp/kkout/v_%s.jpg'%m for m in '$2'.split()],'$1',4)"
