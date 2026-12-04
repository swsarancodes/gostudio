// @ts-nocheck: verbatim reference source (scripts/freeze-reference.ts)
import { temporalKeys } from './temporal-bridge';
import { layerPropertyChannels } from './project-index';
/* Ported from js/core/selection.js — behavior-preserving. */
import type { PMRegistry } from '../registry';

export function install(GS: PMRegistry): void {
GS.projGeneration = Number.isSafeInteger(GS.projGeneration) ? GS.projGeneration : 0;

function keyframes(project: any) {
  const out: any[] = [];
  const projects = [project];
  const seen = new Set<any>();
  while (projects.length) {
    const comp: any = projects.shift();
    if (!comp || seen.has(comp)) continue;
    seen.add(comp);
    for (const layer of comp.layers || []) {
      const props = layerPropertyChannels(GS, layer);
      for (const prop of props) for (const key of temporalKeys(prop?.kf || [])) if (typeof key?.i === 'string') out.push(key);
    }
    projects.push(...Object.values(comp.comps || {}) as any[]);
  }
  return out;
}

function stringIds(values: any) {
  const seen = new Set<any>();
  return (Array.isArray(values) ? values : []).filter((id: any) => {
    if (typeof id !== 'string' || !id || seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}

GS.resolveSelectedKeys = () => {
  const ids = stringIds(GS.sel?.keys);
  if (!ids.length || !GS.proj) return [];
  if (GS.ProjectIndex) return ids.map((id: any) => GS.ProjectIndex.keyframe(id)).filter(Boolean);
  const byId = new Map(keyframes(GS.proj).map(key => [key.i, key]));
  return ids.map((id: any) => byId.get(id)).filter(Boolean);
};

GS.replaceProject = (next: any, opts: any = {}) => {
  const selection = opts.selection || GS.sel || {};
  GS.proj = next;
  GS.projGeneration++;
  GS.ProjectIndex?.invalidate();

  const layerIds = new Set((next?.layers || []).map((layer: any) => layer.id));
  GS.sel.layers = stringIds(selection.layers).filter((id: any) => layerIds.has(id));
  GS.sel.keys = stringIds(selection.keys);
  const liveKeyIds = new Set(keyframes(next).map(key => key.i));
  GS.sel.keys = GS.sel.keys.filter((id: any) => liveKeyIds.has(id));
  if (opts.selection) GS.sel.chan = typeof selection.chan === 'string' ? selection.chan : null;

  const duration = Number.isFinite(Number(next?.dur)) ? Math.max(0, Number(next.dur)) : 0;
  const time = Number(GS.time);
  GS.time = Math.max(0, Math.min(duration, Number.isFinite(time) ? time : 0));
  GS.exprCache?.clear();
  GS.touch();
  GS.rasterClear?.();
  GS.bus.emit('layers'); GS.bus.emit('sel'); GS.bus.emit('assets'); GS.bus.emit('project');
  GS.invalidate();
  return next;
};
}
