#!/bin/bash
# Builds, bundles, signs, archives and writes the feeds of a goStudio V2
# release. The release workflow and a local dry run use the same steps.
# Nothing here notarizes, tags, uploads or publishes (package.py notarize and
# the workflow's publish job do, after approval).
#
#   release.sh build                 dist binaries (thin-LTO, stripped, packed .dSYM; app with
#                                    telemetry and the real goStudio Agent core, Store helper, shader compiler)
#                                    in $CARGO_TARGET_DIR/${GS_RELEASE_PROFILE:-dist}
#   release.sh app <new-folder>      <folder>/goStudio.app with Sparkle, signed; on a Developer ID
#                                    signature it must pass V1's Squirrel.Mac requirement
#   release.sh archive <app> <new-folder>   goStudio-<v>-mac-arm64.zip (both updaters) and .dmg
#   release.sh feeds <zip> <new-folder>     latest-mac.yml, beta-mac.yml (V1) and appcast.xml (V2)
#
# Inputs (environment):
#   GS_RELEASE_VERSION   x.y.z, newer than every V1 release (1.3.2 is the last)
#   GS_RELEASE_CHANNEL   cutover (default, io.goml.gostudio), preview (goStudio Preview,
#                        io.goml.gostudio.native.preview, no Sparkle) or dev (local proofs only)
#   GS_CODESIGN_IDENTITY Developer ID Application identity; or GS_RELEASE_ADHOC=1 (dev bundles only)
#   SPARKLE_DIR          verified, unpacked Sparkle archive (release-inputs.sh)
#   GS_SPARKLE_FEED      appcast URL baked into Info.plist (default: the GitHub latest release)
#   GS_SPARKLE_PUBLIC_KEY   SUPublicEDKey (base64 Ed25519 public key)
#   GS_SPARKLE_KEY_FILE  feeds only: the EdDSA private key file (never in the repo); or
#                        GS_RELEASE_EPHEMERAL_KEY=1 (dry runs): a throwaway key signs feeds that
#                        are never published, since the real key lives only in the release environment
#   GS_FFMPEG_DIR GS_TRANSCRIBE_RUNTIME   bundled media and speech runtimes
#   GS_CODEX_VENDOR GS_CLAUDE_RUNTIME     optional: agent runtimes download on demand on first sign-in
#   GS_RELEASE_REPO (default goml/gostudio), GS_RELEASE_NOTES (Markdown file)
#   GS_CARGO             the cargo command (default cargo; a shared Mac passes its slot wrapper)
#   Local proofs only: GS_RELEASE_BUNDLE_ID (a dev bundle's own io.goml.gostudio.native.dev.<name>)
#   and GS_RELEASE_PROFILE=debug (bundle debug binaries; the lane fakes need debug assertions)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
native=$(dirname "$here")
package() { python3 "$here/package.py" "$@"; }
need() { for name; do [ -n "${!name:-}" ] || { echo "release: set $name" >&2; exit 1; }; done; }
version() {
  need GS_RELEASE_VERSION
  [[ $GS_RELEASE_VERSION =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "release: version must be x.y.z" >&2; exit 1; }
  # V1's updater only moves forward: V2 must be newer than every V1 release.
  python3 -c 'import sys; v=tuple(map(int,sys.argv[1].split("."))); sys.exit(v <= (1,3,2))' "$GS_RELEASE_VERSION" \
    || { echo "release: $GS_RELEASE_VERSION is not newer than V1 1.3.2" >&2; exit 1; }
}
repo=${GS_RELEASE_REPO:-goml/gostudio}
feed=${GS_SPARKLE_FEED:-https://github.com/$repo/releases/latest/download/appcast.xml}
channel=${GS_RELEASE_CHANNEL:-cutover}

case ${1:?command} in
build)
  need CARGO_TARGET_DIR
  cd "$native"
  export GS_BUILD_COMMIT=${GS_BUILD_COMMIT:-$(git rev-parse --short=10 HEAD)}
  profile=${GS_RELEASE_PROFILE:-dist}
  cargo_profile=$profile
  [ "$profile" = debug ] && cargo_profile=dev
  export CARGO_PROFILE_RELEASE_DEBUG=line-tables-only
  # kache (RUSTC_WRAPPER) caching an executable leaves its packed .dSYM with no
  # DWARF (2.0.9's crash report could not symbolicate): libraries stay cached.
  export KACHE_CACHE_EXECUTABLES=0
  # require-core: the build fails rather than ship a stub goStudio Agent core.
  read -r -a cargo <<< "${GS_CARGO:-cargo}"
  "${cargo[@]}" +1.96.1 build --locked --profile "$cargo_profile" -p gs-native-app --features telemetry,gs-agents/require-core
  "${cargo[@]}" +1.96.1 build --locked --profile "$cargo_profile" -p gs-runtime-v8 --features macos-sandbox --bin gs-store-helper
  "${cargo[@]}" +1.96.1 build --locked --profile "$cargo_profile" -p gs-glsl --bin gs-glsl-compiler
  ;;
app)
  version
  need CARGO_TARGET_DIR GS_FFMPEG_DIR GS_TRANSCRIBE_RUNTIME
  release=${CARGO_TARGET_DIR}/${GS_RELEASE_PROFILE:-dist}
  out=${2:?new folder}
  [ -e "$out" ] && { echo "release: $out exists" >&2; exit 1; }
  mkdir -p "$out"
  app="$out/goStudio.app"
  # goStudio Preview (GS_RELEASE_CHANNEL=preview) is installed by hand: no Sparkle.
  sparkle=()
  if [ "$channel" = preview ]; then
    app="$out/goStudio Preview.app"
  else
    need SPARKLE_DIR GS_SPARKLE_PUBLIC_KEY
    sparkle=(--sparkle-framework "$SPARKLE_DIR/Sparkle.framework" --sparkle-feed "$feed" --sparkle-key "$GS_SPARKLE_PUBLIC_KEY")
  fi
  package bundle --executable "$release/gostudio-native" --destination "$app" \
    --channel "$channel" --version "$GS_RELEASE_VERSION" --build "$GS_RELEASE_VERSION" \
    ${sparkle[@]+"${sparkle[@]}"} \
    --transcribe-runtime "$GS_TRANSCRIBE_RUNTIME" \
    ${GS_CLAUDE_RUNTIME:+--claude-runtime "$GS_CLAUDE_RUNTIME"} \
    ${GS_CODEX_VENDOR:+--codex-vendor "$GS_CODEX_VENDOR"} \
    ${GS_RELEASE_BUNDLE_ID:+--bundle-id "$GS_RELEASE_BUNDLE_ID"}
  if [ "${GS_RELEASE_ADHOC:-}" = 1 ]; then
    [ "$channel" = dev ] || { echo "release: ad-hoc signing is for dev bundles only" >&2; exit 1; }
    package sign --adhoc "$app"
  else
    need GS_CODESIGN_IDENTITY
    package sign "$app"
    # The exact check Squirrel.Mac makes before it swaps V1 for this app.
    [ "$channel" = cutover ] && package continuity "$app"
  fi
  package verify-helpers "$app"
  package symbols --executable "$release/gostudio-native" --destination "$out/symbols" \
    --version "$GS_RELEASE_VERSION" --build "$GS_RELEASE_VERSION" \
    $([ "${GS_RELEASE_PROFILE:-dist}" = debug ] && echo --no-line-tables)
  echo "$app"
  ;;
