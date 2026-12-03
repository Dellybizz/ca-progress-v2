'use client';
import {useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';

export function ResultAction({id,questionId,criteria,awards}:{id:string;questionId:string;
 criteria?:{partKey:string;ordinal:number;criterion:string;marksHalf:number}[];awards?:number[]}){
 const router=useRouter();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function save(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  setBusy(true);setMessage('');
  const data=new FormData(event.currentTarget);
  try{
   const response=await fetch('/api/tests/centre',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
    body:JSON.stringify({id,questionId,action:criteria?'exam-rubric':'exam-revision',
      criteria:criteria?.map((_,index)=>Number(data.get(String(index)))*2)})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error||'Could not save.');
   setMessage(criteria?'Self-assessment saved.':'Scheduled in My Revision and added to bookmarks.');
   router.refresh();
  }catch(error){setMessage(error instanceof Error?error.message:'Could not save.');}
  finally{setBusy(false);}
 }
 return <form onSubmit={save}>
  {criteria?.map((criterion,index)=><label key={criterion.partKey+':'+criterion.ordinal}>
   <span>{criterion.criterion}</span><input aria-label={criterion.criterion} name={String(index)} type="number" min={0} max={criterion.marksHalf/2}
    step=".5" required defaultValue={awards?.[index]===undefined?undefined:awards[index]/2}/> / {criterion.marksHalf/2}
  </label>)}
  <button disabled={busy}>{busy?'Saving…':criteria?'Save self-assessment':'Save for revision'}</button>
  {message&&<p role="status">{message}</p>}
 </form>;
}
