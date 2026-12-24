#!/usr/bin/env bash
# Wild Frontier test suite
#   npm install          (installs jsdom + ws)
#   ./tests/run-all.sh
set -e
cd "$(dirname "$0")/.."
echo "=== preparing harness ==="
node tests/prepare.mjs
echo
echo "=== single-player + UI suite (jsdom, stubbed WebGL) ==="
node tests/game-test.mjs
echo
echo "=== authoritative multiplayer suite (3 real WS clients) ==="
PORT=8091 node server.js > /tmp/wf-server.log 2>&1 &
SRV=$!
trap "kill $SRV 2>/dev/null" EXIT
sleep 1.2
MP_URL=ws://127.0.0.1:8091 node tests/mp-test.mjs
echo
echo "All suites passed."