archive)
  version
  app=${2:?app}; out=${3:?new folder}
  [ -e "$out" ] && { echo "release: $out exists" >&2; exit 1; }
  mkdir -p "$out"
  package transition-zip "$app" "$out/goStudio-$GS_RELEASE_VERSION-mac-arm64.zip"
  package dmg "$app" "$out/goStudio-$GS_RELEASE_VERSION-mac-arm64.dmg"
  ;;
feeds)
  version
  need SPARKLE_DIR
  zip=${2:?zip}; out=${3:?new folder}
  scratch=$(mktemp -d)
  trap 'rm -rf "$scratch"' EXIT
  unzip -p "$zip" goStudio.app/Contents/Info.plist > "$scratch/Info.plist"
  baked=$(/usr/libexec/PlistBuddy -c "Print :SUPublicEDKey" "$scratch/Info.plist")
  if [ "${GS_RELEASE_EPHEMERAL_KEY:-}" = 1 ]; then
    openssl=$(python3 -c "import importlib.util as u,sys; s=u.spec_from_file_location('p',sys.argv[1]); m=u.module_from_spec(s); s.loader.exec_module(m); print(m.openssl())" "$here/package.py")
    "$openssl" genpkey -algorithm ed25519 -outform DER -out "$scratch/key.der"
    (umask 077; tail -c 32 "$scratch/key.der" | base64 > "$scratch/key")
    GS_SPARKLE_KEY_FILE="$scratch/key"
    GS_SPARKLE_PUBLIC_KEY=$("$openssl" pkey -inform DER -in "$scratch/key.der" -pubout -outform DER | tail -c 32 | base64)
    echo "release: dry run, feeds signed with a throwaway key (the app trusts $baked)" >&2
  else
    need GS_SPARKLE_PUBLIC_KEY GS_SPARKLE_KEY_FILE
    # The key that signs must be the key the app trusts.
    [ "$baked" = "$GS_SPARKLE_PUBLIC_KEY" ] || { echo "release: the app embeds another Sparkle key" >&2; exit 1; }
  fi
  notes=()
  [ -n "${GS_RELEASE_NOTES:-}" ] && notes=(--notes "$GS_RELEASE_NOTES")
  [ -n "${GS_RELEASE_DOWNLOAD_BASE:-}" ] && notes+=(--download-base "$GS_RELEASE_DOWNLOAD_BASE")
  package feeds --zip "$zip" --destination "$out" --version "$GS_RELEASE_VERSION" \
    --build "$GS_RELEASE_VERSION" --tag "v$GS_RELEASE_VERSION" --repo "$repo" \
    --sign-update "$SPARKLE_DIR/bin/sign_update" --ed-key-file "$GS_SPARKLE_KEY_FILE" \
    --public-key "$GS_SPARKLE_PUBLIC_KEY" ${notes[@]+"${notes[@]}"}
  ;;
*) echo "release: unknown command $1" >&2; exit 1 ;;
esac
