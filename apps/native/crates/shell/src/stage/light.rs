//! The goStudio mark as a lit object over the dimmed desktop, drawn by one
//! Metal pass (`light.metal`) into GPUI textures: a warm gradient body with a
//! bright rim under an exposure that starts white-hot, a bloom that breathes
//! and the soft light it spills under it, all premultiplied over a clear
//! ground (the stage's dim is a plain veil under it). The mark is a signed
//! distance field made once from its outline, on the worker that compiles the
//! shader; nothing is made or read back per frame.
use gpui::{NativeTexture, TextureLease, Window};
use metal::*;
use std::sync::{Arc, mpsc};

/// What one frame of the mark shows (`light.metal`'s `Light`).
#[repr(C)]
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Light {
    /// Output size, device pixels.
    pub size: [f32; 2],
    /// The mark's origin, device pixels.
    pub centre: [f32; 2],
    /// Device pixels per mark unit (the outline is 112 units high).
    pub scale: f32,
    pub exposure: f32,
    pub bloom: f32,
    pub pool: f32,
    pub mark: f32,
    pub time: f32,
    pub density: f32,
    /// The mark's resting height, device pixels: the size of its light.
    pub reach: f32,
    /// The outline's softness, device pixels (the light leading the shape).
    pub soft: f32,
    /// The body's slow colour drift (0–1).
    pub iris: f32,
    /// Clockwise rotation of the mark in radians (`0` = upright goML mark;
    /// `-135°` = agent cursor, its arrow pointing up-left).
    pub angle: f32,
    pub pad: f32,
    pub domain: [f32; 4],
}

/// The field's rectangle in mark units (the outline spans about
/// −69…68 × −55…57) and its resolution.
const DOMAIN: [f32; 4] = [-96., -80., 96., 82.];
const FIELD: (usize, usize) = (1024, 864);

