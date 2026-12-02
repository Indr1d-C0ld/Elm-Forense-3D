#!/bin/sh
# uso: shots.sh nome "query"
mkdir -p "${OUT:-docs}"; cd "${OUT:-docs}"
timeout 90 chromium --headless=new --no-sandbox --use-angle=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist --window-size=1400,1000 --virtual-time-budget=12000 --screenshot="$1.png" "http://127.0.0.1:5317/?$2" >/dev/null 2>&1
echo "$1.png"
