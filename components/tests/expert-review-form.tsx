'use client';

import {useState,type FormEvent,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import styles from '@/components/questions/question-bank.module.css';

export function ExpertReviewForm({action,id,label,children}:{action:string;id?:string;label:string;children?:ReactNode}){
 const router=useRouter();
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [grantId,setGrantId]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget,body=new FormData(form);
  let reference=action==='release-result'?String(body.get('attempt')??''):id;
  if(!reference){reference=grantId||crypto.randomUUID();setGrantId(reference);}
  body.set('action',action);body.set('id',reference);
  setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/tests/expert-review',{method:'POST',headers:{'x-ca-expert-review':'1'},body});
   const result=await response.json();
   if(!response.ok)throw Error(result.error);
   setMessage(action==='grant'?'Credits issued.':'Saved.');
   if(action==='grant'){setGrantId('');form.reset();}
   router.refresh();
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to save.');}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit} className={styles.card}>
  <fieldset disabled={busy}>{children}<button type="submit">{busy?'Saving…':label}</button></fieldset>
  <p role="status">{message}</p>
 </form>;
}
