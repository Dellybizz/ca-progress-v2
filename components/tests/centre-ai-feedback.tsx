'use client';

import {useState} from 'react';
import styles from '@/components/questions/question-bank.module.css';

type Feedback={earned:number;maximum:number;uncertain:boolean;feedback:string;revision:string;awards:(number[]|null)[]};

export function CentreAiFeedback({attemptId,questionId,parts}:{attemptId:string;questionId:string;parts:{label:string;rubric:{criterion:string;marks:number}[]}[]}){
 const [consent,setConsent]=useState(false),[busy,setBusy]=useState(false);
 const [result,setResult]=useState<Feedback|null>(null),[error,setError]=useState('');
 async function evaluate(){
  setBusy(true);setError('');
  try {
   const request=await fetch('/api/tests/ai-evaluation',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
    body:JSON.stringify({attemptId,questionId,consent})});
   const data=await request.json();
   if(!request.ok)throw Error(data.error);
   setResult(data);
  }catch(error){setError(error instanceof Error?error.message:'Unable to evaluate.');}
  finally{setBusy(false);}
 }
 return <details className={styles.card}>
  <summary>AI feedback pilot</summary>
  {result?<div aria-live="polite">
   <p><strong>Estimated marks {result.earned} / {result.maximum}</strong></p>
   {result.uncertain&&<p>AI flagged uncertainty. Compare this estimate with the approved solution.</p>}
   {parts.map((part,index)=>result.awards[index]&&<div key={part.label}><h4>{part.label}</h4><ul>
    {part.rubric.map((step,i)=><li key={i}>{step.criterion} � {(result.awards[index]?.[i]??0)/2} / {step.marks}</li>)}
   </ul></div>)}
   <p style={{whiteSpace:'pre-wrap'}}>{result.feedback}</p>
   <p><strong>Recommended revision</strong> {result.revision}</p>
  </div>:<>
   <p>Get an estimated mark and revision feedback for your submitted typed answer.</p>
   <label><input type="checkbox" checked={consent} disabled={busy} onChange={event=>setConsent(event.target.checked)}/> Send this answer to Cloudflare Workers AI for evaluation.</label>
   <button type="button" disabled={!consent||busy} onClick={()=>void evaluate()}>{busy?'Evaluating.':'Get AI feedback'}</button>
   {error&&<p role="alert">{error}</p>}
  </>}
 </details>;
}
