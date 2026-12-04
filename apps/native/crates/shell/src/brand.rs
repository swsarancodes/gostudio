//! Official goStudio & goStudio Agent Lite brand artwork (wordmarks in Geist Width and
//! the macOS App Icon from `bundle/goStudio.icon`), rasterised at device scale
//! with `resvg` and cached for both GPUI and AppKit surfaces.
use gpui::{prelude::*, *};
use resvg::{tiny_skia, usvg};
use std::{cell::RefCell, collections::HashMap, sync::Arc};

pub const WORDMARK_SVG: &str = include_str!("../assets/brand/wordmark.svg");
pub const GOAGENTLITE_WORDMARK_SVG: &str = include_str!("../assets/brand/goagentlite-wordmark.svg");
pub const APP_ICON_DARK_SVG: &str = include_str!("../assets/brand/app-icon-dark.svg");
pub const APP_ICON_LIGHT_SVG: &str = include_str!("../assets/brand/app-icon-light.svg");

/// Wordmark viewBox dimensions (`assets/brand/wordmark.svg`).
pub const WORDMARK_VB_W: f32 = 296.79;
pub const WORDMARK_VB_H: f32 = 115.20;
/// The goML mark inside `wordmark.svg`'s viewBox: a disc centred at
/// (38.67, 57.60), 67.36 across. The intro docks its "head" here.
pub const PLAYHEAD_HEAD_CX: f32 = 38.67;
pub const PLAYHEAD_HEAD_CY: f32 = 57.60;
pub const PLAYHEAD_HEAD_H: f32 = 67.36;

