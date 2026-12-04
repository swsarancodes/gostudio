//! Web panel tokens, generated from the same resolved tokens as native controls.
use gs_design::Tokens;
use std::fmt::Write;

/// The same source-over stack the shell paints: panel tint over window tint,
/// then the shared behind-window material. WebKit lives below GPUI's window
/// tint, so omitting that first tint would expose a different panel ground.
pub fn panel_backing(t: &Tokens) -> [f64; 4] {
    let (window, window_alpha) = t.ground();
    let window_alpha = f64::from(window_alpha);
    let panel_alpha = f64::from(t.translucency.panel);
    let alpha = panel_alpha + window_alpha * (1. - panel_alpha);
    if alpha == 0. {
        return [0.; 4];
    }
    let channel = |shift: u32| {
        let panel = f64::from((t.colors.panel >> shift) & 255) / 255.;
        let window = f64::from((window >> shift) & 255) / 255.;
        (panel * panel_alpha + window * window_alpha * (1. - panel_alpha)) / alpha
    };
    [channel(16), channel(8), channel(0), alpha]
}

pub fn stylesheet(light: &Tokens, dark: &Tokens) -> String {
    let mut css = String::new();
    for (selector, t) in [(":root", light), (":root[data-gs-scheme=dark]", dark)] {
        write!(css, "{selector}{{").unwrap();
        write!(css, "--gs-ground:#{:06x};", t.colors.panel).unwrap();
        write!(css, "--gs-ground-2:#{:06x};", t.colors.panel_secondary).unwrap();
        write!(css, "--gs-window:#{:06x};", t.colors.window).unwrap();
        write!(css, "--gs-fill:#{:06x};", t.colors.fill).unwrap();
        write!(css, "--gs-fill-strong:#{:06x};", t.colors.fill_strong).unwrap();
        write!(css, "--gs-hover:#{:06x};", t.colors.hover).unwrap();
        write!(css, "--gs-hairline:#{:06x};", t.colors.hairline).unwrap();
        write!(css, "--gs-separator:#{:06x};", t.colors.separator).unwrap();
        write!(css, "--gs-text:#{:06x};", t.colors.text).unwrap();
        write!(css, "--gs-text-2:#{:06x};", t.colors.secondary).unwrap();
        write!(css, "--gs-text-3:#{:06x};", t.colors.muted).unwrap();
        write!(css, "--gs-accent:#{:06x};", t.colors.accent).unwrap();
        write!(css, "--gs-accent-text:#{:06x};", t.colors.accent_text).unwrap();
        write!(css, "--gs-accent-wash:#{:06x};", t.colors.accent_wash).unwrap();
        write!(css, "--gs-selected-fill:#{:06x};", t.colors.selected_fill).unwrap();
        write!(css, "--gs-selected-text:#{:06x};", t.colors.selected_text).unwrap();
        write!(css, "--gs-focus:#{:06x};", t.colors.focus).unwrap();
        write!(css, "--gs-danger:#{:06x};", t.colors.danger).unwrap();
        write!(css, "--gs-warning:#{:06x};", t.colors.warning).unwrap();
        write!(css, "--gs-success:#{:06x};", t.colors.success).unwrap();
        write!(css, "--gs-fs-caption:{}px;", t.typography.minimum).unwrap();
        write!(css, "--gs-fs-body:{}px;", t.typography.body).unwrap();
        write!(css, "--gs-fs-title:{}px;", t.typography.title).unwrap();
        write!(css, "--gs-fs-heading:{}px;", t.typography.heading).unwrap();
        write!(css, "--gs-r-control:{}px;", t.metrics.control_radius).unwrap();
        write!(css, "--gs-r-check:{}px;", t.radius.xs).unwrap();
        write!(css, "--gs-r-card:{}px;", t.radius.md).unwrap();
        write!(css, "--gs-r-capsule:{}px;", t.metrics.capsule_radius).unwrap();
        write!(css, "--gs-row-h:{}px;", t.metrics.row).unwrap();
        write!(css, "--gs-ctl-h:{}px;", t.metrics.control).unwrap();
        write!(css, "--gs-header-h:{}px;", t.metrics.header).unwrap();
        write!(css, "--gs-thumb-min:{}px;", t.metrics.thumbnail_min).unwrap();
        write!(css, "--gs-gap:{}px;", t.metrics.gap).unwrap();
        write!(css, "--gs-inset:{}px;", t.metrics.inset).unwrap();
        write!(css, "--gs-space-xs:{}px;", t.space.xs).unwrap();
        write!(css, "--gs-space-sm:{}px;", t.space.sm).unwrap();
        write!(css, "--gs-space-md:{}px;", t.space.md).unwrap();
        write!(css, "--gs-space-lg:{}px;", t.space.lg).unwrap();
        write!(css, "--gs-space-xl:{}px;", t.space.xl).unwrap();
        write!(css, "--gs-weight-regular:{};", t.typography.regular_weight).unwrap();
        write!(css, "--gs-weight-medium:{};", t.typography.medium_weight).unwrap();
        write!(
            css,
            "--gs-weight-semibold:{};",
            t.typography.semibold_weight
        )
        .unwrap();
        let (_, width, offset) = t.focus_ring();
        write!(
            css,
            "--gs-focus-width:{width}px;--gs-focus-offset:{offset}px;--gs-dur:{}ms;",
            if t.accessibility.reduce_motion {
                0.
            } else {
                t.motion.interaction * 1000.
            }
        )
        .unwrap();
        write!(
            css,
            "--gs-media-badge:rgb({} {} {} / {});",
            (t.colors.media_badge >> 16) & 255,
            (t.colors.media_badge >> 8) & 255,
            t.colors.media_badge & 255,
            t.metrics.media_badge_opacity
        )
        .unwrap();
        css.push_str("--gs-font:-apple-system,system-ui;--gs-font-mono:ui-monospace,'SF Mono';--gs-ease:cubic-bezier(.22,1,.36,1);");
        css.push_str("--bg-panel:var(--gs-ground);");
        css.push_str("--bg-panel-2:var(--gs-ground-2);");
        // Legacy sunken surfaces include empty meter tracks. Use the deeper
        // window tone so they remain distinct from the native panel backing.
        css.push_str("--bg-sunken:var(--gs-window);");
        css.push_str("--bg-window:var(--gs-window);");
        css.push_str("--bg-field:var(--gs-fill);");
        css.push_str("--line:var(--gs-hairline);");
        css.push_str("--tx:var(--gs-text);");
        css.push_str("--tx-2:var(--gs-text-2);");
        // The rest of v1's names extensions style with: unset, each
        // declaration using one was dropped (no hover fill, no caption size).
        css.push_str("--tx-3:var(--gs-text-3);");
        css.push_str("--bg-hover:var(--gs-hover);");
        css.push_str("--on-accent:var(--gs-selected-text);");
        css.push_str("--danger:var(--gs-danger);");
        css.push_str("--warning:var(--gs-warning);");
        css.push_str("--fs-xs:var(--gs-fs-caption);");
        css.push_str("--fs-sm:var(--gs-fs-body);");
        css.push_str("--accent:var(--gs-accent);");
        css.push_str("--f-ui:var(--gs-font);");
        css.push_str("--f-mono:var(--gs-font-mono);");
        css.push_str("--fs-md:var(--gs-fs-body);");
        css.push_str("--r-base:var(--gs-r-control);");
        css.push_str("--row-h:var(--gs-row-h);");
        css.push_str("--ctl-h:var(--gs-ctl-h);");
        css.push_str("--dur-2:var(--gs-dur);");
        css.push_str("--ease:var(--gs-ease);");
        css.push('}');
    }
    // `none` on a contribution also stops inherited host variables.
    css.push_str(":where([data-gs-style=none]){");
    let token_names: std::collections::BTreeSet<String> = css
        .split("--")
        .skip(1)
        .filter_map(|part| part.split_once(':').map(|(name, _)| name.to_owned()))
        .filter(|name| name.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
        .collect();
    for name in token_names {
        write!(css, "--{name}:initial;").unwrap();
    }
    css.push('}');
    css.push_str(include_str!("gs-native.css"));
    css
}

#[cfg(test)]
#[path = "native_style_tests.rs"]
mod tests;
