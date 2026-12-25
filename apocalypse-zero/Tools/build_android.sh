#!/usr/bin/env bash
# Headless Android APK build. Requires Unity 6000.3.30f1 + Android Build
# Support installed; this sandbox cannot run Unity, so run it on a dev machine.
#
#   UNITY=/path/to/Unity ./Tools/build_android.sh
#
set -euo pipefail
cd "$(dirname "$0")/.."

UNITY="${UNITY:-}"
if [ -z "$UNITY" ]; then
  for candidate in \
    "/Applications/Unity/Hub/Editor/6000.3.30f1/Unity.app/Contents/MacOS/Unity" \
    "$HOME/Unity/Hub/Editor/6000.3.30f1/Editor/Unity" \
    "/opt/unity/Editor/Unity"; do
    [ -x "$candidate" ] && UNITY="$candidate" && break
  done
fi
if [ -z "$UNITY" ]; then
  echo "Unity 6000.3.30f1 not found. Set UNITY=/path/to/Unity and retry." >&2
  exit 1
fi

mkdir -p Builds
"$UNITY" -batchmode -quit -nographics \
  -projectPath "$PWD" \
  -executeMethod ApocalypseZero.Editor.SceneBuilder.BuildAndroidAPK \
  -logFile Builds/build.log

echo "APK: Builds/APOCALYPSE_ZERO.apk"
