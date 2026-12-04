#!/bin/sh
set -eu
repo=$(CDPATH= cd "$(dirname "$0")/../../../../../.." && pwd -P)
cd "$repo/apps/native"
cargo test --locked -p gs-panel-inspector -p gs-effect-controls-wire -p gs-kernel
cargo clippy --locked -p gs-panel-inspector -p gs-effect-controls-wire --all-targets --no-deps -- -D warnings
cargo fmt -p gs-panel-inspector -p gs-effect-controls-wire --check
cargo build --locked -p gs-effect-controls-wire --bins
cd js/v4
bun install --frozen-lockfile
bunx tsc --noEmit -p panels/effect-controls/tsconfig.json
bunx prettier --check panels/effect-controls/*.ts panels/effect-controls/*.tsx panels/effect-controls/test/*.ts panels/effect-controls/test/*.tsx panels/effect-controls/tsconfig.json
bun test
