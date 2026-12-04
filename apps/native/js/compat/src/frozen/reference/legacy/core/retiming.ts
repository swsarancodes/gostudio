// @ts-nocheck: verbatim reference source (scripts/freeze-reference.ts)
import { evaluatedValue, isProperty, resolveContent } from './content-properties';
import { inspectorService, timelineService } from './services';

const integrals=new WeakMap<object,{version:number;step:number;sums:number[]}>();

/** One source-time mapping for playback, seeking, nested comps and export. */
export function sourceTime(GS: any, layer: any, time: number): number {
  const d=resolveContent(GS,layer,time), local=time-layer.from;
  if (d.timeRemap && isProperty(layer.d.sourceTime)) return Number(GS.evP(layer,layer.d.sourceTime,time,'c.sourceTime')) || 0;
  const speed=layer.d.speed;
  if (!isProperty(speed) || (!speed.kf.length && !speed.expr)) return local*Number(d.speed ?? 1)+Number(d.trim || 0);
  // Integrate a varying playback rate; changing a rate must not move all elapsed time.
  const end=Math.max(0,local),step=1/(Math.max(30,GS.proj.fps)*2),version=GS.animVersion();
  let cached=integrals.get(speed);if(!cached||cached.version!==version||cached.step!==step){cached={version,step,sums:[0]};integrals.set(speed,cached);}
  const full=Math.floor(end/step);for(let i=cached.sums.length-1;i<full;i++)cached.sums.push(cached.sums[i]!+Number(evaluatedValue(GS,layer,speed,layer.from+(i+.5)*step,'c.speed'))*step);
  const remainder=end-full*step;
  return cached.sums[full]!+Number(evaluatedValue(GS,layer,speed,layer.from+full*step+remainder/2,'c.speed'))*remainder+Number(d.trim||0);
}

export function enableTimeRemap(GS: any, layer: any, mode: 'remap'|'freeze'|'reverse' = 'remap'): void {
  const start=sourceTime(GS,layer,layer.from), end=sourceTime(GS,layer,layer.from+Math.max(0,layer.dur-1/GS.proj.fps)), current=sourceTime(GS,layer,GS.time);
  const frame=1/GS.proj.fps;
  GS.Edit.mutate(mode==='freeze'?'Freeze frame':mode==='reverse'?'Reverse time':'Enable time remapping',()=>{
    layer.d.timeRemap=GS.P(true); layer.d.sourceTime=GS.P(mode==='freeze'?current:start);
    if(mode!=='freeze') {
      GS.setKeyOn(layer.d.sourceTime,0,mode==='reverse'?end:start,'linear',GS.proj.fps);
      GS.setKeyOn(layer.d.sourceTime,Math.max(frame,layer.dur-frame),mode==='reverse'?start:end,'linear',GS.proj.fps);
    } else { const key=GS.setKeyOn(layer.d.sourceTime,GS.time-layer.from,current,'linear',GS.proj.fps);key.hold=true; }
    GS.touch();
  },{origin:'inspector'});
  timelineService(GS)?.reveal(layer,['c.sourceTime']); inspectorService(GS)?.refresh(); GS.invalidate();
}
