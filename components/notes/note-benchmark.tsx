'use client';

import {useEffect,useState,type MutableRefObject} from 'react';
import type {Editor} from '@tiptap/core';
import {measureNote} from '@/lib/notes/benchmark';
import {NOTE_HTML_MAX_BYTES,STRUCTURED_NOTE_HTML_MAX_BYTES} from '@/lib/notes/content-limits';
import type {NoteSnapshot} from './use-note-persistence';

type Measurement=ReturnType<typeof measureNote>;
export type NoteSaveMeasurement={bytes:number;uncompressedBytes?:number;transport:'Full snapshot'|'Document delta'|'Save mutation'|`${'Full snapshot'|'Document delta'} (gzip)`};
type Sample={label:string;value:Measurement;previous?:Measurement};
const format=(bytes:number|null)=>bytes===null?'Unavailable':bytes.toLocaleString();
const change=(now:number|null,before:number|null|undefined)=>{
 if(now===null||before===null||before===undefined)return '—';
 const delta=now-before;
 return delta>0?'+'+format(delta):format(delta);
};

function editLabel(before:Measurement,after:Measurement){
 const labels=[];
 if(after.cuts>before.cuts||after.strokes<before.strokes)labels.push('Ink removed / erased');
 else if(after.strokes>before.strokes)labels.push('Stroke added');
 else if(after.inkJson!==before.inkJson||after.inkHtml!==before.inkHtml)labels.push('Ink changed');
 if(after.pageBreaks!==before.pageBreaks)labels.push('Page break');
 if(after.images!==before.images)labels.push('Image');
 if(after.tables!==before.tables)labels.push('Table');
 if(after.formats!==before.formats)labels.push('Accounting format');
 if(after.diagrams!==before.diagrams)labels.push('Diagram');
 return labels.join(' + ')||'Content or formatting';
}

export function NoteBenchmark({editor,snapshot,saveObserverRef,onClose}:{
 editor:Editor;
 snapshot:MutableRefObject<()=>NoteSnapshot>;
 saveObserverRef:MutableRefObject<((measurement:NoteSaveMeasurement)=>void)|null>;
 onClose:()=>void;
}){
 const [samples,setSamples]=useState<Sample[]>([]);
 const [save,setSave]=useState<NoteSaveMeasurement>();
 const [generation,reset]=useState(0);
 const [minimized,setMinimized]=useState(false);
 useEffect(()=>{
  let previous=measureNote(snapshot.current().document);
  let counter=0;
  let active=true;
  const baseline=previous;
  queueMicrotask(()=>{if(active)setSamples([{label:'Baseline',value:baseline}]);});
  const record=()=>{
   const value=measureNote(snapshot.current().document);
   const sample={label:`${++counter}. ${editLabel(previous,value)}`,value,previous};
   previous=value;
   setSamples(old=>[sample,...old].slice(0,30));
  };
  saveObserverRef.current=setSave;
  editor.on('update',record);
  return()=>{active=false;editor.off('update',record);saveObserverRef.current=null;};
 },[editor,snapshot,saveObserverRef,generation]);
 const current=samples[0]?.value;
 return <aside className="note-benchmark" aria-label="Notes benchmark" data-minimized={minimized}>
  <header><h2>Notes benchmark</h2><div><button type="button" aria-expanded={!minimized} onClick={()=>setMinimized(v=>!v)}>{minimized?"Expand":"Minimize"}</button><button type="button" onClick={onClose}>Close</button></div></header>
  <div hidden={minimized}>
  <p>Edit normally while this panel is open. Byte counts stay in this tab. Save normally to measure the request or queued mutation. Image file bytes are stored separately.</p>
  <dl>
   <div><dt>Structured JSON</dt><dd>{format(current?.structured??null)} B</dd></div>
   <div><dt>Rendered HTML</dt><dd>{format(current?.html??null)} B</dd></div>
   <div><dt>Ink in HTML</dt><dd>{format(current?.inkHtml??null)} B</dd></div>
   <div><dt>Ink in JSON</dt><dd>{format(current?.inkJson??null)} B</dd></div>
  </dl>
  <p>D1 preview limit {format(NOTE_HTML_MAX_BYTES)} B · Full HTML limit {format(STRUCTURED_NOTE_HTML_MAX_BYTES)} B</p>
  {current&&<p>{current.strokes} strokes · {current.points} samples · {current.cuts} eraser cuts · {current.images} images · {current.pageBreaks} page breaks</p>}
  {current?.error&&<p role="status">{current.error}</p>}
  <p>{save?`${save.transport}: ${format(save.bytes)} B (latest save)`:'No save measured yet'}</p>
  {save?.uncompressedBytes!==undefined&&<p>Before compression {format(save.uncompressedBytes)} B · Saved {format(save.uncompressedBytes-save.bytes)} B</p>}
  <button type="button" onClick={()=>{setSave(undefined);reset(n=>n+1);}}>Reset baseline</button>
  <div className="note-benchmark-history"><table>
   <caption>Recent edits · change in bytes</caption>
   <thead><tr><th scope="col">Edit</th><th scope="col">JSON</th><th scope="col">HTML</th><th scope="col">Ink HTML</th><th scope="col">Cuts</th></tr></thead>
   <tbody>{samples.map(({label,value,previous})=><tr key={label}>
    <th scope="row">{label}</th><td>{change(value.structured,previous?.structured)}</td>
    <td>{change(value.html,previous?.html)}</td><td>{change(value.inkHtml,previous?.inkHtml)}</td><td>{change(value.cuts,previous?.cuts)}</td>
   </tr>)}</tbody>
  </table></div>
  </div>
 </aside>;
}
