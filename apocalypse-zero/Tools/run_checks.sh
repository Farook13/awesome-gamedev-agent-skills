#!/usr/bin/env bash
# All offline verification for APOCALYPSE ZERO. No Unity required.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== C# syntax + conventions =="
python3 Tools/tests/test_csharp.py

echo
echo "== JSON game data =="
python3 Tools/tests/test_data.py

echo
echo "== Save format =="
python3 Tools/tests/test_save.py

echo
echo "== Android configuration =="
python3 Tools/tests/test_android.py

echo
echo "== Cross-file references =="
python3 Tools/tests/test_links.py

echo
echo "== Unity project layout (skills repo checker) =="
CHECKER="../skills/unity/unity-csharp-scripting/scripts/check_unity_project.py"
if [ -f "$CHECKER" ]; then
  python3 "$CHECKER" . --strict
else
  echo "SKIP: checker not found at $CHECKER"
fi

echo
echo "ALL CHECKS PASSED"
