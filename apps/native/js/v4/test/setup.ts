import { nativeWire } from "../eval/native-wire";

// A plain `bun test` exercises native conformance too; never silently skip it.
if (!process.env.GS_SURFACE_WIRE || !process.env.GS_UI_KIT_WIRE) {
  const wire = nativeWire();
  process.env.GS_SURFACE_WIRE ??= wire.surface;
  process.env.GS_UI_KIT_WIRE ??= wire.kit;
}
