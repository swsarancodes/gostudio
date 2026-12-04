import { expect, test } from "bun:test";
import { CompatRealm, gostudio } from "../src";
import { readFontAxes } from "../src/frozen/reference/typography/font-catalog";
import { FakeHost } from "./fake-host";
test("vector factories, evaluation and content helpers retain property references", () => {
  const host = new FakeHost(),
    realm = new CompatRealm({
      id: "paths",
      generation: 1,
      host,
      initial: host.publication(),
    });
  const GS = realm.GS;
  GS.evP = (_layer: any, prop: any) => prop.v;
  const path = gostudio.makeVectorPath(GS),
    vertex = gostudio.makeVertex(GS, 3, 4);
  path.vertices.push(vertex);
  const layer = { type: "shape", d: { paths: [path], color: GS.P("#ff0000") } };
  const props = gostudio.structuredProperties(layer);
  expect(
    props.find((p) => p.key === `g.${path.id}.v.${vertex.id}.x`)!.prop,
  ).toBe(vertex.p.x);
  expect(gostudio.pathValues(GS, layer, path, 0).vertices[0]).toMatchObject({
    x: 3,
    y: 4,
  });
  expect(gostudio.resolveContent(GS, layer, 0).color).toBe("#ff0000");
  expect(layer.d.color).toBeInstanceOf(Object);
  expect(gostudio.canAnimateContent(layer, "color")).toBe(true);
});
test("time-remap helper uses structural lease, live services and host touch reentry", () => {
  const host = new FakeHost({
    id: "remap",
    name: "remap",
    w: 1920,
    h: 1080,
    fps: 30,
    layers: [
      { id: "video", type: "video", from: 0, dur: 2, d: { trim: 0, speed: 1 } },
    ],
    comps: {},
    revision: 0,
    edits: [],
  });
  const realm = new CompatRealm({
      id: "remap",
      generation: 1,
      host,
      initial: host.publication(),
    }),
    GS = realm.GS;
  GS.time = 0.5;
  GS.invalidate = () => {};
  GS.setKeyOn = (prop: any, t: number, v: any) => {
    const key = { t, v, i: GS.uid("k") };
    prop.kf.push(key);
    return key;
  };
  let refreshed = 0,
    revealed = 0;
  realm.services.register("timeline", { reveal: () => revealed++ });
  realm.services.register("inspector", { refresh: () => refreshed++ });
  gostudio.enableTimeRemap(GS, GS.L("video"), "freeze");
  expect(GS.L("video").d.sourceTime.v).toBe(0.5);
  expect(GS.L("video").d.sourceTime.kf[0].hold).toBe(true);
  expect(refreshed).toBe(1);
  expect(revealed).toBe(1);
  expect(GS.hist.canUndo()).toBe(true);
});
test("matte chains reject cycles; text unit/stagger helpers preserve graphemes", () => {
  const a = { id: "a", type: "shape", matteSource: "b" },
    b = { id: "b", type: "shape", matteSource: "a" };
  expect(gostudio.validMatteSource([a, b], a, "b")).toBe(false);
  expect(gostudio.validMatteSource([a, b], a, null)).toBe(true);
  expect(gostudio.countTextUnits([{ text: "e\u0301 👋🏽" }], "characters")).toBe(
    2,
  );
  expect(gostudio.countTextUnits([{ text: "one two" }], "words")).toBe(2);
  expect(
    gostudio.staggerLength({ duration: 0.5, stagger: 0.1 }, 3),
  ).toBeCloseTo(0.7);
});
test("font axis parser validates bounded font records without DOM", () => {
  const bytes = new Uint8Array(68),
    view = new DataView(bytes.buffer);
  view.setUint32(0, 0x10000);
  view.setUint16(4, 1);
  bytes.set(
    [..."fvar"].map((c) => c.charCodeAt(0)),
    12,
  );
  view.setUint32(20, 32);
  view.setUint32(24, 36);
  view.setUint16(32, 1);
  view.setUint16(36, 16);
  view.setUint16(40, 1);
  view.setUint16(42, 20);
  bytes.set(
    [..."wght"].map((c) => c.charCodeAt(0)),
    48,
  );
  view.setInt32(52, 100 * 65536);
  view.setInt32(56, 400 * 65536);
  view.setInt32(60, 900 * 65536);
  expect(readFontAxes(bytes.buffer)).toEqual([
    { tag: "wght", label: "Weight", min: 100, max: 900, default: 400 },
  ]);
  expect(readFontAxes(bytes.buffer.slice(0, 20))).toEqual([]);
});
test("model factories preserve tagged authored defaults, unknown fields and refreshed clone ids", () => {
  const host = new FakeHost(),
    realm = new CompatRealm({
      id: "factory",
      generation: 1,
      host,
      initial: host.publication(),
      capabilities: {
        ease: { handles: () => ({ eo: [0.33, 0], ei: [0.67, 1] }) },
      },
    });
  const GS = realm.GS,
    p = GS.mkProject({ name: "Factory" });
  expect(p).toMatchObject({
    colorDepth: 16,
    w: 1920,
    h: 1080,
    fps: 30,
    dur: 10,
    name: "Factory",
    params: {},
  });
  GS.proj = p;
  expect(GS.KF(1, 2)).toMatchObject({
    t: 1,
    v: 2,
    eo: [0.33, 0],
    ei: [0.67, 1],
    hold: false,
  });
  const layer = GS.mkLayer("shape", {
    name: "Shape",
    d: { unknown: { authored: true } },
  });
  expect(layer.d).toMatchObject({
    w: 480,
    h: 480,
    radius: 24,
    unknown: { authored: true },
  });
  layer.p["position.x"].kf.push(GS.KF(1, 42));
  GS.proj.layers.push(layer);
  const cloned = GS.cloneLayer(layer);
  expect(cloned.id).not.toBe(layer.id);
  expect(cloned.p["position.x"].kf[0].i).not.toBe(
    layer.p["position.x"].kf[0].i,
  );
  expect(cloned.d.unknown).toEqual({ authored: true });
  expect(GS.deserialize(GS.serialize())).toEqual(GS.proj);
});
test("frozen gostudio exports populate the shared compiler module table without a DOM", () => {
  const host = new FakeHost(),
    svelte = {};
  const realm = new CompatRealm({
    id: "modules",
    generation: 1,
    host,
    initial: host.publication(),
    runtimeModules: { svelte },
  });
  const runtime = realm.globals.__gostudio_runtime;
  expect(runtime.svelte).toBe(svelte);
  expect(runtime.gostudio.isProperty({ v: 1, kf: [], expr: null })).toBe(true);
  expect(runtime.gostudio.expressionDiagnostic("1 + 2")).toBeNull();
  expect(runtime.gostudio.MATTE_MODES).toContain("alpha");
  expect(typeof runtime.gostudio.mountOverlayOnBody).toBe("function");
  expect(typeof runtime.gostudio.temporalKeys).toBe("function");
});
