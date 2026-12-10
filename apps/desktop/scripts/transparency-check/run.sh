#!/usr/bin/env bash
# X11 with a window manager (openbox) and a compositor (picom), then the checks
# of main.cjs: opaque first as the reference, then see-through.
set -u
export DISPLAY=:99
Xvfb :99 -screen 0 1920x1080x24 +extension Composite >/dev/null 2>&1 &
sleep 1
openbox >/dev/null 2>&1 &
picom --backend xrender >/dev/null 2>&1 &
sleep 1

run() {
  timeout 90 ./node_modules/.bin/electron --no-sandbox --disable-gpu main.cjs "$@" 2>/dev/null |
    grep RESULT || echo "no result for: ${*:-transparent}"
}

run --opaque
run
