'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import type {attemptView} from '@/lib/tests/centre-service';
import {QuestionBlocks} from '@/components/questions/blocks';
import {CentreAiFeedback} from './centre-ai-feedback';
import {CentreReview} from './centre-review';
import {StartTest} from './centre-start';
import styles from '@/components/questions/question-bank.module.css';

type Attempt=NonNullable<Awaited<ReturnType<typeof attemptView>>>;
export function TestAttempt({attempt}:{attempt:Attempt}){
 const router=useRouter();
 const [answers,setAnswers]=useState(attempt.answers),[message,setMessage]=useState(''),[seconds,setSeconds]=useState<number>();
 const [busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[files,setFiles]=useState(attempt.scripts);
 const latest=useRef(attempt.answers), persisted=useRef(attempt.answers), revision=useRef(attempt.revision);
 const queue=useRef<Promise<boolean>>(Promise.resolve(true));
 const pending=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const finished=useRef(attempt.submitted);

 const write=useCallback((action:'save'|'submit'|'expire'|'lock-question',snapshot=latest.current,questionId?:string)=>{
  const task=queue.current.then(async()=>{
   if(finished.current||action==='save'&&snapshot===persisted.current)return true;
   setMessage(action==='save'?'Saving...':'Submitting...');
   try {
    const r=await fetch('/api/tests/centre',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
     body:JSON.stringify({action,id:attempt.id,answers:snapshot,revision:revision.current,questionId})});
    const data=await r.json();
    if(!r.ok)throw Error(data.error);
    persisted.current=snapshot;revision.current=data.revision;
    if(action==='save')setMessage('Answers saved.');
    else if(action==='lock-question'){setMessage('Question submitted.');router.refresh();}
    else{finished.current=true;router.refresh();}
    return true;
   }catch(error){setMessage(error instanceof Error?error.message:'Unable to save.');return false;}
  });
  queue.current=task;
  return task;
 },[attempt.id,router]);

 useEffect(()=>{
  if(attempt.submitted)return;
  const tick=()=>{
   const remaining=Math.max(0,Math.ceil((attempt.deadline-Date.now())/1000));
   setSeconds(remaining);
   if(!remaining){clearInterval(timer);clearTimeout(pending.current);void write('expire');}
  };
  const timer=setInterval(tick,1000);
  tick();
  const protect=(event:BeforeUnloadEvent)=>{
   if(!finished.current&&latest.current!==persisted.current){event.preventDefault();event.returnValue='';}
  };
  window.addEventListener('beforeunload',protect);
  return()=>{clearInterval(timer);clearTimeout(pending.current);window.removeEventListener('beforeunload',protect);};
 },[attempt.deadline,attempt.submitted,write]);

 function change(key:string,value:string){
  latest.current={...latest.current,[key]:value};setAnswers(latest.current);
  clearTimeout(pending.current);pending.current=setTimeout(()=>void write('save'),500);
 }
 async function submit(){
  clearTimeout(pending.current);setBusy(true);
  if(!await write(Date.now()>=attempt.deadline?'expire':'submit'))setBusy(false);
 }
 async function upload(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget,body=new FormData(form);body.set('id',attempt.id);
  setUploading(true);setMessage('');
  try{
   const response=await fetch('/api/tests/centre',{method:'POST',headers:{'x-ca-test-centre':'1'},body});
   const file=await response.json();
   if(!response.ok)throw Error(file.error);
   setFiles(items=>[...items,{id:file.id,mime:file.mime}]);form.reset();setMessage('Answer sheet saved.');
  }catch(error){setMessage(error instanceof Error?error.message:'Upload failed.');}
  finally{setUploading(false);}
 }
 const disabled=attempt.submitted||seconds===0||busy;
 return <>
  <h1>{attempt.title}</h1><p>{attempt.mode==='exam'?'Exam mode':'Practice mode'}</p>
  {attempt.submitted?
   <section className={styles.card}><h2>Submitted</h2>
    {!attempt.reviewAllowed&&!attempt.resultsPending&&<p>Self-evaluation is available on paid plans.</p>}
    {!attempt.isLive&&<StartTest id={attempt.testId} practice={attempt.reviewAllowed} retry/>}
    {attempt.resultsPending&&<p>Your result will appear after the live mock results are published.</p>}
    {attempt.possible>0&&!attempt.resultsPending&&<p>MCQ score {attempt.score} / {attempt.possible}</p>}
    {attempt.questions.some(q=>!q.options)&&<p>Written responses and answer sheets are saved for review.</p>}
   </section>:
   <div className={styles.row}><strong role="timer">{seconds===undefined?'Checking time...':`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`}</strong>
    <button disabled={disabled} onClick={()=>void write('save')}>Save answers</button></div>}
  {attempt.questions.map((q,index)=><section key={q.id} className={styles.card} id={'question-'+q.id}>
   <h2>{index+1}. {q.title}</h2><p>{q.marks} marks</p><QuestionBlocks blocks={q.caseStudy}/>
   {q.parts.map(part=><div key={part.label}><h3>{part.label}{part.choice?' / Choose one from '+part.choice:''}</h3>
    <QuestionBlocks blocks={part.prompt}/>
    {!q.options&&<label className={styles.full}>Answer {part.label}<textarea className={styles.simpleText} maxLength={4000} disabled={disabled||q.locked} value={answers[q.id+':'+part.label]??''} onChange={e=>change(q.id+':'+part.label,e.target.value)}/></label>}
   </div>)}
   {q.options&&<fieldset disabled={disabled||q.locked}><legend>Select one answer</legend>
    {q.options.map((option,i)=><div key={option}><label><input type="radio" name={q.id} checked={answers[q.id]===String(i)} onChange={()=>change(q.id,String(i))}/> {option}</label></div>)}
   </fieldset>}
   {attempt.mode==='practice'&&attempt.reviewAllowed&&!attempt.submitted&&!q.locked&&
    <button type="button" disabled={disabled} onClick={async()=>{
     clearTimeout(pending.current);setBusy(true);
     if(!await write('lock-question',latest.current,q.id))setBusy(false);
    }}>Submit question for review</button>}
   {q.review&&(q.options?<p>Correct answer: {q.options[q.review.correct??-1]}</p>:
    <CentreReview attemptId={attempt.id} questionId={q.id} review={q.review}/>)}
   {q.review&&!q.options&&q.parts.some(part=>attempt.answers[q.id+':'+part.label]?.trim())&&
    <CentreAiFeedback attemptId={attempt.id} questionId={q.id} parts={q.review.parts}/>}
  </section>)}
  <section className={styles.card}><h2>Handwritten answer sheets</h2>
   {files.length>0&&<ul>{files.map((file,i)=><li key={file.id}><a href={'/api/tests/centre?file='+encodeURIComponent(file.id)}>Download answer sheet {i+1}</a></li>)}</ul>}
   {!attempt.submitted&&<form onSubmit={upload} className={styles.row}>
    <label>PDF, JPEG or PNG up to 8 MB<input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required disabled={disabled||uploading||files.length>=5}/></label>
    <button disabled={disabled||uploading||files.length>=5}>{uploading?'Uploading...':'Upload answer sheet'}</button>
   </form>}
  </section>
  {!attempt.submitted&&<button type="button" disabled={busy||uploading} onClick={()=>void submit()}>{seconds===0?'Submit saved answers':'Submit test'}</button>}
  <p role="status">{message}</p>
 </>;
}