/// Just the white "goStudio" letterforms in the exact `wordmark.svg` viewBox.
const WORDMARK_TEXT_SVG: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" width="296.79" height="115.20" viewBox="0 0 296.79 115.20" fill="none">
  <path fill="#FFFFFF" d="M98.6 83.11Q95.15 83.11 92.68 82.17Q90.22 81.23 88.71 79.53Q87.21 77.83 86.62 75.61L93.13 75.16Q93.62 76.64 94.83 77.48Q96.04 78.32 98.6 78.32Q101.51 78.32 103.09 77.01Q104.67 75.71 104.67 72.94V69.59Q103.73 71.51 101.66 72.67Q99.59 73.83 97.02 73.83Q93.77 73.83 91.23 72.23Q88.69 70.62 87.26 67.74Q85.83 64.85 85.83 61.05Q85.83 57.25 87.23 54.37Q88.64 51.48 91.15 49.83Q93.67 48.18 96.93 48.18Q99.79 48.18 101.86 49.46Q103.93 50.74 104.87 52.86V48.77H111.04V72.79Q111.04 76.15 109.48 78.47Q107.93 80.79 105.14 81.95Q102.35 83.11 98.6 83.11ZM98.5 68.9Q101.32 68.9 102.99 66.8Q104.67 64.7 104.72 61Q104.77 58.54 104.01 56.79Q103.24 55.03 101.84 54.07Q100.43 53.11 98.5 53.11Q95.59 53.11 93.99 55.26Q92.39 57.4 92.39 61Q92.39 64.61 94.04 66.75Q95.69 68.9 98.5 68.9ZM128.3 75.71Q124.41 75.71 121.47 74Q118.53 72.3 116.93 69.19Q115.33 66.09 115.33 61.94Q115.33 57.75 116.93 54.66Q118.53 51.58 121.47 49.88Q124.41 48.18 128.3 48.18Q132.2 48.18 135.11 49.88Q138.02 51.58 139.62 54.66Q141.23 57.75 141.23 61.94Q141.23 66.09 139.62 69.19Q138.02 72.3 135.11 74Q132.2 75.71 128.3 75.71ZM128.3 70.57Q131.36 70.57 133.01 68.31Q134.67 66.04 134.67 61.94Q134.67 57.9 133.01 55.6Q131.36 53.31 128.3 53.31Q125.24 53.31 123.57 55.6Q121.89 57.9 121.89 61.94Q121.89 66.04 123.57 68.31Q125.24 70.57 128.3 70.57ZM159.73 75.9Q155.39 75.9 152.23 74.37Q149.07 72.84 147.27 70.11Q145.47 67.37 145.18 63.72L151.69 63.32Q151.98 65.59 152.99 67.17Q154.01 68.75 155.71 69.56Q157.41 70.38 159.83 70.38Q161.9 70.38 163.35 69.86Q164.81 69.34 165.57 68.33Q166.34 67.32 166.34 65.84Q166.34 64.51 165.7 63.45Q165.06 62.39 163.23 61.52Q161.41 60.66 157.8 59.82Q153.46 58.83 150.85 57.58Q148.23 56.32 147.05 54.42Q145.87 52.52 145.87 49.66Q145.87 46.6 147.4 44.26Q148.92 41.91 151.74 40.6Q154.55 39.3 158.5 39.3Q162.69 39.3 165.6 40.8Q168.51 42.31 170.19 44.92Q171.86 47.54 172.26 50.94L165.8 51.24Q165.55 49.31 164.64 47.88Q163.72 46.45 162.17 45.64Q160.62 44.82 158.4 44.82Q155.63 44.82 154.03 46.08Q152.43 47.34 152.43 49.41Q152.43 50.84 153.09 51.78Q153.76 52.72 155.49 53.38Q157.21 54.05 160.32 54.79Q165.01 55.77 167.77 57.3Q170.53 58.83 171.72 60.86Q172.9 62.88 172.9 65.49Q172.9 68.7 171.27 71.04Q169.64 73.39 166.68 74.64Q163.72 75.9 159.73 75.9ZM187.85 75.11Q183.9 75.11 182.05 73.29Q180.2 71.46 180.2 67.57V42.6H186.52V66.97Q186.52 68.8 187.31 69.51Q188.1 70.23 189.77 70.23H193.47V75.11ZM176.06 53.65V48.77H193.47V53.65ZM206.3 75.71Q202.3 75.71 199.96 73.07Q197.62 70.43 197.62 65.74V48.77H203.93V64.16Q203.93 67.47 205.04 69.02Q206.15 70.57 208.42 70.57Q210.99 70.57 212.39 68.87Q213.8 67.17 213.8 63.91V48.77H220.11V75.11H214.34L214.19 67.86L214.98 68.11Q214.39 71.86 212.17 73.78Q209.95 75.71 206.3 75.71ZM235.36 75.71Q232 75.71 229.56 74.03Q227.12 72.35 225.79 69.24Q224.45 66.13 224.45 61.94Q224.45 57.75 225.79 54.64Q227.12 51.53 229.59 49.85Q232.05 48.18 235.36 48.18Q238.12 48.18 240.22 49.31Q242.31 50.45 243.4 52.52V40.09H249.71V75.11H243.7L243.55 71.22Q242.46 73.34 240.29 74.52Q238.12 75.71 235.36 75.71ZM237.28 70.57Q239.26 70.57 240.61 69.59Q241.97 68.6 242.68 66.65Q243.4 64.7 243.4 61.94Q243.4 59.13 242.68 57.21Q241.97 55.28 240.61 54.29Q239.26 53.31 237.28 53.31Q234.42 53.31 232.72 55.6Q231.02 57.9 231.02 61.94Q231.02 65.89 232.72 68.23Q234.42 70.57 237.28 70.57ZM255.24 75.11V48.77H261.55V75.11ZM255.14 45.27V39.64H261.7V45.27ZM278.87 75.71Q274.97 75.71 272.04 74Q269.1 72.3 267.5 69.19Q265.9 66.09 265.9 61.94Q265.9 57.75 267.5 54.66Q269.1 51.58 272.04 49.88Q274.97 48.18 278.87 48.18Q282.77 48.18 285.68 49.88Q288.59 51.58 290.19 54.66Q291.8 57.75 291.8 61.94Q291.8 66.09 290.19 69.19Q288.59 72.3 285.68 74Q282.77 75.71 278.87 75.71ZM278.87 70.57Q281.93 70.57 283.58 68.31Q285.23 66.04 285.23 61.94Q285.23 57.9 283.58 55.6Q281.93 53.31 278.87 53.31Q275.81 53.31 274.13 55.6Q272.46 57.9 272.46 61.94Q272.46 66.04 274.13 68.31Q275.81 70.57 278.87 70.57Z"/>
