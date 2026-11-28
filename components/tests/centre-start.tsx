'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
export function StartTest({id,practice=false,retry=false}:{id:string;practice?:boolean;retry?:boolean}){
 const router=useRouter(),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function start(mode:'exam'|'practice'){
  setBusy(true);setError('');
  try {
   const r=await fetch('/api/tests/centre',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},body:JSON.stringify({action:'start',id,mode})});
   const value=await r.json();
   if(!r.ok)throw Error(value.error);
   router.push('/tests/centre?attempt='+encodeURIComponent(value.id));
  }catch(e){setError(e instanceof Error?e.message:'Could not start.');setBusy(false);}
 }
 return <><button type="button" disabled={busy} onClick={()=>void start('exam')}>{busy?'Opening...':retry?'Retake test':'Start or resume timed test'}</button>
 {practice&&<button type="button" disabled={busy} onClick={()=>void start('practice')}>{retry?'Practise again':'Start or resume timed practice'}</button>}{error&&<p role="alert">{error}</p>}</>;
}
