'use client';

import {useEffect,useState,type MutableRefObject} from 'react';
import type {Editor} from '@tiptap/core';
import {measureNote,noteTreeMetrics} from '@/lib/notes/benchmark';
import {attachNoteBenchmark,NoteBenchmarkRecorder} from '@/lib/notes/performance-benchmark';
import {NOTE_HTML_MAX_BYTES,STRUCTURED_NOTE_HTML_MAX_BYTES} from '@/lib/notes/content-limits';
import type {NoteSnapshot} from './use-note-persistence';

export type NoteSaveMeasurement={bytes:number;uncompressedBytes?:number;transport:'Full snapshot'|'Document delta'|'Save mutation'|`${'Full snapshot'|'Document delta'} (gzip)`};
type SnapshotRef=MutableRefObject<()=>NoteSnapshot>;
const format=(bytes:number|null)=>bytes===null?'—':bytes.toLocaleString();

function documentMetrics(snapshot:SnapshotRef,html=false){
 const {error,...metrics}=measureNote(snapshot.current().document,{html});
 return {...metrics,measurementFailed:Boolean(error)};
}

export function useNoteBenchmark(editor:Editor|null,snapshot:SnapshotRef){
 const [recorder]=useState(()=>new NoteBenchmarkRecorder());
 useEffect(()=>{
  if(!editor)return;
  const detach=attachNoteBenchmark(editor,recorder);
  let timer:ReturnType<typeof setTimeout>|undefined;
  let nextPaint=0,firstPending=0,lastPending=0,queuedAt=0;
  const schedule=()=>{
   clearTimeout(timer);
   timer=setTimeout(()=>{
    if(document.hidden)return;
    const start=performance.now();
    try{
     const {html,inkHtml,...metrics}=documentMetrics(snapshot);
     recorder.record('document sample',{...metrics,htmlMeasured:html!==null&&inkHtml!==null});
    }catch{recorder.record('document sample failed');}
    recorder.time('benchmark document sample',performance.now()-start);
   },2400);
  };
  const size=noteTreeMetrics();
  let previous=performance.now(),previousDocument=editor.state.doc;
  const update=({transaction}:{transaction:{time:number;getMeta:(key:string)=>unknown}})=>{
   const started=performance.now();
   const metrics=size(editor.state.doc);
   const before=size(previousDocument);
   const label=metrics.cuts!==before.cuts||metrics.strokes<before.strokes?'Erasing or ink history':
    metrics.strokes>before.strokes?'Stroke added':metrics.images!==before.images?'Image':
    metrics.tables!==before.tables?'Table or accounting format':metrics.pageBreaks!==before.pageBreaks?'Page break':'Content or format';
   recorder.edit({...metrics,label,deltaBytes:metrics.bytes-before.bytes,deltaInkBytes:metrics.inkBytes-before.inkBytes,
    deltaStrokes:metrics.strokes-before.strokes,deltaCuts:metrics.cuts-before.cuts,blocks:editor.state.doc.childCount,
    inkEdit:Boolean(transaction.getMeta('noteInkContentOnly')),transactionMs:Math.max(0,Date.now()-transaction.time),
    msSincePreviousEdit:Math.round(started-previous)});
   previous=started;previousDocument=editor.state.doc;
   recorder.time('benchmark edit sample',performance.now()-started);
   if(!nextPaint&&!document.hidden){
    firstPending=recorder.editNumber;queuedAt=started;
    nextPaint=requestAnimationFrame(now=>{
     nextPaint=0;
     const ms=Math.max(0,Math.round(now-queuedAt));
     recorder.time('edit to next frame',ms);
     recorder.record('next frame after edit',{firstEdit:firstPending,lastEdit:lastPending,ms});
    });
   }
   lastPending=recorder.editNumber;
   schedule();
  };
  editor.on('update',update);
  schedule();
  return()=>{clearTimeout(timer);cancelAnimationFrame(nextPaint);editor.off('update',update);detach();};
 },[editor,recorder,snapshot]);
 return recorder;
}

