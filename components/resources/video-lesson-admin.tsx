'use client';
import {useState} from 'react';
type Track={language:string;label:string;vtt:string};
type Draft={sequence:number|null;chapters:string;tracks:Track[]};
export function VideoLessonAdmin({id}:{id:string}){
 const [draft,setDraft]=useState<Draft|null>(null),[revision,setRevision]=useState(''),[chapterAssigned,setChapterAssigned]=useState(false),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 async function load(){setBusy(true);setStatus('');try{
  const response=await fetch('/api/admin/published-videos?id='+encodeURIComponent(id),{cache:'no-store'}),data=await response.json();
  if(!response.ok)throw Error(data.error);setDraft(data.details);setRevision(data.revision);setChapterAssigned(data.chapterAssigned);
 }catch(error){setStatus(error instanceof Error?error.message:'Could not load lesson.');}finally{setBusy(false);}}
 async function save(){if(!draft)return;setBusy(true);setStatus('');try{
  const response=await fetch('/api/admin/published-videos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,action:'lesson',revision,details:draft})}),data=await response.json();
  if(!response.ok)throw Error(data.error);setStatus('Lesson details saved for this published revision.');
 }catch(error){setStatus(error instanceof Error?error.message:'Could not save lesson.');}finally{setBusy(false);}}
 function editTrack(index:number,patch:Partial<Track>){setDraft(previous=>previous?{...previous,tracks:previous.tracks.map((track,i)=>i===index?{...track,...patch}:track)}:previous);}
 return <div className="ca-video-lesson-admin"><button type="button" className="ui-button ui-button--secondary" disabled={busy||!id} onClick={load}>{draft?'Reload lesson details':'Edit lesson details'}</button>
 {draft&&<div className="ca-video-lesson-form"><label>Lecture order within assigned chapter<input type="number" min={1} max={10000} value={draft.sequence??''} disabled={!chapterAssigned||busy} onChange={event=>setDraft({...draft,sequence:event.target.value?Number(event.target.value):null})}/></label>{!chapterAssigned&&<small>Assign an academic chapter to enable ordered lecture navigation.</small>}
 <label>Chapter markers<textarea rows={5} value={draft.chapters} disabled={busy} onChange={event=>setDraft({...draft,chapters:event.target.value})} placeholder={'00:00 Introduction\n12:30 Key concept\n45:10 Worked example'}/></label>
 <h4>Captions and transcripts</h4>{draft.tracks.map((track,index)=><fieldset key={index} disabled={busy}><legend>Language {index+1}</legend><label>Language code<input value={track.language} placeholder="en" onChange={event=>editTrack(index,{language:event.target.value})}/></label><label>Language label<input value={track.label} placeholder="English" onChange={event=>editTrack(index,{label:event.target.value})}/></label><label>WebVTT file<input type="file" accept=".vtt,text/vtt" onChange={async event=>{const file=event.target.files?.[0];if(!file)return;if(file.size>100000){setStatus('Caption file exceeds 100 KB.');return;}editTrack(index,{vtt:await file.text()});}}/></label><label>WebVTT text<textarea rows={4} value={track.vtt} onChange={event=>editTrack(index,{vtt:event.target.value})} placeholder={'WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nCaption text'}/></label><button type="button" className="ui-button ui-button--secondary" onClick={()=>setDraft({...draft,tracks:draft.tracks.filter((_,i)=>i!==index)})}>Remove track</button></fieldset>)}
 <div className="ca-video-lesson-actions"><button type="button" className="ui-button ui-button--secondary" disabled={busy||draft.tracks.length>=4} onClick={()=>setDraft({...draft,tracks:[...draft.tracks,{language:'',label:'',vtt:''}]})}>Add caption language</button><button type="button" className="ui-button ui-button--primary" disabled={busy} onClick={save}>Save lesson details</button></div></div>}
 {status&&<p role="status">{status}</p>}</div>;
}
