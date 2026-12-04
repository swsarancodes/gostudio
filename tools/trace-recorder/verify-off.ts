/** Build both modes and compare a small behaviour probe through the same hidden harness. */
import {execFileSync} from 'node:child_process';
import path from 'node:path';
const ref=path.resolve(process.argv[2]??'/tmp/gs-ref-v1.2.0');
delete process.env.ELECTRON_RUN_AS_NODE;
delete process.env.GOSTUDIO_E2E_LIVE;
const {launchApp}=await import(path.join(ref,'apps/desktop/e2e/helpers/app.trace.mjs'));
const probe=()=>{
  const GS=(window as any).GS;
  const project=GS.mkProject({name:'Synthetic off-mode fixture'});project.created=0;
  GS.replaceProject(project);GS.hist.clear();
  const trace=(window as any).__PMTrace;
  if(trace)trace.start({synthetic:true,eventScope:'synchronous-calls'});
  const output:any[]=[];
  const held=GS.proj;
  output.push(GS.hist.begin('outer')===GS.hist.begin('inner'));
  output.push(GS.hist.do('fold',()=>{GS.proj.name='folded';return 7;}));
  output.push(GS.hist.commit(),GS.hist.commit());
  output.push(GS.hist.undo(),GS.proj.name,GS.hist.redo(),GS.proj.name);
  GS.hist.begin('cancel');GS.proj.name='kept';output.push(GS.hist.cancel(),GS.proj.name);
  GS.Edit.begin('live');let ran=false;
  output.push(GS.Edit.mutate('refused',()=>{ran=true;}),ran,GS.Edit.cancel());
  const sentinel={};output.push(GS.hist.do('identity',()=>sentinel)===sentinel);
  output.push(GS.WS.mutate((w:any)=>{w.name='Synthetic off-mode workspace';},{inPlace:true}).name);
  const boom=new Error('Synthetic off-mode failure');
  try{GS.WS.mutate((w:any)=>{w.name='Partial off-mode workspace';throw boom;},{inPlace:true});}catch(error){output.push(error===boom,GS.WS.current.name);}
  if(trace){const rows=trace.finish().trim().split('\n').map((line:string)=>JSON.parse(line));if(!rows.at(-1).valid)throw new Error('Invalid enabled probe trace');}
  return {output,projectRetained:held===GS.proj,history:GS.hist.list(),tracePresent:!!(window as any).__PMTrace};
};
const results:any[]=[];
for(const flag of ['1','0']){
  const env={...process.env,GOSTUDIO_TRACE_RECORDER:flag};
  execFileSync('bun',['run','build'],{cwd:path.join(ref,'apps/desktop'),env,maxBuffer:10*1024*1024,stdio:'pipe'});
  const session=await launchApp({env:{GOSTUDIO_TRACE_RECORDER:flag}});
  try{
    await session.page.evaluate(async()=>{await (window as any).GS.Kernel.loader.builtinsReady;});
    results.push(await session.page.evaluate(probe));
  }finally{await session.close();}
}
if(!results[0].tracePresent||results[1].tracePresent)throw new Error('Instrumentation flag was not respected');
for(const result of results)delete result.tracePresent;
if(JSON.stringify(results[0])!==JSON.stringify(results[1]))throw new Error('Enabled/disabled behaviour differs');
console.log('Enabled and disabled builds: identical probe results; disabled build has no trace controller.');