</svg>"##;

/// The goML mark has no stem: an empty layer in the `wordmark.svg` viewBox,
/// kept so the intro's layer stack is unchanged.
const WORDMARK_STEM_SVG: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" width="296.79" height="115.20" viewBox="0 0 296.79 115.20" fill="none">
</svg>"##;

/// Just the goML mark (orange disc, white G-arrow) in the `wordmark.svg` viewBox.
const WORDMARK_HEAD_SVG: &str = r##"<svg xmlns="http://www.w3.org/2000/svg" width="296.79" height="115.20" viewBox="0 0 296.79 115.20" fill="none">
  <path fill="#FF8700" d="M4.994 57.6A33.68 33.68 0 1 0 72.354 57.6A33.68 33.68 0 1 0 4.994 57.6Z"/>
  <path fill="#FFFFFF" d="M37.327 35.573A22.027 22.027 0 1 0 43.688 78.688L64.776 57.6L45.999 38.823L39.808 45.015L48.014 53.222L31.938 53.222L31.938 61.978L48.014 61.978L39.264 70.728A13.27 13.27 0 1 1 37.327 44.33Z"/>
</svg>"##;

/// Pure white ink for brand surfaces.
pub const WHITE: u32 = 0xffffff;

/// Paper `goStudio Agent Lite` Sky Aurora palette.
pub const GOAGENTLITE_NIGHT: u32 = 0x061322;
pub const GOAGENTLITE_DEEP: u32 = 0x0c2d4d;
pub const GOAGENTLITE_CERULEAN: u32 = 0x0284c7;
pub const GOAGENTLITE_SKY: u32 = 0x38bdf8;
pub const GOAGENTLITE_LIGHT: u32 = 0x7dd3fc;
pub const GOAGENTLITE_TINT: u32 = 0xd6efff;

#[derive(Clone, Copy, PartialEq, Eq, Hash)]
pub enum Asset {
    Wordmark,
    WordmarkText,
    WordmarkStem,
    WordmarkHead,
    GoAgentLiteWordmark,
    AppIconDark,
    AppIconLight,
}

impl Asset {
    pub fn svg(self) -> &'static str {
        match self {
            Self::Wordmark => WORDMARK_SVG,
            Self::WordmarkText => WORDMARK_TEXT_SVG,
            Self::WordmarkStem => WORDMARK_STEM_SVG,
            Self::WordmarkHead => WORDMARK_HEAD_SVG,
            Self::GoAgentLiteWordmark => GOAGENTLITE_WORDMARK_SVG,
            Self::AppIconDark => APP_ICON_DARK_SVG,
            Self::AppIconLight => APP_ICON_LIGHT_SVG,
        }
    }
}

/// Rasterises `asset` to exact `height` points (preserving aspect ratio) at
/// `scale` device pixels per point, returning `(image, width_pt, height_pt)`.
pub fn render_image(asset: Asset, height: f32, scale: f32) -> Option<(Arc<RenderImage>, f32, f32)> {
    thread_local! {
        static CACHE: RefCell<HashMap<(Asset, u32, u32), Option<(Arc<RenderImage>, f32, f32)>>> =
            RefCell::default();
    }
    let key = (
        asset,
        (height * 10.).round() as u32,
        (scale * 100.).round() as u32,
    );
    if let Some(hit) = CACHE.with(|c| c.borrow().get(&key).cloned()) {
        return hit;
    }
    let built = (|| {
        let tree = usvg::Tree::from_str(asset.svg(), &usvg::Options::default()).ok()?;
        let size = tree.size();
        let aspect = size.width() / size.height().max(1.);
        let width_pt = height * aspect;
        let pw = (width_pt * scale).round().max(1.) as u32;
        let ph = (height * scale).round().max(1.) as u32;
        let mut pixmap = tiny_skia::Pixmap::new(pw, ph)?;
        let transform =
            tiny_skia::Transform::from_scale(pw as f32 / size.width(), ph as f32 / size.height());
        resvg::render(&tree, transform, &mut pixmap.as_mut());
        // GPUI RenderImage expects straight BGRA bytes in RgbaImage.
        let mut bgra = Vec::with_capacity(pixmap.data().len());
        for p in pixmap.pixels() {
            let c = p.demultiply();
            bgra.extend_from_slice(&[c.blue(), c.green(), c.red(), c.alpha()]);
        }
        let buffer = image::RgbaImage::from_raw(pw, ph, bgra)?;
        Some((
            Arc::new(RenderImage::new([image::Frame::new(buffer)])),
            width_pt,
            height,
        ))
    })();
    CACHE.with(|c| c.borrow_mut().insert(key, built.clone()));
    built
}

