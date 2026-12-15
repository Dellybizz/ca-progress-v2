import type { Editor } from '@tiptap/core';

type Metric = number | boolean | string;
type Event = { atMs: number; kind: string; data: Record<string, Metric> };
type Timing = { count: number; totalMs: number; maxMs: number };
const recorders = new WeakMap<Editor, NoteBenchmarkRecorder>();
const capacity = 2_000;

function round(value: number) { return Math.round(value * 100) / 100; }

export class NoteBenchmarkRecorder {
 private started = performance.now();
 private events: Event[] = [];
 private cursor = 0;
 private counts: Record<string, number> = {};
 private timings: Record<string, Timing> = {};
 private frameBins = [0, 0, 0, 0, 0];
 private maxFrameMs = 0;
 private lastFrame = 0;
 private latestEdits = 0;
 private pendingEdit = false;

 get editNumber(){return this.latestEdits+Number(this.pendingEdit);}
 pending(changed:boolean){this.pendingEdit=changed;}
 edit(data: Event['data']){this.pendingEdit=false;this.record('edit',{edit:++this.latestEdits,...data});}
 record(kind: string, data: Event['data'] = {}, at = performance.now()) {
  this.counts[kind] = (this.counts[kind] ?? 0) + 1;
  this.events[this.cursor++ % capacity] = { atMs: round(Math.max(0, at - this.started)), kind, data };
 }
 time(phase: string, elapsed: number) {
  const value = this.timings[phase] ?? (this.timings[phase] = { count: 0, totalMs: 0, maxMs: 0 });
  value.count++;
  value.totalMs += elapsed;
  value.maxMs = Math.max(value.maxMs, elapsed);
 }
 frame(now: number) {
  if (this.lastFrame && !document.hidden) {
   const ms = now - this.lastFrame;
   if (ms > 0) {
    this.frameBins[ms < 20 ? 0 : ms < 34 ? 1 : ms < 50 ? 2 : ms < 100 ? 3 : 4]++;
    this.maxFrameMs = Math.max(ms, this.maxFrameMs);
    if (ms >= 50) this.record('slow frame', { ms: round(ms) }, this.lastFrame);
   }
  }
  this.lastFrame = document.hidden ? 0 : now;
 }
 reset() {
  this.started = performance.now();this.events=[];this.cursor=0;this.counts={};this.timings={};
  this.frameBins=[0,0,0,0,0];this.maxFrameMs=0;this.lastFrame=0;this.latestEdits=0;
 }
 report() {
  const start = this.cursor >= capacity ? this.cursor % capacity : 0;
  const events = [...this.events.slice(start), ...this.events.slice(0, start)]
   .sort((a,b)=>a.atMs-b.atMs);
  const timings = Object.fromEntries(Object.entries(this.timings).map(([key,value])=>[
   key,{ count:value.count, averageMs:round(value.totalMs/value.count), maxMs:round(value.maxMs) },
  ]));
  const mostExpensive = Object.entries(timings).filter(([phase])=>phase!=='save total'&&phase!=='save request'&&phase!=='device checkpoint')
   .sort((a,b)=>b[1].maxMs-a[1].maxMs)[0];
  const observations:string[]=[];
  if(mostExpensive)observations.push(
   `Longest measured editor phase: ${mostExpensive[0]} (${mostExpensive[1].maxMs} ms).`,
  );
  const slow=events.find(event=>event.kind==='slow frame');
  if(slow){
   const edit=events.filter(event=>event.kind==='edit'&&event.atMs<=slow.atMs).at(-1);
   observations.push(`First retained frame gap of at least 50 ms: ${slow.atMs} ms into recording${edit?`, after edit ${edit.data.edit}`:''}.`);
  }
  const eraser=events.filter(event=>event.kind==='gesture'&&event.data.tool==='eraser')
   .reduce<Event|undefined>((worst,event)=>!worst||
    Math.max(Number(event.data.releaseMs),Number(event.data.maxPreviewMs))>
    Math.max(Number(worst.data.releaseMs),Number(worst.data.maxPreviewMs))?event:worst,undefined);
  if(eraser)observations.push(
   `Slowest retained eraser gesture: edit ${eraser.data.edit}, ${eraser.data.strokesBefore} strokes, ${eraser.data.candidates} candidate checks, ${eraser.data.maxPreviewMs} ms peak preview, ${eraser.data.releaseMs} ms release.`,
  );
  if(slow)observations.push('Frame gaps and long tasks may include browser work outside the editor.');
  return {
   version:1, elapsedMs:round(performance.now()-this.started),
   eventCounts:{...this.counts}, eventsDropped:this.cursor-events.length,
   frames:{ under20:this.frameBins[0], ms20To33:this.frameBins[1], ms34To49:this.frameBins[2],
    ms50To99:this.frameBins[3], atLeast100:this.frameBins[4], maxMs:round(this.maxFrameMs) },
   timings,
   observations,
   events,
  };
 }
}

