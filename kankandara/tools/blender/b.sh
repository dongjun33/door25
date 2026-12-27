#!/bin/bash
# 만들고 바로 점검 렌더: ./b.sh "front side" [night]
cd "$(dirname "$0")"; /opt/bl/bin/python kankandara.py build > /tmp/kkout/build.log 2>&1; grep -iE "Error|kk_|union" /tmp/kkout/build.log | head; grep -q "kk_tail" /tmp/kkout/build.log && ./r.sh /tmp/kkout/v.jpg "$1" $2
