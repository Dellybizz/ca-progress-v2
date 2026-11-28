'use client';

import {useState} from 'react';
import type {Part} from '@/lib/questions/content';
import {scoreSelfMarks} from '@/lib/tests/centre-self-evaluation';
import {QuestionBlocks} from '@/components/questions/blocks';
import styles from '@/components/questions/question-bank.module.css';

type Review = {parts: Pick<Part,'label'|'choice'|'solution'|'rubric'>[]; awards:(number[]|null)[]|null};

export function CentreReview({attemptId,questionId,review}:{attemptId:string;questionId:string;review:Review}){
 const [awards,setAwards]=useState(() => {
  const choices=new Set<string>();
  return review.awards??review.parts.map(part=>{
   if(part.choice&&choices.has(part.choice))return null;
   if(part.choice)choices.add(part.choice);
   return part.rubric.map(()=>0);
  });
 });
 const [busy,setBusy]=useState(false),[status,setStatus]=useState('');
 const score=scoreSelfMarks(review.parts,awards);
 async function save(){
  setBusy(true);
  try{
   const response=await fetch('/api/tests/centre',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
    body:JSON.stringify({action:'self-mark',id:attemptId,questionId,awards})});
   const result=await response.json();
   if(!response.ok)throw Error(result.error);
   setStatus('Self-assessed marks saved.');
  }catch(error){setStatus(error instanceof Error?error.message:'Unable to save marks.');}
  finally{setBusy(false);}
 }
 return <section className={styles.card} aria-label="Self-evaluation">
  <span className={styles.sticker}>Self-evaluation</span>
  <h3>Suggested solution and marking rubric</h3>
  <fieldset disabled={busy}>
   <legend>Compare your answer and award marks for each step</legend>
   {review.parts.map((part,index)=><div key={part.label} className={styles.card}>
    <h4>{part.label}</h4>
    <QuestionBlocks blocks={part.solution}/>
    {part.choice&&<label><input type="radio" name={questionId+'-'+part.choice} checked={awards[index]!==null}
     onChange={()=>{setStatus('');setAwards(current=>current.map((value,i)=>i===index?part.rubric.map(()=>0):review.parts[i].choice===part.choice?null:value));}}/> Mark this alternative from {part.choice}</label>}
    {awards[index]?.map((mark,step)=><label key={step} className={styles.row}>
     {part.rubric[step].criterion}
     <select value={mark} onChange={e=>{
      const value=Number(e.target.value);
      setStatus('');
      setAwards(current=>current.map((item,i)=>i===index?item?.map((prior,j)=>j===step?value:prior)??null:item));
     }}>{Array.from({length:part.rubric[step].marks*2+1},(_,i)=><option key={i} value={i}>{i/2} / {part.rubric[step].marks}</option>)}</select>
    </label>)}
   </div>)}
  </fieldset>
  {score&&<p><strong>Self-assessed score {score.earned/2} / {score.maximum/2}</strong></p>}
  <button type="button" disabled={busy||!score} onClick={()=>void save()}>{busy?'Saving…':'Save self-assessment'}</button>
  <p role="status">{status}</p>
 </section>;
}
