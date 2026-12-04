#!/bin/zsh
set -eu
native_root="$(cd "$(dirname "$0")/.." && pwd)"
repo_root="$(cd "$native_root/../.." && pwd)"
source "$repo_root/engine/env.sh"
export CARGO_TARGET_DIR="$HOME/Developer/gs-target"
cd "$native_root"
df -h /
python3 scripts/cargo-guard.py build -p gs-native-s2-spike -j 4
python3 scripts/cargo-guard.py test -p gs-native-s2-spike -j 4
"$CARGO_TARGET_DIR/debug/gs-native-s2-spike" --verify