/// Official goStudio Geist Width wordmark at `height` points.
pub fn wordmark(height: f32, scale: f32) -> AnyElement {
    render_asset(Asset::Wordmark, height, scale)
}

/// Just the white "goStudio" letterforms in the wordmark's viewBox.
pub fn wordmark_text(height: f32, scale: f32) -> AnyElement {
    render_asset(Asset::WordmarkText, height, scale)
}

/// The (empty) stem layer in the wordmark's viewBox.
pub fn wordmark_stem(height: f32, scale: f32) -> AnyElement {
    render_asset(Asset::WordmarkStem, height, scale)
}

/// Just the goML mark in the wordmark's viewBox.
pub fn wordmark_head(height: f32, scale: f32) -> AnyElement {
    render_asset(Asset::WordmarkHead, height, scale)
}

fn render_asset(asset: Asset, height: f32, scale: f32) -> AnyElement {
    if let Some((image, w, h)) = render_image(asset, height, scale) {
        img(ImageSource::Render(image))
            .w(px(w))
            .h(px(h))
            .into_any_element()
    } else {
        div().into_any_element()
    }
}

/// Official goStudio Agent Lite Geist Width wordmark at `height` points.
pub fn goagentlite_wordmark(height: f32, scale: f32) -> AnyElement {
    if let Some((image, w, h)) = render_image(Asset::GoAgentLiteWordmark, height, scale) {
        img(ImageSource::Render(image))
            .w(px(w))
            .h(px(h))
            .into_any_element()
    } else {
        div().into_any_element()
    }
}

/// Official goStudio App Icon at `side` × `side` points.
pub fn app_icon(side: f32, dark: bool, scale: f32) -> AnyElement {
    let asset = if dark {
        Asset::AppIconDark
    } else {
        Asset::AppIconLight
    };
    if let Some((image, w, h)) = render_image(asset, side, scale) {
        img(ImageSource::Render(image))
            .w(px(w))
            .h(px(h))
            .into_any_element()
    } else {
        div().into_any_element()
    }
}

/// Official goStudio Agent Lite wordmark as a cached AppKit `NSImage` at
/// `height` points (1× and 2× representations), for Settings › Account cards.
pub fn goagentlite_wordmark_ns(
    height: f64,
) -> Option<(objc2::rc::Retained<objc2_app_kit::NSImage>, f64)> {
    thread_local! {
        static CACHE: RefCell<HashMap<u32, Option<(objc2::rc::Retained<objc2_app_kit::NSImage>, f64)>>> =
            RefCell::default();
    }
    let key = (height * 10.).round() as u32;
    if let Some(hit) = CACHE.with(|c| c.borrow().get(&key).cloned()) {
        return hit;
    }
    let built = (|| {
        let tree = usvg::Tree::from_str(GOAGENTLITE_WORDMARK_SVG, &usvg::Options::default()).ok()?;
        let size = tree.size();
        let width = height * (size.width() as f64 / size.height().max(1.) as f64);
        let image = crate::settings_window::svg_image(
            GOAGENTLITE_WORDMARK_SVG,
            objc2_foundation::NSSize::new(width, height),
        )?;
        Some((image, width))
    })();
    CACHE.with(|c| c.borrow_mut().insert(key, built.clone()));
    built
}
