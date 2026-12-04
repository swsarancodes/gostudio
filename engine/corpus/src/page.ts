/**
 * Renderer-side capture helpers. `installCorpusPage` is serialized into the
 * legacy app's renderer with `page.evaluate`, so it must stay self-contained:
 * no imports and no references to anything outside its own body.
 */
export function installCorpusPage(): void {
  const w = window as any;
  if (w.__corpus) return;
  const GS = w.GS;

  const toBase64 = (bytes: Uint8Array): string => {
    let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
    return btoa(out);
  };

  /** JSON-safe copy: non-finite numbers become strings, live objects become tags. */
  const plain = (value: any, depth = 0, seen = new WeakSet<object>()): any => {
    if (value === null || value === undefined) return value ?? null;
    if (typeof value === 'number') return Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : String(value);
    if (typeof value === 'string' || typeof value === 'boolean') return value;
    if (typeof value === 'function') return undefined;
    if (typeof value !== 'object') return String(value);
    if (depth > 24) return '[depth]';
    if (seen.has(value)) return '[cycle]';
    if (ArrayBuffer.isView(value)) return Array.from(value as any, (v: any) => plain(v, depth + 1, seen));
    const proto = Object.getPrototypeOf(value);
    if (!Array.isArray(value) && proto !== Object.prototype && proto !== null) {
      if (value instanceof Map) return plain(Object.fromEntries(value), depth + 1, seen);
      return `[${proto?.constructor?.name || 'object'}]`;
    }
    seen.add(value);
    let out: any;
    if (Array.isArray(value)) out = value.map(item => { const v = plain(item, depth + 1, seen); return v === undefined ? null : v; });
    else {
      out = {};
      for (const key of Object.keys(value)) { const v = plain(value[key], depth + 1, seen); if (v !== undefined) out[key] = v; }
    }
    seen.delete(value);
    return out;
  };

  const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  const isProperty = (value: any) => !!value && typeof value === 'object' && Array.isArray(value.kf) && 'v' in value;
  const helpers = () => (globalThis as any).__gostudio_runtime?.gostudio;

  /** The bundled legacy helpers (inject.ts): the app's own source, loaded beside it. */
  const legacy = () => {
    const helpers = w.__corpusLegacy;
    if (!helpers) throw new Error('The legacy helper bundle is not installed');
    return helpers;
  };
  /** `legacy/core/retiming.ts` sourceTime. */
  const sourceTime = (layer: any, time: number): number => legacy().sourceTime(GS, layer, time);

  /** `legacy/gl/raster.ts` resolvedTextContent, which the renderer does not expose on GS. */
  const resolvedTextContent = (layer: any, time: number) => {
    const d = GS.resolveContent(layer, time);
    const value = (key: string) => {
      const source = d?.[key];
      if (!source || typeof source !== 'object' || Array.isArray(source)) return Number(source) || 0;
      return Number(GS.evP(layer, source, time, 'c.' + key)) || 0;
    };
    const boxWidth = Math.max(0, value('boxWidth')), boxHeight = Math.max(0, value('boxHeight'));
    const resolved: any = { ...d, boxWidth, boxHeight, paragraph: boxWidth > 0 };
    for (const key of Object.keys(d ?? {})) {
      if (!key.startsWith('fontAxis.')) continue;
      const source = d[key];
      if (!source || typeof source !== 'object' || !Array.isArray(source.kf)) continue;
      resolved[key] = Number(GS.evP(layer, source, time, 'c.' + key));
    }
    return resolved;
  };

  /**
   * Animator and range-style state and the posed glyphs, through the bundled
   * `legacy/core/text-animation.ts`, called exactly as raster.ts
   * calls it. Glyph matrices are relative to each glyph's baseline origin.
   * raster.ts later shifts glyphs by range-font advance differences measured
   * with Canvas2D; those shifts are rasterization and are not included.
   */
  const textAnimation = (layer: any, time: number) => {
    const T = legacy();
    const d = resolvedTextContent(layer, time), layout = GS.textLayout(layer, time);
    const animation = T.textAnimationState(GS, layer, time, layout);
    const glyphs = T.animatedGlyphs(GS, layer, time, d, layout, animation);
    // The resolved style per glyph: base typography plus every key a range style sets.
    const styleKeys = new Set(['font', 'weight', 'size', 'color', 'italic', 'tracking', ...animation.styles.flatMap((range: any) => Object.keys(range.p || {}))]);
    return {
      animators: animation.animators, styles: animation.styles,
      glyphs: glyphs.map((g: any) => ({
        index: g.index, text: g.text, line: g.line, word: g.word, x: g.x, y: g.y, w: g.w,
        matrix: g.matrix, opacity: g.opacity, blur: g.blur, color: g.color, tracking: g.tracking, trackingShift: g.trackingShift ?? 0,
        style: Object.fromEntries([...styleKeys].map(key => [key, g.style?.[key] ?? null])),
      })),
    };
  };

  const layerState = (layer: any, time: number, comp: any) => {
    const channels: Record<string, any> = {};
    const errors: Record<string, string> = {};
    let props: any[] = [];
    try { props = GS.allProps(layer); } catch (error: any) { errors['*allProps'] = String(error?.message || error); }
    for (const { key, prop } of props) {
      try {
        channels[key] = plain(key in (layer.p || {}) ? GS.ev(layer, key, time) : GS.evP(layer, prop, time, key));
        const message = GS.expressionErrors.get(prop);
        if (message) errors[key] = message;
      } catch (error: any) { errors[key] = String(error?.message || error); }
    }
    const safe = (label: string, fn: () => any) => { try { return plain(fn()); } catch (error: any) { errors[`*${label}`] = String(error?.message || error); return null; } };
    const threeD = !!layer.threeD;
    const state: any = {
      id: layer.id, name: layer.name, type: layer.type, index: comp.layers.indexOf(layer),
      definition: layer.type === 'extension' ? layer.d?.definition ?? null : undefined,
      active: safe('active', () => GS.active(layer, time)),
      channels,
      layerFields: safe('layerFields', () => ({
        blend: isProperty(layer.blend) ? GS.evP(layer, layer.blend, time, 'l.blend') : layer.blend,
        mblur: isProperty(layer.mblur) ? GS.evP(layer, layer.mblur, time, 'l.mblur') : layer.mblur,
        on: isProperty(layer.on) ? GS.evP(layer, layer.on, time, 'l.on') : layer.on,
        matteMode: isProperty(layer.matteMode) ? GS.evP(layer, layer.matteMode, time, 'l.matteMode') : layer.matteMode ?? null,
        matteSource: layer.matteSource ?? null, parent: layer.parent ?? null, group: layer.group ?? null, threeD, solo: !!layer.solo,
      })),
      content: safe('content', () => GS.resolveContent(layer, time)),
      localMatrix: layer.type === 'audio' ? null : safe('localMatrix', () => GS.localMatrix(layer, time)),
      worldMatrix: layer.type === 'audio' ? null : safe('worldMatrix', () => GS.worldMatrix(layer, time)),
      worldOpacity: layer.type === 'audio' ? null : safe('worldOpacity', () => GS.worldOpacity(layer, time)),
      planeMatrix: threeD ? safe('planeMatrix', () => helpers()?.planeMatrix(GS, layer, time)) : null,
      bounds: layer.type === 'audio' ? null : safe('bounds', () => GS.GL.bounds(layer, time)),
    };
    if (layer.type === 'video' || layer.type === 'precomp' || layer.type === 'audio') state.sourceTime = safe('sourceTime', () => sourceTime(layer, time));
    if (layer.type === 'text') {
      state.textLayout = safe('textLayout', () => GS.textLayout(layer, time));
      state.textRaster = safe('textRaster', () => { const g = GS.textRasterGeometry(layer, 1, time); return { w: g?.w, h: g?.h, anchorX: g?.anchorX, anchorY: g?.anchorY, density: g?.density, selection: g?.selection }; });
      if (layer.d?.animators?.length || layer.d?.styles?.length) state.textAnimation = safe('textAnimation', () => textAnimation(layer, time));
    }
    if (layer.type === 'captions') state.captionBounds = safe('captionBounds', () => GS.captionBounds(layer, time));
    if (layer.type === 'shape' && layer.d?.paths?.length) {
      state.paths = safe('paths', () => layer.d.paths.map((path: any) => ({
        id: path.id, values: helpers()?.pathValues(GS, layer, path, time), matrix: helpers()?.groupMatrix(GS, layer, path, time),
      })));
    }
    if (Object.keys(errors).length) state.errors = errors;
    return state;
  };

  const compositionState = (comp: any, time: number, depth: number): any => {
    GS.beginEval(time);
    const layers = comp.layers.map((layer: any) => layerState(layer, time, comp));
    const nested: any[] = [];
    if (depth < 4) for (const layer of comp.layers) {
      if (layer.type !== 'precomp' || !GS.active(layer, time)) continue;
      const sub = GS.compOf?.(layer) || GS.proj.comps?.[layer.d?.comp];
      if (!sub) continue;
      const at = sourceTime(layer, time);
      GS.scope.push(sub);
      try { nested.push({ layer: layer.id, comp: layer.d.comp, time: at, state: compositionState(sub, at, depth + 1) }); }
      finally { GS.scope.pop(); GS.beginEval(time); }
    }
    return { id: comp.compId ?? comp.id, w: comp.w, h: comp.h, fps: comp.fps, time, layers, precomps: nested };
  };

  const corpus = {
    errors: [] as string[],

    async open(doc: any): Promise<{ hydrated: any }> {
      await GS.Kernel.loader.builtinsReady;
      window.dispatchEvent(new CustomEvent('gs-open-project', { detail: JSON.parse(JSON.stringify(doc)) }));
      if (GS.ProjectsScreen?.isOpen) GS.ProjectsScreen.hide();
      for (let i = 0; i < 200 && GS.proj?.id !== doc.id; i++) await sleep(25);
      if (GS.proj?.id !== doc.id) throw new Error(`Project ${doc.id} did not open`);
      await GS.projectAssetsReady;
      GS.pause();
      return { hydrated: JSON.parse(JSON.stringify(GS.proj)) };
    },

    /** Import the files chosen into `#corpus-media` through the app's asset path. */
    async importMedia(): Promise<Record<string, { id: string; kind: string; error?: string }>> {
      const input = document.getElementById('corpus-media') as HTMLInputElement;
      const out: Record<string, any> = {};
      for (const file of Array.from(input.files || [])) {
        try {
          const asset = await GS.assets.add(file, { newAsset: true, silent: true });
          out[file.name] = { id: asset.id, kind: asset.kind };
        } catch (error: any) { out[file.name] = { id: '', kind: '', error: String(error?.message || error) }; }
      }
      input.value = '';
      return out;
    },

    mediaInput(): void {
      let input = document.getElementById('corpus-media') as HTMLInputElement | null;
      if (!input) {
        input = document.createElement('input');
        input.type = 'file'; input.multiple = true; input.id = 'corpus-media';
        input.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-10px;top:-10px';
        document.body.appendChild(input);
      }
    },

    /** Replace `media:<name>` references with the ids the app assigned; returns the project to reopen. */
    rewriteMedia(map: Record<string, string>): any {
      let count = 0;
      const visit = (value: any): any => {
        if (typeof value === 'string' && value.startsWith('media:')) {
          const id = map[value.slice(6)];
          if (id) { count++; return id; }
          return value;
        }
        if (Array.isArray(value)) { for (let i = 0; i < value.length; i++) value[i] = visit(value[i]); return value; }
        if (value && typeof value === 'object') { for (const key of Object.keys(value)) value[key] = visit(value[key]); return value; }
        return value;
      };
      const project = JSON.parse(JSON.stringify(GS.proj));
      project.layers = visit(project.layers);
      project.comps = visit(project.comps);
      return { project, count };
    },

    async waitForMedia(timeoutMs = 30000): Promise<string[]> {
      const deadline = performance.now() + timeoutMs;
      const pending = () => {
        const out: string[] = [];
        if (GS.assets.loading?.size) out.push(`loading: ${[...GS.assets.loading].join(', ')}`);
        for (const [id, error] of GS.assets.errors ?? []) out.push(`error ${id}: ${error}`);
        for (const comp of [GS.proj, ...Object.values<any>(GS.proj.comps || {})]) for (const layer of comp.layers) {
          if (layer.type !== 'video') continue;
          const asset = GS.assets.get?.(layer.d.asset);
          if (!asset) out.push(`video ${layer.name}: asset ${layer.d.asset} not loaded`);
          else if (asset.el && asset.el.readyState < 2) out.push(`video ${layer.name}: readyState ${asset.el.readyState}`);
        }
        return out;
      };
      let last = pending();
      while (last.some(item => !item.startsWith('error')) && performance.now() < deadline) { await sleep(100); last = pending(); }
      await document.fonts?.ready;
      return last;
    },

    /**
     * Render a small frame until three consecutive renders agree (async shader compiles,
     * model loads, fonts). Export.busy is held as the exporter holds it, so the viewer's
     * paused-preview video sync cannot seek shared media elements under prepareFrame.
     */
    async settle(time: number, timeoutMs = 15000): Promise<{ stable: boolean; renders: number; prepareError?: string }> {
      const deadline = performance.now() + timeoutMs;
      const w = Math.max(2, Math.round(GS.proj.w / 4)), h = Math.max(2, Math.round(GS.proj.h / 4));
      let previous = '', streak = 0, renders = 0, prepareError: string | undefined;
      GS.pause();
      GS.Export.busy = true;
      try {
        while (performance.now() < deadline) {
          try { await GS.prepareFrame(time); prepareError = undefined; }
          catch (error: any) { prepareError = String(error?.message || error); }
          const pixels = GS.GL.renderToPixels(time, w, h, { opaque: true, mblur: false });
          GS.preparedVideoFrames = null;
          renders++;
          let hash = 2166136261;
          for (let i = 0; i < pixels.length; i++) hash = Math.imul(hash ^ pixels[i], 16777619);
          const key = String(hash >>> 0);
          streak = key === previous ? streak + 1 : 0;
          previous = key;
          if (streak >= 2) return { stable: true, renders, ...(prepareError ? { prepareError } : {}) };
          await sleep(120);
        }
        return { stable: false, renders, ...(prepareError ? { prepareError } : {}) };
      } finally {
        GS.preparedVideoFrames = null;
        GS.Export.busy = false;
      }
    },

    /** One sample: opaque RGBA8 (export path), optional transparent float RGBA and straight-alpha RGBA8, evaluated state. */
    async capture(args: { time: number; width: number; height: number; alpha: boolean; evaluate: boolean; blurSamples?: number[] }) {
      const { time, width, height } = args;
      const gl = GS.GL.gl;
      const shutter = GS.proj.shutter || .5;
      const quality = GS.quality;
      const out: any = { time, width, height, glErrors: [], warnings: [] };
      GS.pause();
      GS.Export.busy = true;
      try {
        GS.quality = 1;
        // The exporter stops when prepareFrame throws (for example on a composition cycle);
        // the corpus records the error and still captures what the compositor draws.
        try { await GS.prepareFrame(time); }
        catch (error: any) { out.prepareError = String(error?.message || error); }
        // GL error flags are sticky: drain what earlier renders (the viewer, the previous
        // project) left so the errors recorded below belong to this sample's renders.
        for (let i = 0, error = gl.getError(); error !== gl.NO_ERROR && i < 32; i++, error = gl.getError()) out.warnings.push(`GL error ${error} pending before the sample's renders`);
        const opaqueOptions = { mblur: true, mbSamples: 16, shutter, opaque: true, topDownOpaque: true };
        const opaque = GS.GL.renderToPixels(time, width, height, opaqueOptions);
        if (!opaque || opaque.length !== width * height * 4) throw new Error('Opaque capture returned no pixels');
        out.opaque = { options: opaqueOptions, base64: toBase64(opaque) };
        if (args.alpha) {
          const read = gl.readPixels.bind(gl);
          let floats: Float32Array | null = null;
          gl.readPixels = (...params: any[]) => {
            const result = read(...params);
            if (params[5] === gl.FLOAT && params[6] instanceof Float32Array) floats = new Float32Array(params[6]);
            return result;
          };
          const alphaOptions = { transparent: true, mblur: true, mbSamples: 20, shutter };
          let px: Uint8Array;
          try { px = GS.GL.renderToPixels(time, width, height, alphaOptions); }
          finally { gl.readPixels = read; }
          const captured = floats as Float32Array | null;
          if (!captured || captured.length !== width * height * 4) throw new Error('Transparent capture did not read float pixels');
          // Top-down rows, as the 8-bit outputs.
          const flipped = new Float32Array(captured.length), rowFloats = width * 4;
          for (let y = 0; y < height; y++) flipped.set(captured.subarray((height - 1 - y) * rowFloats, (height - y) * rowFloats), y * rowFloats);
          // Straight alpha, top-down: the exporter's alphaFrame conversion (exporter.ts).
          const straight = new Uint8Array(width * height * 4);
          for (let y = 0; y < height; y++) {
            let si = (height - 1 - y) * width * 4, di = y * width * 4;
            for (let x = 0; x < width; x++, si += 4, di += 4) {
              const a = px[si + 3]!;
              if (a === 255) { straight[di] = px[si]!; straight[di + 1] = px[si + 1]!; straight[di + 2] = px[si + 2]!; straight[di + 3] = 255; }
              else if (a === 0) { straight[di] = straight[di + 1] = straight[di + 2] = straight[di + 3] = 0; }
              else {
                straight[di] = Math.min(255, (px[si]! * 255 / a) | 0);
                straight[di + 1] = Math.min(255, (px[si + 1]! * 255 / a) | 0);
                straight[di + 2] = Math.min(255, (px[si + 2]! * 255 / a) | 0);
                straight[di + 3] = a;
              }
            }
          }
          out.alpha = { options: alphaOptions, floatBase64: toBase64(new Uint8Array(flipped.buffer)), straightBase64: toBase64(straight) };
        }
        // Transparent float renders at other motion-blur sample counts.
        for (const samples of args.blurSamples ?? []) {
          const read = gl.readPixels.bind(gl);
          let floats: Float32Array | null = null;
          gl.readPixels = (...params: any[]) => {
            const result = read(...params);
            if (params[5] === gl.FLOAT && params[6] instanceof Float32Array) floats = new Float32Array(params[6]);
            return result;
          };
          const options = { transparent: true, mblur: true, mbSamples: samples, shutter };
          try { GS.GL.renderToPixels(time, width, height, options); }
          finally { gl.readPixels = read; }
          const captured = floats as Float32Array | null;
          if (!captured || captured.length !== width * height * 4) throw new Error(`The ${samples}-sample capture did not read float pixels`);
          const flipped = new Float32Array(captured.length), rowFloats = width * 4;
          for (let y = 0; y < height; y++) flipped.set(captured.subarray((height - 1 - y) * rowFloats, (height - y) * rowFloats), y * rowFloats);
          (out.blur ??= []).push({ samples, options, floatBase64: toBase64(new Uint8Array(flipped.buffer)) });
        }
        out.glErrors = [...(GS.GL.errors?.entries?.() ?? [])].map(([key, value]: any) => `${key}: ${value}`);
        const glError = gl.getError();
        if (glError) out.glErrors.push(`gl.getError() = ${glError}`);
        if (args.evaluate) {
          const previousTime = GS.time;
          try {
            GS.time = time;
            const state = compositionState(GS.proj, time, 0);
            let scene3d = null;
            try {
              const hasScene = [GS.proj, ...Object.values<any>(GS.proj.comps || {})].some((comp: any) => comp.layers.some((l: any) => /^gostudio\.3d\.(object|light|camera)$/.test(l.d?.definition || '')));
              if (hasScene) scene3d = plain(GS.Kernel.api('gostudio.engine-corpus').scene3d.describe());
            } catch (error: any) { out.warnings.push(`scene3d.describe: ${error?.message || error}`); }
            const shaderMeta: Record<string, any> = {};
            for (const comp of [GS.proj, ...Object.values<any>(GS.proj.comps || {})]) for (const layer of comp.layers) {
              if (layer.type !== 'shader' && layer.type !== 'extension') continue;
              try { const meta = GS.UIState?.getShaderMeta?.(layer); if (meta) shaderMeta[layer.id] = plain(meta); } catch { /* no meta */ }
            }
            out.evaluated = { format: 'gostudio-corpus-eval', version: 1, time, composition: state, scene3d, shaderMeta };
          } finally { GS.time = previousTime; GS.beginEval(NaN); }
        }
      } finally {
        GS.preparedVideoFrames = null;
        GS.Export.busy = false;
        GS.quality = quality;
      }
      return out;
    },

    shaderPresets(): Record<string, string> { return { ...GS.SHADER_PRESETS }; },

    environment(): any {
      const gl = GS.GL.gl;
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        userAgent: navigator.userAgent,
        renderer: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        vendor: info ? gl.getParameter(info.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
        version: gl.getParameter(gl.VERSION),
        shadingLanguage: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
        maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE),
        floatColorBuffer: !!gl.getExtension('EXT_color_buffer_float'),
        devicePixelRatio: window.devicePixelRatio,
        appVersion: GS.version ?? null,
      };
    },
  };
  w.__corpus = corpus;
}

