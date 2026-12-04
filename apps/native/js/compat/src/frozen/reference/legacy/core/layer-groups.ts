// @ts-nocheck: verbatim reference source (scripts/freeze-reference.ts)
import { is3DLayer, world3D, local3D, perspectiveAmount, CHANNELS_3D } from './space-3d';
import type { PMRegistry } from '../registry';
import { preserveWorldPose, worldPoseValues,worldAim3D,preserveWorldAim,aimProperties3D,aimValues3D } from './parenting';
import { isModelGroup } from '../../core/scene3d/layers';
import { modelGroupBounds } from '../../core/scene3d/service';
import { adoptTemporalEase, segmentControlPoints } from '../../core/anim/temporal-ease';

const plain2DTypes = new Set(['shape', 'solid', 'text', 'image', 'video', 'precomp']);
const hasVisualStyle = (layer: any): boolean => !!(layer.fx?.length || layer.masks?.length
  || layer.matteSource || layer.transitionIn || layer.transitionOut
  || typeof layer.blend === 'object' || layer.blend && layer.blend !== 'normal'
  || typeof layer.mblur === 'object' || layer.mblur === true);
const constantProperty = (prop: any, value: any): boolean => {
  if (!prop || typeof prop !== 'object') return prop === value;
  if (prop.expr) return false;
  return prop.kf?.length ? prop.kf.every((key: any) => key.v === value
    && (typeof value !== 'number' || (key.inInterp !== 'bezier' || !key.inEase?.speed)
      && (key.outInterp !== 'bezier' || !key.outEase?.speed))) : prop.v === value;
};

const boundedOpacity = (prop: any): boolean => {
  const bounded = (value: any) => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100;
  if (prop.expr) return false;
  if (!prop.kf?.length) return bounded(prop.v);
  // Inspect copies: rejecting an operation must not migrate saved keyframes.
  const keys = adoptTemporalEase(prop.kf.map((key: any) => ({ ...key })));
  if (keys.some((key: any) => !bounded(key.v) || key.spring)) return false;
  return keys.every((key: any, index: number) => {
    if (!index) return true;
    const previous: any = keys[index - 1];
    if (previous.outInterp === 'hold' || key.inInterp === 'hold') return true;
    const curve = segmentControlPoints(previous, key);
    return bounded(curve.p1.v) && bounded(curve.p2.v);
  });
};

const nativeArrayFind = Array.prototype.find;
// Custom find methods can retain their predicate. Keep its current binding
// alive, including the result assigned after the method returns.
function customTransformParent(layers: any[], find: typeof nativeArrayFind, current: any): any {
  current = Reflect.apply(find,layers,[(item: any) => item.id === current.parent]);
  return current;
}
function transformParent(layers: any[], current: any): any {
  const find = layers.find;
  if (find !== nativeArrayFind) return customTransformParent(layers,find,current);
  // Match native find's length snapshot and live property reads, without
  // allocating a predicate and its captured loop binding for every parent.
  const size = +layers.length;
  if (size <= 0xffffffff) {
    for (let index = 0, length = size > 0 ? size >>> 0 : 0; index < length; index++) {
      const item = layers[index];
      if (item.id === current.parent) return item;
    }
    return;
  }
  // Native find also supports array-like receivers with longer lengths.
  const length = size > 0 ? size < 9007199254740991 ? size - size % 1 : 9007199254740991 : 0;
  for (let index = 0; index < length; index++) {
    const item = layers[index];
    if (item.id === current.parent) return item;
  }
}

/** Membership supplies a transform space without changing parent links or layer time. */
export function groupAncestors(layer: any, layers: any[], byId?: Map<string, any>): any[] {
  if (!layer?.group) return [];
  const result: any[] = [], seen = new Set([layer.id]);
  let id = layer.group;
  while (id && !seen.has(id)) {
    seen.add(id);
    const group = byId ? byId.get(id) : layers.find(item => item.id === id && item.type === 'group');
    if (!group || group.type !== 'group') break;
    result.push(group); id = group.group;
  }
  return result;
}