export function NoteBenchmark({recorder,snapshot,onClose}:{recorder:NoteBenchmarkRecorder;snapshot:SnapshotRef;onClose:()=>void}){
 const [report,setReport]=useState(()=>recorder.report());
 const [measured,setMeasured]=useState<ReturnType<typeof documentMetrics>>();
 const [minimized,setMinimized]=useState(false);
 useEffect(()=>{
  if(minimized)return;
  const timer=setInterval(()=>setReport(recorder.report()),1000);
  return()=>clearInterval(timer);
 },[recorder,minimized]);
 const {frames,eventCounts}=report;
 const edits=report.events.filter(event=>event.kind==='edit').slice(-15).reverse();
 const editRender=new Map<number,{svgBytes:number;nextFrameMs?:number;layoutMs:number}>();
 for(const event of report.events){
  if(!['gesture','paint committed ink','register layout','next frame after edit'].includes(event.kind))continue;
  const edit=Number(event.data.edit??event.data.lastEdit);
  if(!edit)continue;
  const summary=editRender.get(edit)??{svgBytes:0,layoutMs:0};
  if(event.kind==='next frame after edit')summary.nextFrameMs=Number(event.data.ms);
  else if(event.kind==='register layout')summary.layoutMs+=Number(event.data.ms);
  else summary.svgBytes+=Number(event.data.svgBytes??0);
  editRender.set(edit,summary);
 }
 const documentSample=report.events.filter(event=>event.kind==='document sample').at(-1)?.data;
 const download=()=>{
  const metrics=documentMetrics(snapshot);
  const result={
   ...recorder.report(), document:metrics,
   mounted:{inkCanvases:document.querySelectorAll('.note-ink-canvas').length,
    inkStrokes:document.querySelectorAll('.note-ink-canvas [data-ink-id]').length,
    inkMasks:document.querySelectorAll('.note-ink-canvas mask').length,
    decoratedPages:document.querySelectorAll('.note-register-ruling').length},
   environment:{viewportWidth:innerWidth,viewportHeight:innerHeight,pixelRatio:devicePixelRatio,
    online:navigator.onLine,longTaskSupport:typeof PerformanceObserver!=='undefined'&&PerformanceObserver.supportedEntryTypes.includes('longtask')},
  };
  const url=URL.createObjectURL(new Blob([JSON.stringify(result,null,2)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='notes-benchmark-report.json';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 return <aside className="note-benchmark" aria-label="Notes benchmark" data-minimized={minimized}>
  <header><h2>Notes benchmark</h2><div><button type="button" aria-expanded={!minimized} onClick={()=>setMinimized(v=>!v)}>{minimized?"Expand":"Minimize"}</button><button type="button" onClick={onClose}>Close</button></div></header>
  <div hidden={minimized}>
  <p>Recording since the editor opened or the last reset. The report stays in this tab until you download it.</p>
  <dl>
   <div><dt>Edits</dt><dd>{eventCounts.edit??0}</dd></div>
   <div><dt>Gestures</dt><dd>{eventCounts.gesture??0}</dd></div>
   <div><dt>Frames ≥ 50 ms</dt><dd>{frames.ms50To99+frames.atLeast100}</dd></div>
   <div><dt>Longest frame</dt><dd>{frames.maxMs} ms</dd></div>
   <div><dt>Structured JSON</dt><dd>{format(measured?.structured??Number(documentSample?.structured||0))} B</dd></div>
   <div><dt>Ink in JSON</dt><dd>{format(measured?.inkJson??Number(documentSample?.inkJson||0))} B</dd></div>
   <div><dt>Rendered HTML</dt><dd>{format(measured?.html??null)} B</dd></div>
   <div><dt>Ink in HTML</dt><dd>{format(measured?.inkHtml??null)} B</dd></div>
  </dl>
  <p>D1 preview limit {format(NOTE_HTML_MAX_BYTES)} B · Full HTML limit {format(STRUCTURED_NOTE_HTML_MAX_BYTES)} B</p>
  {report.observations.map(item=><p key={item}>{item}</p>)}
  <div>
   <button type="button" onClick={download}>Download report</button>
   <button type="button" onClick={()=>setMeasured(documentMetrics(snapshot,true))}>Measure HTML</button>
   <button type="button" onClick={()=>{recorder.reset();setMeasured(undefined);setReport(recorder.report());}}>Reset recording</button>
  </div>
  <div className="note-benchmark-history"><table>
   <caption>Load after each edit</caption>
   <thead><tr><th scope="col">Edit</th><th scope="col">Document bytes</th><th scope="col">Byte change</th><th scope="col">Strokes</th><th scope="col">Cuts</th><th scope="col">SVG written</th><th scope="col">Transaction</th><th scope="col">Register layout</th><th scope="col">Next frame</th></tr></thead>
   <tbody>{edits.map(({data})=>{const load=editRender.get(Number(data.edit));return <tr key={String(data.edit)}>
    <th scope="row">{data.edit}. {data.label}</th><td>{format(Number(data.bytes))}</td>
    <td>{Number(data.deltaBytes)>0?'+':''}{format(Number(data.deltaBytes))}</td>
    <td>{data.strokes}</td><td>{data.cuts}</td><td>{format(load?.svgBytes??null)}</td><td>{data.transactionMs} ms</td>
    <td>{load?.layoutMs?`${load.layoutMs.toFixed(2)} ms`:'—'}</td>
    <td>{load?.nextFrameMs===undefined?'—':`${load.nextFrameMs} ms`}</td>
   </tr>;})}</tbody>
  </table></div>
  <div className="note-benchmark-history"><table>
   <caption>Latest recorded events</caption>
   <thead><tr><th scope="col">Time</th><th scope="col">Event</th><th scope="col">Measurements</th></tr></thead>
   <tbody>{report.events.slice(-20).reverse().map(({atMs,kind,data},i)=><tr key={i}>
    <td>{(atMs/1000).toFixed(2)} s</td><th scope="row">{kind}</th>
    <td>{Object.entries(data).map(([key,value])=>`${key} ${value}`).join(' · ')}</td>
   </tr>)}</tbody>
  </table></div>
  </div>
 </aside>;
}