/**
 * The twelve pixel-hash scenarios of e2e/rendering-performance.spec.ts
 * ("shared renderer preserves pixels across grouped previews and captures"),
 * reproduced statement for statement up to the timing measurements, which are
 * not part of the corpus. Returns the raw `renderToPixels` bytes per label.
 */
export function renderingPerformanceScenarios(): { images: Record<string, string>; flatMatches: boolean; errors: string[]; glError: number } {
  const GS = (window as any).GS, GL = GS.GL, gl = GL.gl;
  GS.pause(); GS.agentFrameCapture = true;
  const project = GS.mkProject({ name: 'Render performance', w: 640, h: 360, fps: 30, dur: 3, bg: '#182439' });
  for (let i = 0; i < 180; i++) {
    const group = GS.mkLayer('group', {}, project);
    const child = GS.mkLayer('shape', {
      d: { shape: i % 2 ? 'ellipse' : 'rect', w: 40, h: 32, radius: 7, color: i % 2 ? '#ee7733' : '#44aadd' },
      p: { 'position.x': 20 + i % 18 * 35, 'position.y': 20 + Math.floor(i / 18) * 34, opacity: 65 },
    }, project);
    child.group = group.id;
    project.layers.push(group, child);
  }
  GS.proj = project; GS.touch();
  const images: Record<string, Uint8Array> = {};
  const capture = (label: string, time: number, opaque: boolean, w = 320, h = 180) => {
    images[label] = GL.renderToPixels(time, w, h, { opaque, mblur: true, mbSamples: 3 });
  };
  capture('groups', 0, true);
  const groupedPixels = images.groups!;
  const groupedLayers = project.layers;
  project.layers = project.layers.filter((layer: any) => layer.type !== 'group');
  const owners = project.layers.map((layer: any) => layer.group);
  project.layers.forEach((layer: any) => { layer.group = null; }); GS.touch();
  const flatPixels = GL.renderToPixels(0, 320, 180, { opaque: true, mblur: true, mbSamples: 3 });
  const flatMatches = groupedPixels.every((value: number, i: number) => value === flatPixels[i]);
  project.layers.forEach((layer: any, i: number) => { layer.group = owners[i]; });
  project.layers = groupedLayers; GS.touch();
  const group = project.layers[0], child = project.layers[1];
  group.p.opacity.v = 43;
  group.blend = 'screen';
  GS.animate(child, 'rotation', [{ t: 0, v: 0 }, { t: 2, v: 130 }]);
  child.mblur = true; GS.touch();
  capture('styled', .75, true);
  capture('alpha', .75, false);
  capture('resize', .25, true, 160, 90);
  capture('reverse', 0, true);
  const mask = GS.mkMask('rect', project);
  mask.p.x.v = 28; mask.p.y.v = 25; mask.p.w.v = 40; mask.p.h.v = 35;
  group.masks.push(mask); GS.touch();
  capture('mask', .75, true);
  group.solo = true; GS.touch(); capture('solo', 1, true);
  group.solo = false; group.masks = []; group.blend = 'normal'; group.p.opacity.v = 100; child.mblur = false; GS.touch();
  project.backgroundFill = { type: 'none', stops: [], angle: 0 }; GS.touch();
  capture('transparent-background', .75, false);
  group.fx.push(GS.mkEffect('blur')); GS.touch(); capture('group-effect', .75, false);
  group.fx = [];
  group.transitionIn = { type: 'crossfade', dur: .5, p: {} }; GS.touch(); capture('transition', .25, true);
  group.transitionIn = null;
  group.matteSource = project.layers[3].id; GS.touch(); capture('matte', .75, false);
  group.matteSource = null;
  const outer = GS.mkLayer('group', {}, project); outer.p.opacity.v = 70;
  group.group = outer.id; project.layers.unshift(outer); GS.touch(); capture('nested-boundary', .75, false);
  const encoded: Record<string, string> = {};
  for (const [label, bytes] of Object.entries(images)) {
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + 0x8000)));
    encoded[label] = btoa(text);
  }
  return { images: encoded, flatMatches, errors: [...GL.errors].map(String), glError: gl.getError() };
}
