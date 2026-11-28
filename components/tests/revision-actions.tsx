'use client';

import {useRef,useState} from 'react';
import {useRouter} from 'next/navigation';
import styles from '@/components/questions/question-bank.module.css';

type Selection={level:string;subject:string;chapter:string;scheme:string;questionId?:string;revision?:number};

export function RevisionActions({selection,dueAt,sourceLink}:{selection:Selection;dueAt?:number;sourceLink?:string}){
 const router=useRouter();
 const clientId=useRef<string>(undefined);
 const [busy,setBusy]=useState(false),[scheduled,setScheduled]=useState(false),[message,setMessage]=useState('');
 async function submit(action:'practice'|'schedule'){
  setBusy(true);setMessage('');
  try{
   if(action==='schedule'&&dueAt===undefined)return;
   const due=dueAt===undefined?null:new Date(Math.max(dueAt,Date.now()+60*60*1000));
   if(action==='schedule')clientId.current??=crypto.randomUUID();
   const payload=action==='practice'?{action:'revision-test',...selection}:{
    action:'create',clientId:clientId.current,
    title:(`Revise ${selection.chapter}`).slice(0,120),taskKind:'revision',
    notes:[selection.subject,selection.scheme,sourceLink].filter(Boolean).join('\n'),
    dueAt:due?.toISOString(),estimatedMinutes:25,
   };
   const response=await fetch(action==='practice'?'/api/tests/centre':'/api/planner/tasks',{
    method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},body:JSON.stringify(payload),
   });
   const data=await response.json();
   if(!response.ok)throw Error(data.error??'Unable to continue.');
   if(action==='practice')router.push(`/tests/centre?attempt=${encodeURIComponent(data.id)}`);
   else{setScheduled(true);setMessage('Added to Planner.');}
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to continue.');}
  finally{setBusy(false);}
 }
 return <>
  <div className={styles.row}>
   <button type="button" disabled={busy} onClick={()=>void submit('practice')}>{selection.questionId?'Reattempt question':'Start chapter practice test'}</button>
   {dueAt!==undefined&&<button type="button" disabled={busy||scheduled} onClick={()=>void submit('schedule')}>Add revision to Planner</button>}
  </div>
  {message&&<p role="status">{message}</p>}
 </>;
}
