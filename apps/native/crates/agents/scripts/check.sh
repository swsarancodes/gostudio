#!/bin/sh
set -eu
# gs-agents is integrated in the shared lockfile; all checks use that lock.
cd "$(dirname "$0")/../../.."
cargo test --locked -p gs-agents
cargo clippy --locked -p gs-agents --all-targets --no-deps -- -D warnings
cargo fmt -p gs-agents --check
