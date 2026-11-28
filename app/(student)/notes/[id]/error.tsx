'use client';
import {useState} from 'react';
import Link from 'next/link';
import {useParams} from 'next/navigation';
import {useStudentContext} from '@/components/academic/student-context-provider';
import {findSavedNoteDraft} from '@/lib/offline/database';
import {Button} from '@/components/ui/button';

export default function ErrorState({reset}:{error:Error&{digest?:string};reset:()=>void}){
 const id=useParams<{id:string}>().id;
 const owner=useStudentContext(true)?.userId;
 const [draft,setDraft]=useState<string|null>(null),[status,setStatus]=useState('');
 async function recover(){
  if(!owner||!id)return;
  setStatus('Checking this device for a recovery draft…');
  try{
   const saved=await findSavedNoteDraft(owner,id);
   setDraft(saved?.draftId??null);
   setStatus(saved?'A recovery draft is available.':'No recovery draft for this note was found on this device.');
  }catch{setStatus('Device drafts could not be checked.');}
 }
 return <div className="phase7-page"><div className="phase7-empty">
  <strong>Note could not be loaded</strong><Button onClick={reset}>Try again</Button>
  {owner?<Button onClick={()=>void recover()}>Check for a recovery draft</Button>:null}
  {status?<p role="status">{status}</p>:null}
  {draft?<Link href={'/notes/new?draft='+encodeURIComponent(draft)}>Open recovery draft</Link>:null}
 </div></div>;
}
