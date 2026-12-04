/** Hidden real-app play-start measurement. Run under gs-electron-lock:
 * bun engine/crates/gs-audio/tools/play-start.ts <wav> <outside-repo.json> [runs]
 * App and native addons must already be built. Uses the corpus Node bridge
 * because Bun cannot host Playwright's Electron inspector driver.
 * Measures scheduled device presentation, not acoustic loopback.
 * GS_AUDIO_START_WAIT_MS (default 250) is the paused time between the seek
 * and Play; 0 measures seek-then-Play with no time for paused preparation.
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { launchLegacyApp } from '../../../corpus/src/app';

const [file, output, count = '30'] = process.argv.slice(2);
if (!file || !output) throw new Error('wav and outside-repository output required');
// Use the packaged copy so the harness also works after build-target cleanup.
// The Electron app and its native bridge ship from main; point GS_V1_REF at a v1 checkout (default /tmp/gs-ref-v1.2.0).
process.env.GOSTUDIO_GS_BRIDGE ??= resolve(process.env.GS_V1_REF ?? '/tmp/gs-ref-v1.2.0', 'apps/desktop/native/gs_bridge.node');
const waitMs = Number(process.env.GS_AUDIO_START_WAIT_MS ?? 250);
const result: Record<string, unknown> = { method: 'GS.play → scheduled program sample at device output; no acoustic loopback', seekToPlayMs: waitMs };
const modes = process.env.GS_AUDIO_START_MODE === 'today' ? [false] : process.env.GS_AUDIO_START_MODE === 'native' ? [true] : [false, true];
for (const native of modes) {
  process.env.GOSTUDIO_NEW_ENGINE = native ? '1' : '0';
  const session = await launchLegacyApp();
  console.error(`A6 measurement: ${native ? 'native' : 'today'} launched`);
  try {
    const page = {
      evaluate: session.evaluate,
      waitForFunction: session.waitFor,
      waitForTimeout: (ms: number) => Bun.sleep(ms),
    };
    await page.evaluate(() => {
      const GS = (window as any).GS;
      GS.replaceProject(GS.mkProject({ name: 'A6 start measurement', w: 160, h: 90, fps: 30, dur: 10 }));
      GS.loop = false;
      const original = AudioBufferSourceNode.prototype.start;
      (window as any).__a6starts = [];
      AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof original>) {
        const ctx = this.context as AudioContext;
        const called = performance.now();
        const when = Math.max(args[0] ?? 0, ctx.currentTime);
        const stamp = ctx.getOutputTimestamp();
        (window as any).__a6starts.push({ called, when, stamp, baseLatency: ctx.baseLatency, outputLatency: ctx.outputLatency });
        return original.apply(this, args);
      };
    });
    await page.evaluate(() => {
      const input = document.createElement('input');
      input.type = 'file'; input.id = 'a6-media'; input.style.display = 'none';
      document.body.appendChild(input);
    });
    await session.setInputFiles('#a6-media', [file]);
    await page.evaluate(async () => {
      const GS = (window as any).GS;
      const input = document.getElementById('a6-media') as HTMLInputElement;
      const asset = await GS.assets.add(input.files![0], { newAsset: true, silent: true });
      const layer = GS.mkLayer('audio', { from: 0, dur: 10, d: { asset: asset.id, gain: 1, trim: 0, fadeIn: 0, fadeOut: 0 } }, GS.proj);
      GS.proj.layers.push(layer);
      GS.touch();
      GS.bus.emit('layers'); GS.bus.emit('project');
      GS.invalidate();
    });
    if (native) {
      await page.waitForFunction(() => (window as any).GS.EngineConnection.status().driving);
      await page.waitForFunction(() => Boolean((window as any).GS.EngineConnection.status().hostOffsetUs));
    } else {
      await page.waitForFunction(() => [...(window as any).GS.assets.map.values()].some((a: any) => a.audioBuffer));
    }
    // First play opens/resumes the device; subsequent measured runs are warm.
    await page.evaluate(() => (window as any).GS.play());
    await page.waitForTimeout(300);
    await page.evaluate(() => (window as any).GS.pause());
    const samples = [];
    for (let run = 0; run < Number(count); run++) {
      const target = run % 2 === 0 ? 0 : 3;
      if (waitMs > 0) {
        await page.evaluate(t => { const GS = (window as any).GS; GS.pause(); GS.setTime(t); }, target);
        await page.waitForTimeout(waitMs);
      }
      const sample = await page.evaluate(async ({ native, target, inline }) => {
        const GS = (window as any).GS;
        const starts = (window as any).__a6starts as any[];
        starts.length = 0;
        const oldEpoch = GS.EngineConnection?.status().clock?.epoch;
        // Seek and Play in the same task: no paused preparation time.
        if (inline) { GS.pause(); GS.setTime(target); }
        const requested = performance.now();
        GS.play();
        const deadline = requested + 5000;
        for (;;) {
          if (performance.now() > deadline) throw new Error('play-start timed out');
          if (native) {
            const s = GS.EngineConnection.status();
            const clock = s.clock;
            if (clock && clock.epoch !== oldEpoch && clock.state === 'playing') {
              const firstUs = clock.hostTime - (clock.mediaTime / 705600000 - target) * 1e6;
              return { target, presenterEpoch: clock.epoch, requestedHostUs: requested * 1000 + s.hostOffsetUs, outputMs: (firstUs - s.hostOffsetUs) / 1000 - requested,
                observedMs: performance.now() - requested, offsetErrorUs: s.hostOffsetErrorUs,
                outputLatencyUs: clock.outputLatencyUs, sampleRate: clock.sampleRate };
            }
          } else if (starts.length) {
            const first = starts[0];
            if (!first.stamp.performanceTime || !first.stamp.contextTime) throw new Error('WebAudio output timestamp unavailable');
            return { target, outputMs: first.stamp.performanceTime + (first.when - first.stamp.contextTime) * 1000 - requested,
              observedMs: first.called - requested, baseLatency: first.baseLatency, outputLatency: first.outputLatency };
          }
          await new Promise(r => setTimeout(r, 1));
        }
      }, { native, target, inline: waitMs === 0 });
      await page.evaluate(() => (window as any).GS.pause());
      if (native) {
        // The presenter and audio have independent epoch counters. Match
        // this request on the shared host clock, after the 33 ms status poll.
        const deadline = performance.now() + 1000;
        for (;;) {
          const timing = await session.evaluateMain(async () => {
            const report = await (globalThis as any).__gostudioNativeEngine.engine.report('interactive');
            return (Object.values(report.presenter.audio)[0] as any)?.startTiming;
          });
          if (timing && timing.requestedUs >= sample.requestedHostUs) {
            Object.assign(sample, { timing });
            break;
          }
          if (performance.now() >= deadline) throw new Error('first-buffer timing missing');
          await Bun.sleep(10);
        }
      }
      samples.push(sample);
    }
    const audio = native ? await session.evaluateMain(async () => {
      const report = await (globalThis as any).__gostudioNativeEngine.engine.report('interactive');
      return { hostClockRuns: report.presenter.hostClockRuns, audio: Object.values(report.presenter.audio) };
    }) : null;
    if (audio && (audio.hostClockRuns !== 0 || !audio.audio.length || audio.audio.some((a: any) => a.error || a.problems.length))) {
      throw new Error(`native device-clock validation failed: ${JSON.stringify(audio)}`);
    }
    const sorted = samples.map(s => s.outputMs).sort((a, b) => a - b);
    const p = (q: number) => sorted[Math.ceil(sorted.length * q) - 1];
    result[native ? 'native' : 'today'] = { samples, n: samples.length, p50: p(.5), p95: p(.95), p99: p(.99), min: sorted[0], max: sorted.at(-1), pageErrors: session.pageErrors, audio };
    await writeFile(output, JSON.stringify(result, null, 2));
  } catch (error) {
    result.failure = { error: String(error), status: await session.evaluate(() => ({
      engine: (window as any).GS.EngineConnection?.status(),
      enabled: (window as any).GS.EngineDoc?.enabled,
      engineDocument: (window as any).GS.EngineDoc?.status?.(),
    })).catch(String), pageErrors: session.pageErrors, consoleErrors: session.consoleErrors };
    await writeFile(output, JSON.stringify(result, null, 2));
    throw error;
  } finally { await session.close(); }
}
console.log(JSON.stringify(result, null, 2));
