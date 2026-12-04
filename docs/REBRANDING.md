# Powermove → goStudio rebrand

goStudio is goML's rebrand of Powermove (AGPL-3.0-or-later). This file records
what was renamed, what still needs goML's own values, and what was left on purpose.

## Name mapping

| Old | New | Where |
| --- | --- | --- |
| Powermove (prose) | goStudio | UI copy, docs, website |
| Powermove (identifier) / `powermove` / `POWERMOVE` | `GoStudio` / `gostudio` / `GOSTUDIO` | types, packages (`@gostudio/*`), env vars, paths, MCP tool names (`mcp__gostudio__*`) |
| Aero (agent, $19.99 tier) | goStudio Agent (`GoAgent` / `goagent` / `GOAGENT`) | agent UI, cloud plans, crates `goagent-*` |
| Aerolite (agent, $9.99 tier) | goStudio Agent Lite (`GoAgentLite` / `goagentlite`) | plans, wordmark, Stripe lookup keys |
| `pm-*` / `pm_*` crates and CSS, `PM_*` env vars, `Pm*` types | `gs-*` / `gs_*`, `GS_*`, `Gs*` | Rust workspace, CSS classes, env |
| `pm` / `PM` script globals | `gs` / `GS` | agent scripting API, legacy extension API |
| `.pmv`, `PMV3` / `PMV4` magic | `.gsv`, `GSV3` / `GSV4` magic | project file format |
| `com.zellzoi.powermove*`, `com.powermove.*` | `io.goml.gostudio*` | bundle IDs |
| Iterative Computer | goML | company name, credits, legal pages |
| Brand orange `#F0580A` | goML orange `#FF8700` (logos), UI accent `#DA6D00` light / `#E47600` dark | UI accent stepped down from `#FF8700` so white labels keep 3:1 contrast |

## Placeholders goML must fill before shipping

Every value below pointed at Powermove's own infrastructure and was replaced.
Search for `REPLACE_WITH_GOML` to find them.

| Value | File |
| --- | --- |
| Cloudflare account ID | `apps/cloud/wrangler.jsonc`, `apps/admin/wrangler.jsonc`, `apps/www/wrangler.jsonc`, `apps/cloud/README.md` |
| Stripe price IDs (Agent Lite, extra usage) | `apps/cloud/wrangler.jsonc` (create with `stripe:setup`; lookup keys are now `gostudio_goagentlite_monthly` / `gostudio_goagent_monthly`) |
| Turnstile site key | `apps/cloud/wrangler.jsonc` |
| PostHog project token | `apps/native/crates/telemetry/src/lib.rs` (`PROJECT_TOKEN`) |
| Median support widget key and help-center URL | `apps/www/src/lib/links.ts`, `SUPPORT_SITE_URL` in `apps/cloud/wrangler.jsonc` |
| Sparkle EdDSA public key, Developer ID signing identity | GitHub Actions variables/secrets used by `.github/workflows/release-v2.yml` |

### Domains and links (placeholders, change if needed)

- Website: `https://goml.io` (README) and `gostudio.goml.io` (product site served by `apps/www`)
- Cloud API: `cloud.gostudio.goml.io`; admin: `admin.gostudio.goml.io`; support: `support.gostudio.goml.io`; user mail: `users.gostudio.goml.io`
- Source and releases: `github.com/goml/gostudio`
- Contact: `hello@goml.io`
- Discord, Open Collective and the sponsor section were removed. The onboarding's
  last step now offers "Visit goML" (https://goml.io) instead of "Join the Discord".

## Kept on purpose

- `LICENSE` (AGPL text) and the README credit line naming Powermove by Iterative
  Computer: the AGPL requires the original notices to stay.
- Ticket references such as `PM-310` / `PM w116` in comments: they name entries
  in the original project's tracker.
- Third-party vendored code under `apps/native/vendor/` and `engine/third_party/`
  only had goStudio-specific patch notes renamed.
- Store test data that names a real Store author handle (`zellzoi/my-ext`).
- `engine/crates/gs-text/tests/fixtures/canvas2d-corpus.json.gz`: rendering test
  input whose sample text says "Powermove"; changing it would invalidate the
  recorded glyph metrics.
- The support bot's name, Mallo.

## Screenshots and video

The README image, the website's editor images (`editor-*.png/webp`), its launch
video, poster and `assets/brand/launch.gif`, and seven of the eight in-app onboarding
cards (`shell/assets/onboarding/*.png`) were re-captured from a goStudio build. They show a demo project
("Summer Drop") built through goStudio's own agent API (`--gostudio-mcp`), and the
launch intro recorded with `gostudio-native --stage-capture`.

Kept as they were: `onboarding/home.png` and `onboarding/grain.png` (no brand on them),
and the website's `agent-lens-flare.jpg` (an effects-panel close-up, no brand).

## Launch intro

The intro's resting wordmark is the goML mark and the goStudio letters
(`shell/src/brand.rs`). The Metal "agent cursor" (`shell/src/stage/light.rs`) is the goML disc with its
G-arrow cut out, built from an analytic distance field. It flies in turned
-135°, the arrow pointing up-left like a pointer, then turns upright as it docks into
the wordmark (`CURSOR_ANGLE`, `TIP_LX` in `stage/intro.rs`).

## Building on a Mac without Xcode

The vendored Zig package was renamed to `fx_gostudio`, so its
`build.zig.zon` fingerprint was regenerated (`0xc7aa95e7621d404a`). V8 152.2.0 with the sandbox was compiled
from source per `.github/workflows/native-v8.yml`. With only the Command Line
Tools installed, Chromium's build needs build-local `xcodebuild`, `xcrun` and
`xcode-select` stand-ins that report an Xcode version and an Xcode-shaped
folder of symlinks to the Command Line Tools' SDKs. Installing Xcode removes the need for them.

## Data compatibility

Renaming the file format, app-data folders and bundle IDs means goStudio does
not read Powermove's projects, library or settings: it is a new app identity.
The "migrate from v1" importer now looks for a goStudio 1 profile, which does not exist.