#[derive(Debug)]
struct Lease(#[allow(dead_code)] Arc<OutputHandle>);
#[derive(Debug)]
struct OutputHandle;
impl TextureLease for Lease {
    fn gpu_completed(&self, _: bool) {}
}

pub struct LightRenderer {
    queue: CommandQueue,
    event: Event,
    value: u64,
    pipeline: RenderPipelineState,
    field: Texture,
    /// Outputs by size, each free again once
    /// GPUI lets go of it.
    outputs: Vec<((u32, u32), Texture, Arc<OutputHandle>)>,
}
impl LightRenderer {
    /// Compiles the shader and makes the mark's field (a worker's job).
    pub fn new(device: &DeviceRef) -> Result<Self, String> {
        let library =
            device.new_library_with_source(include_str!("light.metal"), &CompileOptions::new())?;
        let d = RenderPipelineDescriptor::new();
        let vertex = library.get_function("light_vertex", None)?;
        let fragment = library.get_function("light_fragment", None)?;
        d.set_vertex_function(Some(&vertex));
        d.set_fragment_function(Some(&fragment));
        d.color_attachments()
            .object_at(0)
            .unwrap()
            .set_pixel_format(MTLPixelFormat::BGRA8Unorm);
        let pipeline = device.new_render_pipeline_state(&d)?;
        let values = mark_field(FIELD.0, FIELD.1);
        let t = TextureDescriptor::new();
        t.set_width(FIELD.0 as u64);
        t.set_height(FIELD.1 as u64);
        t.set_pixel_format(MTLPixelFormat::R32Float);
        t.set_usage(MTLTextureUsage::ShaderRead);
        t.set_storage_mode(if device.has_unified_memory() {
            MTLStorageMode::Shared
        } else {
            MTLStorageMode::Managed
        });
        let field = device.new_texture(&t);
        field.replace_region(
            MTLRegion::new_2d(0, 0, FIELD.0 as u64, FIELD.1 as u64),
            0,
            values.as_ptr().cast(),
            (FIELD.0 * 4) as u64,
        );
        Ok(Self {
            queue: device.new_command_queue(),
            event: device.new_event(),
            value: 0,
            pipeline,
            field,
            outputs: Vec::new(),
        })
    }
    /// The mark for `light` at its size; the texture is free again once
    /// GPUI lets go of it. `None` while every output is still in use.
    pub fn render(&mut self, mut light: Light) -> Option<Arc<NativeTexture>> {
        let size = (light.size[0].round() as u32, light.size[1].round() as u32);
        if size.0 == 0 || size.1 == 0 {
            return None;
        }
        let free = self
            .outputs
            .iter()
            .position(|(at, _, handle)| *at == size && Arc::strong_count(handle) == 1);
        let index = match free {
            Some(i) => i,
            None if self.outputs.iter().filter(|(at, ..)| *at == size).count() < 3 => {
                // Outputs of a size no longer drawn go first.
                if self.outputs.len() >= 6
                    && let Some(i) = self
                        .outputs
                        .iter()
                        .position(|(at, _, handle)| *at != size && Arc::strong_count(handle) == 1)
                {
                    self.outputs.remove(i);
                }
                let device = self.queue.device();
                let d = TextureDescriptor::new();
                d.set_width(u64::from(size.0));
                d.set_height(u64::from(size.1));
                d.set_pixel_format(MTLPixelFormat::BGRA8Unorm);
                d.set_usage(MTLTextureUsage::ShaderRead | MTLTextureUsage::RenderTarget);
                d.set_storage_mode(MTLStorageMode::Private);
                self.outputs
                    .push((size, device.new_texture(&d), Arc::new(OutputHandle)));
                self.outputs.len() - 1
            }
            None => return None,
        };
        light.domain = DOMAIN;
        let (_, output, handle) = &self.outputs[index];
        let cmd = self.queue.new_command_buffer();
        let pass = RenderPassDescriptor::new();
        let c = pass.color_attachments().object_at(0).unwrap();
        c.set_texture(Some(output));
        c.set_load_action(MTLLoadAction::DontCare);
        c.set_store_action(MTLStoreAction::Store);
        let encoder = cmd.new_render_command_encoder(pass);
        encoder.set_render_pipeline_state(&self.pipeline);
        encoder.set_fragment_bytes(
            0,
            std::mem::size_of::<Light>() as u64,
            (&raw const light).cast(),
        );
        encoder.set_fragment_texture(0, Some(&self.field));
        encoder.draw_primitives(MTLPrimitiveType::TriangleStrip, 0, 4);
        encoder.end_encoding();
        self.value += 1;
        cmd.encode_signal_event(&self.event, self.value);
        cmd.commit();
        NativeTexture::new(
            output.clone(),
            self.event.clone(),
            self.value,
            Arc::new(Lease(handle.clone())),
        )
        .ok()
    }
}

/// The renderer, made on a worker from the stage's first frame.
#[derive(Default)]
pub struct LightState {
    renderer: Option<LightRenderer>,
    warming: Option<mpsc::Receiver<Result<LightRenderer, String>>>,
    failed: bool,
    /// The last frames: a held picture is drawn once.
    last: Vec<(Light, Arc<NativeTexture>)>,
}
impl LightState {
    pub fn warm(&mut self, window: &Window) {
        if self.renderer.is_some() || self.warming.is_some() || self.failed {
            return;
        }
        let Some(device) = crate::wave::device(window) else {
            self.failed = true;
            return;
        };
        let (tx, rx) = mpsc::channel();
        let spawned = std::thread::Builder::new()
            .name("stage-light".into())
            .spawn(move || {
                let _ = tx.send(LightRenderer::new(&device));
            });
        match spawned {
            Ok(_) => self.warming = Some(rx),
            Err(_) => self.failed = true,
        }
    }
    /// The mark at `light`; `wait` blocks for a renderer still being made
    /// (captures); a live frame paints nothing until it is ready.
    pub fn picture(&mut self, light: Light, wait: bool) -> Option<Arc<NativeTexture>> {
        if self.renderer.is_none() {
            let rx = self.warming.as_ref()?;
            let made = if wait {
                rx.recv().ok()
            } else {
                rx.try_recv().ok()
            };
            match made {
                Some(Ok(renderer)) => self.renderer = Some(renderer),
                Some(Err(error)) => {
                    eprintln!("The stage draws no light: {error}");
                    self.failed = true;
                }
                None => return None,
            }
            self.warming = None;
        }
        if let Some((_, texture)) = self.last.iter().find(|(at, _)| *at == light) {
            return Some(texture.clone());
        }
        let texture = self.renderer.as_mut()?.render(light)?;
        if self.last.len() >= 2 {
            self.last.remove(0);
        }
        self.last.push((light, texture.clone()));
        Some(texture)
    }
}

/// The mark's signed distance (mark units, negative inside) on a grid over
/// `DOMAIN`. The goML mark from `assets/brand/wordmark.svg` is an orange disc
/// with its G-arrow cut out; it is built from exact distances to a circle, a
/// ring and the arrow's outline, joined with min/max, so the field never
/// changes faster than the distance it stands for.
pub(crate) fn mark_field(w: usize, h: usize) -> Vec<f32> {
    let [x0, y0, x1, y1] = DOMAIN.map(f64::from);
    let (ux, uy) = ((x1 - x0) / w as f64, (y1 - y0) / h as f64);
    // `wordmark.svg` units: the disc's centre and radius, the G ring's centre
    // and radii. 112 mark units span the disc.
    const CX: f64 = 38.674;
    const CY: f64 = 57.6;
    const R: f64 = 33.68;
    const RX: f64 = 37.327;
    const RI: f64 = 13.27;
    const RO: f64 = 22.027;
    let scale = 112.0 / (2. * R);
    // The arrow and the ring's lower-right end, as one outline: the ring's
    // bottom, the chevron's lower arm to the tip, the upper arm, the shaft.
    const ARROW: [(f64, f64); 11] = [
        (RX, CY + RO),
        (43.688, 78.688),
        (64.776, 57.6),
        (45.999, 38.823),
        (39.808, 45.015),
        (48.014, 53.222),
        (31.938, 53.222),
        (31.938, 61.978),
        (48.014, 61.978),
        (39.264, 70.728),
        (RX, CY + RI),
    ];
    let polygon = |x: f64, y: f64| {
        let mut d = f64::INFINITY;
        let mut inside = false;
        for i in 0..ARROW.len() {
            let (a, b) = (ARROW[i], ARROW[(i + 1) % ARROW.len()]);
            let (dx, dy) = (b.0 - a.0, b.1 - a.1);
            let t = (((x - a.0) * dx + (y - a.1) * dy) / (dx * dx + dy * dy)).clamp(0., 1.);
            d = d.min((a.0 + t * dx - x).hypot(a.1 + t * dy - y));
            if (a.1 > y) != (b.1 > y) && x < a.0 + (y - a.1) / dy * dx {
                inside = !inside;
            }
        }
        if inside { -d } else { d }
    };
    let mut field = Vec::with_capacity(w * h);
    for row in 0..h {
        for col in 0..w {
            let mx = x0 + (col as f64 + 0.5) * ux;
            let my = y0 + (row as f64 + 0.5) * uy;
            let (x, y) = (CX + mx / scale, CY + my / scale);
            let disc = (x - CX).hypot(y - CY) - R;
            // The G's ring: its left half (cut straight at 12 and 6 o'clock),
            // joined to the arrow, which carries its lower-right end.
            let ring = ((x - RX).hypot(y - CY) - (RI + RO) / 2.).abs() - (RO - RI) / 2.;
            let g = ring.max(x - RX).min(polygon(x, y));
            field.push((disc.max(-g) * scale) as f32);
        }
    }
    field
}

#[cfg(test)]
mod tests {
    #[test]
    fn the_uniforms_match_the_shaders_layout() {
        // `light.metal`'s `Light`: 16 floats (two of them padding), then a
        // float4 at 64.
        assert_eq!(std::mem::size_of::<super::Light>(), 80);
        assert_eq!(std::mem::offset_of!(super::Light, domain), 64);
    }
    #[test]
    fn the_field_is_negative_inside_the_mark_and_grows_outside() {
        let (w, h) = (256, 216);
        let field = super::mark_field(w, h);
        let at = |x: f32, y: f32| {
            let [x0, y0, x1, y1] = super::DOMAIN;
            let col = ((x - x0) / (x1 - x0) * w as f32) as usize;
            let row = ((y - y0) / (y1 - y0) * h as f32) as usize;
            field[row * w + col]
        };
        // The disc inside the G, inside; the G's ring, a hole; the corners of
        // the field, far outside.
        assert!(at(-3., -20.) < 0., "{}", at(-3., -20.));
        assert!(at(-30., 0.) > 0., "the G's ring is cut out: {}", at(-30., 0.));
        assert!(at(-90., -75.) > 30.);
        assert!(at(0., 75.) > 5., "below the disc");
        // A distance field: neighbours differ by at most a texel's width.
        let unit = 192. / w as f32;
        for row in 1..h {
            for col in 1..w {
                let d = (field[row * w + col] - field[row * w + col - 1]).abs();
                assert!(d <= unit * 1.6, "{row},{col}: {d}");
            }
        }
    }
}
#[cfg(test)]
mod gpu_cost {
    #[test]
    #[ignore = "measures the GPU; run by hand"]
    fn the_light_pass_costs_little_gpu_time() {
        let device = metal::Device::system_default().unwrap();
        let mut r = super::LightRenderer::new(&device).unwrap();
        let s = super::super::cue::CueSheet::default();
        let q = device.new_command_queue();
        let mut times = Vec::new();
        for i in 0..60 {
            let l =
                super::super::intro::light_at(2.0 + i as f64 / 60., &s, true, (3024., 1964.), 2.);
            let tex = r.render(l).unwrap();
            let started = std::time::Instant::now();
            let cmd = q.new_command_buffer();
            cmd.encode_wait_for_event(&tex.event, tex.value);
            cmd.commit();
            cmd.wait_until_completed();
            times.push(started.elapsed().as_secs_f64() * 1e3);
        }
        times.sort_by(f64::total_cmp);
        eprintln!(
            "light pass 3024x1964: p50 {:.2} ms p95 {:.2} ms max {:.2} ms",
            times[30], times[57], times[59]
        );
    }
}