export function installLayerGroups(GS: PMRegistry): void {
  let indexes = new WeakMap<any[], { version: number; length: number; byId: Map<string, any>; ancestors: Map<any, any[]>; spans: Map<string, any> }>();
  const indexFor = (layers: any[]) => {
    const version = GS.animVersion?.() ?? -1;
    let index = indexes.get(layers);
    if (!index || index.version !== version || index.length !== layers.length || version === -1) {
      index = { version, length: layers.length, byId: new Map(layers.map(layer => [layer.id, layer])), ancestors: new Map(), spans: new Map() };
      indexes.set(layers, index);
    }
    return index;
  };
  const ancestors = (layer: any, layers: any[]): any[] => {
    if (!layer?.group) return [];
    const index = indexFor(layers);
    let result = index.ancestors.get(layer);
    if (!result) { result = groupAncestors(layer, layers, index.byId); index.ancestors.set(layer, result); }
    return result;
  };
  GS.bus?.on?.('layers', () => { indexes = new WeakMap(); });
  GS.bus?.on?.('project', () => { indexes = new WeakMap(); });
  const worldPose = (layer: any, time: number): number[] => is3DLayer(GS,layer) ? world3D(GS,layer,time) : GS.worldMatrix(layer,time);
  GS.groupBounds = (group: any, time: number) => {
    if(isModelGroup(GS,group))return modelGroupBounds(GS,group,time);
    if (!GS.worldMatrix) return null;
    const m = GS.worldMatrix(group, time), det = m[0]*m[3]-m[1]*m[2];
    if (Math.abs(det) < 1e-10) return null;
    const inv = [m[3]/det,-m[1]/det,-m[2]/det,m[0]/det,(m[2]*m[5]-m[3]*m[4])/det,(m[1]*m[4]-m[0]*m[5])/det];
    let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity,hasPoint=false;
    // Keep extrema local: a callback capturing fractional values boxes them
    // on every corner. Math extrema also preserve NaN and signed zero.
    for (const child of GS.curComp().layers) {
      if (child.type === 'group' || !ancestors(child, GS.curComp().layers).some(item => item.id === group.id) || !GS.active(child,time)) continue;
      const bounds = GS.GL?.bounds?.(child,time);
      const world = GS.worldMatrix(child,time), local = GS.mul(inv,world);
      if (bounds) {
        const left=bounds.x0,right=bounds.x1;
        for(let side=0;side<2;side++) {
          const x=side?right:left,top=bounds.y0,bottom=bounds.y1;
          for(let edge=0;edge<2;edge++) {
            const y=edge?bottom:top,px=local[0]*x+local[2]*y+local[4],py=local[1]*x+local[3]*y+local[5];
            x0=Math.min(x0,px);x1=Math.max(x1,px);y0=Math.min(y0,py);y1=Math.max(y1,py);
          }
        }
        hasPoint=true;
      } else if (child.type !== 'audio') {
        const x=local[4],y=local[5];
        x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);hasPoint=true;
      }
    }
    if (!hasPoint) return null;
    return {x0,y0,x1,y1,w:x1-x0,h:y1-y0,ax:0,ay:0};
  };
  GS.groupAncestors = (layer: any, layers = GS.curComp().layers) => ancestors(layer, layers);
  GS.transformRoots = (ids: string[]) => {
    const layers = GS.curComp().layers;
    const selected = layers.filter((layer: any) => ids.includes(layer.id) && layer.type !== 'audio' && !layer.lock && !ancestors(layer,layers).some(group => group.lock));
    const selectedIds = new Set(selected.map((layer: any) => layer.id));
    return selected.filter((layer: any) => {
      const seen = new Set<string>();
      for (let current = layer; current && !seen.has(current.id); current = transformParent(layers,current)) {
        seen.add(current.id);
        if (current !== layer && selectedIds.has(current.id) || ancestors(current,layers).some(group => selectedIds.has(group.id))) return false;
      }
      return true;
    });
  };
  GS.groupSpan = (group: any) => {
    const index = indexFor(GS.proj.layers);
    if (index.spans.has(group.id)) return index.spans.get(group.id);
    const ids = new Set(GS.expandGroups([group.id]));
    // Snapshot membership before reading times, then keep the original from
    // and end phases. Numeric getters may change other members while read.
    const children=GS.proj.layers.filter((layer:any)=>ids.has(layer.id)&&layer.type!=='group');
    let from=children.length?Infinity:0,end=children.length?-Infinity:GS.proj.dur;
    for(let i=0,length=children.length;i<length;i++)from=Math.min(from,children[i].from);
    for(let i=0,length=children.length;i<length;i++) {
      const layer=children[i];end=Math.max(end,layer.from+layer.dur);
    }
    const span = { from, dur: end - from }; index.spans.set(group.id, span); return span;
  };
  GS.expandGroups = (ids: string[]) => {
    // Single-group queries are common; larger selections otherwise rescan the
    // selected ID list for every layer and ancestor in the composition.
    if(ids.length<8)return GS.proj.layers.filter((layer:any) => ids.includes(layer.id)
      || ancestors(layer,GS.proj.layers).some(group => ids.includes(group.id))).map((layer:any)=>layer.id);
    const selected=new Set(ids);
    return GS.proj.layers.filter((layer:any) => selected.has(layer.id)
      || ancestors(layer,GS.proj.layers).some(group => selected.has(group.id))).map((layer:any)=>layer.id);
  };
  GS.normalizeGroupStack = () => {
    const layers = GS.proj.layers, ordered: any[] = [], seen = new Set<string>();
    // Keep each parent's original stack order without scanning the whole
    // composition again for every group encountered during traversal.
    const children = new Map<string | null, any[]>();
    for (const layer of layers) {
      const parent = layer.group || null;
      let members = children.get(parent);
      if (!members) children.set(parent, members = []);
      members.push(layer);
    }
    const visit = (parent: string | null) => {
      for (const layer of children.get(parent) || []) {
        if (seen.has(layer.id)) continue;
        seen.add(layer.id); ordered.push(layer);
        if (layer.type === 'group') visit(layer.id);
      }
    };
    visit(null);
    for (const layer of layers) if (!seen.has(layer.id)) { layer.group = null; ordered.push(layer); }
    GS.proj.layers = ordered;
  };
  const rebase = (layers: any[], poses: Map<string, number[]>) => {
    const done = new Set<string>();
    const visit = (layer: any) => {
      if (done.has(layer.id)) return;
      done.add(layer.id);
      const parent = layers.find(item => item.id === layer.parent);
      if (parent) visit(parent);
      if (layer.type !== 'audio') preserveWorldPose(GS,layer,poses.get(layer.id)!,GS.time);
      GS.touch();
    };
    layers.forEach(visit);
  };
  const changed = () => { GS.normalizeGroupStack(); GS.ProjectIndex?.invalidate(); GS.bus.emit('layers'); GS.invalidate(); };
  GS.groupLayers = (ids: string[], name = 'Group') => {
    const layers = GS.proj.layers;
    const selected = layers.filter((layer: any) => ids.includes(layer.id));
    if (!selected.length) throw new Error('Select layers to group');
    if (new Set(ids).size !== selected.length) throw new Error('Layer not found');
    if (selected.some((layer: any) => layer.lock || ancestors(layer, layers).some(group => group.lock))) throw new Error('Unlock layers before grouping');
    const roots = selected.filter((layer: any) => !ancestors(layer, layers).some(group => ids.includes(group.id)));
    const parent = roots[0].group || null;
    if (roots.some((layer: any) => (layer.group || null) !== parent)) throw new Error('Select layers in the same group');
    const group = GS.mkLayer('group', { name: String(name || 'Group').trim() || 'Group' });
    group.group = parent; group.collapsed = false;
    group.from = 0; group.dur = GS.proj.dur;
    // Keep selected layers in stack order and gather them at the first selected row.
    layers.splice(layers.indexOf(roots[0]), 0, group);
    roots.forEach((layer: any) => { layer.group = group.id; });
    if(isModelGroup(GS,group))group.threeD=true;
    GS.touch();
    changed();
    const bounds = GS.groupBounds(group, GS.time);
    if (bounds) {
      group.p['position.x'].v = group.p['anchor.x'].v = (bounds.x0 + bounds.x1) / 2;
      group.p['position.y'].v = group.p['anchor.y'].v = (bounds.y0 + bounds.y1) / 2;
      if(group.threeD && bounds.z0!==undefined)group.p['position.z'].v=group.p['anchor.z'].v=(bounds.z0+bounds.z1)/2;
    }
    GS.touch?.(); GS.selectLayers(group.id); return group;
  };
  GS.ungroupLayers = (ids: string[]) => {
    const groups = GS.proj.layers.filter((layer: any) => ids.includes(layer.id) && layer.type === 'group');
    if (!groups.length) throw new Error('Select a group to ungroup');
    if (groups.some((group: any) => group.lock || ancestors(group, GS.proj.layers).some(parent => parent.lock))) throw new Error('Unlock the group first');
    if (GS.proj.layers.some((layer: any) => layer.lock && ancestors(layer,GS.proj.layers).some(group => ids.includes(group.id)))) throw new Error('Unlock the group contents before ungrouping');
    if (groups.some((group: any) => group.solo)) throw new Error('Turn off Solo before ungrouping this group.');
    const styled = groups.find(hasVisualStyle);
    if (styled) throw new Error(`Remove visual compositing from “${styled.name}” before ungrouping`);
    if (groups.some((group: any) => !constantProperty(group.on, true) && !constantProperty(group.on, false))) {
      throw new Error('Pre-compose this group to keep its animated visibility before ungrouping.');
    }
    // A shared alpha boundary cannot be distributed over overlapping children.
    // Only plain single-leaf groups can transfer opacity into an editable child.
    // Check the whole selection before changing any membership or animation.
    for (const group of groups) {
      if (constantProperty(group.p.opacity, 100) || constantProperty(group.on, false) && !group.solo) continue;
      const descendants = GS.proj.layers.filter((layer: any) => ancestors(layer, GS.proj.layers).some(parent => parent.id === group.id));
      const drawable = descendants.filter((layer: any) => layer.type !== 'group' && GS.TYPE_META[layer.type]?.visual !== false);
      if (!drawable.length) continue;
      const safe = drawable.length === 1 && plain2DTypes.has(drawable[0].type)
        && !is3DLayer(GS, group) && constantProperty(group.on, true) && !group.solo
        && descendants.every((layer: any) => !is3DLayer(GS, layer) && !hasVisualStyle(layer) && !layer.solo
          && !layer.on?.expr && !GS.allProps(layer).some(({ prop }: any) => prop.expr) && boundedOpacity(layer.p.opacity)
          && (layer.type !== 'group' || constantProperty(layer.on, true)));
      if (!safe) throw new Error('Pre-compose this group to keep its appearance, or set its opacity to 100% before ungrouping.');
    }
    const children: string[] = [];
    for (const group of groups) {
      const members = GS.proj.layers.filter((layer: any) => layer.group === group.id);
      const invisible = constantProperty(group.on, false);
      // Ungrouping animation bakes editable channel keys at composition frames.
      // Include the playhead so this operation never jumps between frames either.
      const hasAnimation = (layer: any) => [...Object.values(layer.p),...aimProperties3D(layer).map(x=>x.prop)].some((prop: any) => prop.kf.length || prop.expr);
      const changes3D = is3DLayer(GS,group) && local3D(GS,group,GS.time).some((value,index)=>Math.abs(value-[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1][index]!)>1e-8);
      const changesPose = changes3D || GS.localMatrix(group,GS.time).some((value: number,index: number) => Math.abs(value-[1,0,0,1,0,0][index]!)>1e-8) || GS.ev(group,'opacity',GS.time)!==100;
      const animated = hasAnimation(group) || changesPose && GS.proj.layers.some(hasAnimation);
      const times = animated ? [...new Set([GS.time, ...Array.from({length:Math.ceil(GS.proj.dur*GS.proj.fps)+1}, (_,i)=>i/GS.proj.fps)])].sort((a,b)=>a-b) : [];
      const samples = times.map(time => ({time, values:new Map<string,{world:number[];opacity:number;perspective:number;aim:number[]|null}>(members.filter((layer:any)=>layer.type!=='audio').map((layer:any)=>[layer.id,{world:worldPose(layer,time),aim:worldAim3D(GS,layer,time),perspective:perspectiveAmount(GS,layer,time),opacity:GS.ev(layer,'opacity',time)*GS.clamp(GS.ev(group,'opacity',time),0,100)/100}]))}));
      const poses = new Map<string,number[]>(members.filter((layer: any) => layer.type !== 'audio').map((layer: any) => [layer.id, worldPose(layer,GS.time)]));
      const aims = new Map<string,number[]|null>(members.map((layer:any)=>[layer.id,worldAim3D(GS,layer,GS.time)]));
      const perspectives = new Map(members.map((layer: any) => [layer.id, perspectiveAmount(GS,layer,GS.time)]));
      for (const layer of members) {
        layer.group = group.group || null; children.push(layer.id);
        if (invisible) layer.on = false;
        if (poses.get(layer.id)?.length === 16) {
          for (const [key,fallback] of Object.entries(CHANNELS_3D)) layer.p[key] ||= GS.P(fallback);
          layer.threeD = true;
          layer.p.perspective = GS.P(perspectives.get(layer.id));
        }
        const opacity = layer.p.opacity, factor = GS.clamp(GS.ev(group,'opacity',GS.time),0,100) / 100;
        if (opacity && factor !== 1) {
          if (opacity.expr) opacity.expr = `(${opacity.expr}) * ${factor}`;
          else { opacity.v *= factor; for (const key of opacity.kf) { key.v *= factor; if (key.inEase) key.inEase.speed *= factor; if (key.outEase) key.outEase.speed *= factor; } }
        }
      }
      GS.touch();
      if (animated) {
        const ordered: any[] = [], seen = new Set<string>();
        const visit = (layer:any) => {
          if (seen.has(layer.id)) return;
          seen.add(layer.id);
          for (let parent=GS.L(layer.parent), guard=0; parent && guard++<256; parent=GS.L(parent.parent)) {
            if (members.includes(parent)) visit(parent);
            for (const ancestor of ancestors(parent,GS.proj.layers)) if (members.includes(ancestor)) visit(ancestor);
          }
          if (layer.type!=='audio') ordered.push(layer);
        };
        members.forEach(visit);
        const channelsFor=(layer:any)=>['position.x','position.y','scale.x','scale.y','rotation','skew','opacity', ...(poses.get(layer.id)?.length===16 ? ['perspective','position.z','scale.z','rotation.x','rotation.y','orientation.x','orientation.y','orientation.z'] : [])];
        for (const layer of ordered) for (const key of channelsFor(layer)) layer.p[key]={v:layer.p[key].v,kf:[],expr:null};
        for(const layer of ordered)for(const {prop} of aimProperties3D(layer)){prop.kf=[];prop.expr=null;}
        for (const sample of samples) for (const layer of ordered) {
          const source=sample.values.get(layer.id)!;
          const values: Record<string,number>={...worldPoseValues(GS,layer,source.world,sample.time,undefined,true),opacity:source.opacity,perspective:source.perspective};
          for (const key of channelsFor(layer)) {
            const prop=layer.p[key]; let value=values[key]!;
            if ((key==='rotation' || key.startsWith('rotation.')) && prop.kf.length) value += Math.round((prop.kf[prop.kf.length-1].v-value)/360)*360;
            prop.kf.push(GS.KF(sample.time-layer.from,value,'linear')); prop.v=value;
          }
          if(source.aim){
            const aim=aimValues3D(GS,layer,source.aim,sample.time);
            for(const {key,prop} of aimProperties3D(layer)){prop.kf.push(GS.KF(sample.time-layer.from,aim[key],'linear'));prop.v=aim[key];}
          }
          GS.touch();
        }
      } else {rebase(members, poses);for(const layer of members)preserveWorldAim(GS,layer,aims.get(layer.id) || null,GS.time);}
      // Outside layers can use this group as a transform parent. Keep that
      // coordinate space and its keys while removing the grouping boundary.
      if (GS.proj.layers.some((layer: any) => layer.parent === group.id)) {
        group.type = 'null'; group.solo = false;
      } else GS.proj.layers = GS.proj.layers.filter((layer: any) => layer.id !== group.id);
    }
    changed(); GS.selectLayers(children.filter(id => GS.L(id))); return { ids: children };
  };
  GS.moveToGroup = (ids: string[], target: string | null) => {
    const group = target ? GS.L(target) : null;
    if (target && (!group || group.type !== 'group')) throw new Error('Group not found');
    const selected = GS.proj.layers.filter((layer: any) => ids.includes(layer.id));
    if (!selected.length || new Set(ids).size !== selected.length) throw new Error('Layer not found');
    if (group?.lock || group && ancestors(group, GS.proj.layers).some(parent => parent.lock) || selected.some((layer: any) => layer.lock || ancestors(layer, GS.proj.layers).some(parent => parent.lock))) throw new Error('Unlock layers before moving');
    if (group && (ids.includes(group.id) || ancestors(group, GS.proj.layers).some(item => ids.includes(item.id)))) throw new Error('Grouping would create a cycle');
    const roots = selected.filter((layer: any) => !ancestors(layer, GS.proj.layers).some(item => ids.includes(item.id)));
    const poses = new Map<string,number[]>(roots.filter((layer: any) => layer.type !== 'audio').map((layer: any) => [layer.id, worldPose(layer,GS.time)]));
    const perspectives = new Map(roots.map((layer: any) => [layer.id, perspectiveAmount(GS,layer,GS.time)]));
    const aims = new Map<string,number[]|null>(roots.map((layer:any)=>[layer.id,worldAim3D(GS,layer,GS.time)]));
    roots.forEach((layer: any) => { layer.group = group?.id || null; });
    GS.touch(); rebase(roots, poses);
    for(const layer of roots)preserveWorldAim(GS,layer,aims.get(layer.id) || null,GS.time);
    for (const layer of roots) if (layer.threeD && !ancestors(layer,GS.proj.layers).some(group => group.threeD)) layer.p.perspective = GS.P(perspectives.get(layer.id));
    changed(); return { ids: selected.map((layer: any) => layer.id), group: target };
  };
}
