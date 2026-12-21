'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {VideoLessonAdmin} from './video-lesson-admin';
import type {FormEvent} from 'react';
export function PublishedVideoAdmin({candidates}:{candidates:{id:string;title:string;owner_label:string;published:number}[]}){
 const router=useRouter();
 const [id,setId]=useState(''),[rights,setRights]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const action=(event.nativeEvent as SubmitEvent).submitter?.getAttribute('value')??'publish';
  setBusy(true);setStatus('');
  try{const response=await fetch('/api/admin/published-videos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,rights,action})});const data=await response.json();if(!response.ok)throw Error(data.error);setStatus(action==='publish'?'Published video is available in Resources → Videos.':'Video withdrawn from Resources.');router.refresh();}catch(error){setStatus(error instanceof Error?error.message:'Action failed.');}finally{setBusy(false);}
 }
 return <details className="ca-published-admin"><summary>Publish videos</summary><form onSubmit={submit}><label>Approved shared video<select required value={id} onChange={event=>setId(event.target.value)}><option value="">Select a verified video</option>{candidates.map(video=><option key={video.id} value={video.id}>{video.title} · {video.owner_label}{video.published?' · Published':''}</option>)}</select></label><label>Publication rights reference<input value={rights} onChange={event=>setRights(event.target.value)} maxLength={1000} placeholder="Permission or licence reference"/></label><div><button className="ui-button ui-button--primary" value="publish" disabled={busy||!rights.trim()}>Publish video</button> <button className="ui-button ui-button--secondary" value="withdraw" disabled={busy}>Withdraw video</button></div>{status&&<p role="status">{status}</p>}</form>{id&&<VideoLessonAdmin key={id} id={id}/>}</details>;
}
