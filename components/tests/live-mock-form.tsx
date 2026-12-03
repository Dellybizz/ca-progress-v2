'use client';

import {useState,type FormEvent,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';

export function LiveMockForm({id,action,label,children,visible}:{id:string;action:'register'|'schedule'|'publish'|'cancel'|'privacy'|'review';label:string;children?:ReactNode;visible?:boolean}){
 const router=useRouter();
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const data=new FormData(event.currentTarget);
  setBusy(true);setNotice('');
  try{
   const result=await fetch('/api/tests/live-mocks',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
    body:JSON.stringify({...Object.fromEntries(data),id,action,visible})});
   const json=await result.json();
   if(!result.ok)throw Error(json.error);
   setNotice({register:'Registered.',schedule:'Mock scheduled.',publish:'Results published.',cancel:'Event cancelled.',privacy:'Privacy preference saved.',review:'Review recorded.'}[action]);
   router.refresh();
  }catch(error){setNotice(error instanceof Error?error.message:'Unable to continue.');}
  finally{setBusy(false);}
 }
 return <form onSubmit={submit}>
  <fieldset disabled={busy}>{children}<button>{busy?'Saving.':label}</button></fieldset>
  {notice&&<p role="status">{notice}</p>}
 </form>;
}
