#!/bin/bash
# Wraps a built gostudio-native binary in a dev goStudio.app so AppKit reads
# the bundle's name and AccentColor (goStudio orange) the way a release does.
#   apps/native/scripts/bundle-dev.sh <binary> <out-dir>   → <out-dir>/goStudio.app
set -euo pipefail
binary=$1
out=$2
here=$(cd "$(dirname "$0")/../bundle" && pwd)
app="$out/goStudio.app"
rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$here/Info.plist" "$app/Contents/Info.plist"
# Not the released product: it runs only on a profile it is given and never
# on the product's own (main.rs `profile_refusal`). A bare start (macOS
# reopening it, an activation by bundle id) exits before opening anything.
/usr/libexec/PlistBuddy -c "Add :PMRequireProfile bool true" "$app/Contents/Info.plist"
/usr/libexec/PlistBuddy -c "Add :LSEnvironment dict" "$app/Contents/Info.plist" 2>/dev/null || true
/usr/libexec/PlistBuddy -c "Add :LSEnvironment:GS_NATIVE_REQUIRE_PROFILE string 1" "$app/Contents/Info.plist"
cp "$binary" "$app/Contents/MacOS/gostudio-native"
# Agent notifications play this as their own sound (S114).
cp "$here/little-victory-deep.wav" "$app/Contents/Resources/"
# The About window's notices, and the licence text of the icons it names.
cp "$here/Credits.rtf" "$app/Contents/Resources/"
cp "$here/icon.icns" "$here/document.icns" "$app/Contents/Resources/"
cp "$here/Distortion Waves License.txt" "$app/Contents/Resources/"
cp "$here/../crates/shell/icons/pierre/LICENSE" "$app/Contents/Resources/Pierre Icons License.txt"
# The app starts these by path; without the shader compiler no effect draws.
for helper in gs-glsl-compiler gs-store-helper; do
  if [ -x "$(dirname "$binary")/$helper" ]; then
    cp "$(dirname "$binary")/$helper" "$app/Contents/MacOS/"
  else
    echo "warning: $helper is missing next to $binary; effects or Store extensions won't work." >&2
    case $helper in
      gs-glsl-compiler) echo "  build it: (cd engine && cargo +1.96.1 build --locked -p gs-glsl --bin gs-glsl-compiler) with the same CARGO_TARGET_DIR and profile" >&2 ;;
      gs-store-helper) echo "  build it: (cd apps/native && cargo +1.96.1 build --locked -p gs-runtime-v8 --features macos-sandbox --bin gs-store-helper)" >&2 ;;
    esac
  fi
done
# Speech to text (Captions, Transcription): the transcribe.cpp runtime folder
# (contract.json, libtranscribe and ggml). A release ships it in
# Resources/transcribe; a dev bundle copies it from GS_TRANSCRIBE_RUNTIME.
if [ -n "${GS_TRANSCRIBE_RUNTIME:-}" ] && [ -f "$GS_TRANSCRIBE_RUNTIME/contract.json" ]; then
  mkdir -p "$app/Contents/Resources/transcribe"
  cp -c "$GS_TRANSCRIBE_RUNTIME"/contract.json "$GS_TRANSCRIBE_RUNTIME"/*.dylib "$app/Contents/Resources/transcribe/" 2>/dev/null \
    || cp "$GS_TRANSCRIBE_RUNTIME"/contract.json "$GS_TRANSCRIBE_RUNTIME"/*.dylib "$app/Contents/Resources/transcribe/"
else
  echo "warning: GS_TRANSCRIBE_RUNTIME is unset; Generate Captions will say its runtime is missing." >&2
fi
# Agent runtimes download on demand on first sign-in (`gs-agents::account`).
# Set GS_BUNDLE_AGENT_RUNTIMES=1 to pre-bundle local `codex`/`claude` binaries
# into a dev app for offline testing.
if [ "${GS_BUNDLE_AGENT_RUNTIMES:-0}" = "1" ]; then
  for name in codex claude; do
    if exe=$(command -v "$name" 2>/dev/null); then
      mkdir -p "$app/Contents/Resources/$name/bin"
      cp -cL "$exe" "$app/Contents/Resources/$name/bin/$name" 2>/dev/null \
        || cp -L "$exe" "$app/Contents/Resources/$name/bin/$name"
    else
      echo "warning: no $name on PATH; set $(echo "$name" | tr a-z A-Z)_BINARY or sign in to download on demand." >&2
    fi
  done
fi
# Review launches can hand the app environment, which LaunchServices does not
# pass from the launcher: GS_DEV_BUNDLE_ENV="GS_NATIVE_APPEARANCE=light ..."
# becomes the bundle's LSEnvironment. Unset, the bundle has none.
for pair in ${GS_DEV_BUNDLE_ENV:-}; do
  /usr/libexec/PlistBuddy -c "Add :LSEnvironment dict" "$app/Contents/Info.plist" 2>/dev/null || true
  /usr/libexec/PlistBuddy -c "Add :LSEnvironment:${pair%%=*} string ${pair#*=}" "$app/Contents/Info.plist"
done
# A linked OIDN runtime is required at launch, including in export children.
# Bundle both device backends and refuse incompatible deployment targets.
if otool -L "$binary" | grep -Fq libOpenImageDenoise; then
  : "${OIDN_DIR:?Set OIDN_DIR to a Metal-enabled OIDN install with CPU fallback}"
  python3 "$(dirname "$0")/bundle-oidn.py" "$app" --oidn-dir "$OIDN_DIR"
fi
xcrun actool "$here/Assets.xcassets" "$here/goStudio.icon" --compile "$app/Contents/Resources" \
  --platform macosx --minimum-deployment-target 14.0 --accent-color AccentColor \
  --app-icon goStudio --output-partial-info-plist "$out/assets-info.plist" >/dev/null
echo "$app"