export function attachNoteBenchmark(editor: Editor, recorder: NoteBenchmarkRecorder) {
 recorders.set(editor,recorder);
 let frame=0;
 const tick=(now:number)=>{recorder.frame(now);frame=requestAnimationFrame(tick);};
 frame=requestAnimationFrame(tick);
 const visibility=()=>recorder.frame(0);
 const before=({nextState}:{nextState:Editor['state']})=>{
  const changed=nextState.doc!==editor.state.doc;
  recorder.pending(changed);
  if(changed)queueMicrotask(()=>recorder.pending(false));
 };
 editor.on('beforeTransaction',before);
 document.addEventListener('visibilitychange',visibility);
 const supported=typeof PerformanceObserver==='undefined'?[]:PerformanceObserver.supportedEntryTypes??[];
 const entryTypes=['longtask','long-animation-frame'].filter(type=>supported.includes(type));
 const observer=entryTypes.length?new PerformanceObserver(list=>{
  for(const entry of list.getEntries()){
   const loaf=entry as PerformanceEntry&{renderStart?:number;styleAndLayoutStart?:number;blockingDuration?:number};
   const renderMs=loaf.renderStart ? round(entry.startTime+entry.duration-loaf.renderStart):0;
   const styleMs=loaf.styleAndLayoutStart?round(entry.startTime+entry.duration-loaf.styleAndLayoutStart):0;
   recorder.record(entry.entryType,{edit:recorder.editNumber,ms:round(entry.duration),renderMs,styleAndLayoutToFrameEndMs:styleMs,blockingMs:round(loaf.blockingDuration??entry.duration)},entry.startTime);
  }
 }):null;
 observer?.observe({entryTypes});
 recorder.record('editor ready');
 return ()=>{
  editor.off('beforeTransaction',before);cancelAnimationFrame(frame);observer?.disconnect();document.removeEventListener('visibilitychange',visibility);
  if(recorders.get(editor)===recorder)recorders.delete(editor);
 };
}

export function noteBenchmarkPhase(editor:Editor,phase:string,elapsed:number,data: Event['data']={}){
 const recorder=recorders.get(editor);
 if(!recorder)return;
 recorder.time(phase,elapsed);
 recorder.record(phase,{edit:recorder.editNumber,ms:round(elapsed),...data});
}

export function noteGestureBenchmark(editor:Editor,tool:string,pointer:string,strokes:number){
 const recorder=recorders.get(editor);
 const start=performance.now();
 let samples=0,candidates=0,frames=0,maxFrame=0,work=0,svgBytes=0,maskUpdates=0;
 return {
  sample(){samples++;},
  render(bytes:number,updates:number){svgBytes+=bytes;maskUpdates+=updates;},
  candidates(count:number){candidates+=count;},
  phase(name:string,ms:number){recorder?.time(tool+' '+name,ms);},
  paint(ms:number){frames++;work+=ms;maxFrame=Math.max(maxFrame,ms);},
  end(outcome:string,releaseMs:number,remaining:number){
   if(!recorder)return;
   recorder.time(tool+' preview',maxFrame);
   if(outcome!=='cancelled')recorder.time(tool+' release',releaseMs);
   recorder.record('gesture',{edit:recorder.editNumber,tool,pointer,outcome,samples,candidates,frames,svgBytes,maskUpdates,strokesBefore:strokes,
    strokesAfter:remaining,previewWorkMs:round(work),maxPreviewMs:round(maxFrame),
    releaseMs:round(releaseMs),durationMs:round(performance.now()-start)});
  },
 };
}
