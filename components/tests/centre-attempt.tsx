'use client';

import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import type {attemptView} from '@/lib/tests/centre-service';
import {QuestionBlocks} from '@/components/questions/blocks';
import {StructuredBlocks,StructuredParts} from '@/components/questions/structured-question';
import {CentreAiFeedback} from './centre-ai-feedback';
import {CentreReview} from './centre-review';
import {StartTest} from './centre-start';
import styles from '@/components/questions/question-bank.module.css';
import integrity from './exam-integrity.module.css';
import {hasRecoveredDraft,remainingSeconds} from '@/lib/tests/strict-session.mjs';
import {Icon} from '@/components/ui/icon';
import {examWrittenParts} from '@/lib/tests/exam-response.mjs';

const ExamResponseEditor=dynamic(()=>import('./exam-response-editor').then(module=>module.ExamResponseEditor),
 {ssr:false,loading:()=> <p role="status">Loading answer writer.</p>});

type Attempt=NonNullable<Awaited<ReturnType<typeof attemptView>>>;
export function TestAttempt({attempt}:{attempt:Attempt}){
 const router=useRouter();
 const [answers,setAnswers]=useState(attempt.answers),[message,setMessage]=useState(''),[seconds,setSeconds]=useState<number>();
 const [connection,setConnection]=useState<'connected'|'offline'|'reconnecting'>('reconnecting');
 const [dirty,setDirty]=useState(false),[conflict,setConflict]=useState(false);
 const [cursor,setCursor]=useState(0),[visited,setVisited]=useState(new Set([0])),[review,setReview]=useState(new Set<number>());
 const [confirm,setConfirm]=useState(false);
 const [paletteOpen,setPaletteOpen]=useState(false);
 const [advancing,setAdvancing]=useState(false);
 const advancePending=useRef(false);
 const [preview,setPreview]=useState<string|null>(null);
 const conflictRef=useRef(false);
 const clock=useRef<{serverAt:number;monotonicAt:number}|null>(null);
 const draftKey='ca-strict-exam:'+attempt.id;
 const [busy,setBusy]=useState(false),[uploading,setUploading]=useState(false),[files,setFiles]=useState(attempt.scripts);
 const latest=useRef(attempt.answers), persisted=useRef(attempt.answers), revision=useRef(attempt.revision);
 const queue=useRef<Promise<boolean>>(Promise.resolve(true));
 const pending=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
 const finished=useRef(attempt.submitted);
 const retain=useCallback((value?:Record<string,string>)=>{
  if(attempt.mode!=='exam'||attempt.uploadOnly)return;
  try{
   if(value)sessionStorage.setItem(draftKey,JSON.stringify({revision:revision.current,answers:value}));
   else sessionStorage.removeItem(draftKey);
  }catch{/* The component still retains unsaved responses in memory. */}
 },[attempt.mode,attempt.uploadOnly,draftKey]);

 const write=useCallback((action:'save'|'submit'|'expire'|'lock-question',snapshot=latest.current,questionId?:string)=>{
  const task=queue.current.then(async()=>{
   if(finished.current||action==='save'&&snapshot===persisted.current)return true;
   if(conflictRef.current&&action!=='expire')return false;
   if(!navigator.onLine){setConnection('offline');return false;}
   setMessage(action==='save'?'Saving...':'Submitting...');
   try {
    const r=await fetch('/api/tests/centre',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
     body:JSON.stringify({action,id:attempt.id,answers:snapshot,revision:revision.current,questionId})});
    const data=await r.json();
    if(!r.ok)throw Error(data.error);
    persisted.current=snapshot;revision.current=data.revision;
    if(action==='save'&&latest.current!==snapshot){retain(latest.current);setDirty(true);}
    else{retain();setDirty(false);}
    setConnection('connected');
    if(action==='save')setMessage('Answers saved.');
    else if(action==='lock-question'){setMessage('Question submitted.');router.refresh();}
    else{finished.current=true;router.refresh();}
    return true;
   }catch(error){
    const detail=error instanceof Error?error.message:'Unable to save.';
    if(detail.includes('changed in another tab')){conflictRef.current=true;setConflict(true);}
    setMessage(detail);setConnection(navigator.onLine?'reconnecting':'offline');return false;
   }
  });
  queue.current=task;
  return task;
 },[attempt.id,retain,router]);

 useEffect(()=>{
  if(attempt.submitted){retain();return;}
  clock.current={serverAt:attempt.serverAt,monotonicAt:performance.now()};
  let mounted=true, probing=false, expiryRequested=false;
  async function synchronise(){
   if(probing||finished.current)return;
   if(!navigator.onLine){setConnection('offline');return;}
   probing=true;
   try{
    const response=await fetch('/api/tests/centre?session='+encodeURIComponent(attempt.id),{cache:'no-store'});
    if(!response.ok)throw Error('Session unavailable.');
    const data=await response.json();
    if(!mounted)return;
    const anchor=clock.current, monotonicAt=performance.now();
    clock.current={serverAt:Math.max(data.serverAt,anchor?anchor.serverAt+monotonicAt-anchor.monotonicAt:0),monotonicAt};
    if(data.closed){finished.current=true;retain();router.refresh();return;}
    if(data.revision>revision.current&&latest.current!==persisted.current){
     conflictRef.current=true;setConflict(true);
    }else if(data.revision>revision.current&&!conflictRef.current){window.location.reload();return;}
    else if(latest.current!==persisted.current&&!conflictRef.current){void write('save');}
    setConnection('connected');
   }catch{if(mounted)setConnection(navigator.onLine?'reconnecting':'offline');}
   finally{probing=false;}
  }
  const offline=()=>setConnection('offline');
  const tick=()=>{
   const anchor=clock.current;
   const remaining=anchor?remainingSeconds(attempt.deadline,anchor.serverAt,performance.now()-anchor.monotonicAt):0;
   setSeconds(remaining);
   if(!remaining&&!expiryRequested&&navigator.onLine){expiryRequested=true;clearTimeout(pending.current);
    void write('expire').then(saved=>{if(!saved)expiryRequested=false;});}
  };
  const timer=setInterval(tick,1000);
  const probe=setInterval(()=>void synchronise(),20000);
  tick();
  queueMicrotask(()=>{
   if(!mounted)return;
   try{
    const raw=sessionStorage.getItem(draftKey);
    if(raw&&attempt.mode==='exam'){
     const draft:unknown=JSON.parse(raw);
     if(hasRecoveredDraft(draft,revision.current)){
      latest.current=draft.answers;setAnswers(draft.answers);setDirty(true);
     }else{conflictRef.current=true;setConflict(true);}
    }
   }catch{/* Storage access is optional. */}
   void synchronise();
  });
  const protect=(event:BeforeUnloadEvent)=>{
   if(!finished.current&&latest.current!==persisted.current){event.preventDefault();event.returnValue='';}
  };
  window.addEventListener('beforeunload',protect);
  window.addEventListener('online',synchronise);window.addEventListener('offline',offline);
  return()=>{mounted=false;clearInterval(timer);clearInterval(probe);clearTimeout(pending.current);
   window.removeEventListener('beforeunload',protect);window.removeEventListener('online',synchronise);window.removeEventListener('offline',offline);};
 },[attempt.deadline,attempt.id,attempt.mode,attempt.serverAt,attempt.submitted,draftKey,retain,router,write]);

 function change(key:string,value:string){
  latest.current={...latest.current,[key]:value};setAnswers(latest.current);
  retain(latest.current);setDirty(true);
  clearTimeout(pending.current);pending.current=setTimeout(()=>void write('save'),500);
 }
 async function submit(){
  if(attempt.uploadOnly&&seconds!==0&&!files.length){setMessage("Upload an answer sheet before submitting.");return;}
  clearTimeout(pending.current);setBusy(true);
  if(!await write(seconds===0?'expire':'submit'))setBusy(false);
 }
 async function upload(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget,body=new FormData(form);body.set('id',attempt.id);
  setUploading(true);setMessage('');
  try{
   const response=await fetch('/api/tests/centre',{method:'POST',headers:{'x-ca-test-centre':'1'},body});
   const file=await response.json();
   if(!response.ok)throw Error(file.error);
   setFiles(items=>[...items,{id:file.id,mime:file.mime,questionId:file.questionId}]);form.reset();setMessage('Answer sheet saved.');
  }catch(error){setMessage(error instanceof Error?error.message:'Upload failed.');}
  finally{setUploading(false);}
 }
 async function movePage(index:number,offset:number){
  const next=[...files],target=index+offset;
  if(target<0||target>=next.length)return;
  [next[index],next[target]]=[next[target],next[index]];
  setUploading(true);
  try{
   const response=await fetch('/api/tests/centre',{method:'POST',headers:{'Content-Type':'application/json','x-ca-test-centre':'1'},
    body:JSON.stringify({action:'order-scripts',id:attempt.id,order:next.map(file=>file.id)})});
   if(!response.ok)throw Error((await response.json()).error);
   setFiles(next);setMessage("Answer-page order saved.");
  }catch(error){setMessage(error instanceof Error?error.message:"Unable to reorder pages.");}
  finally{setUploading(false);}
 }
 async function saveAndAdvance(){
  if(advancePending.current)return;
  advancePending.current=true;
  setAdvancing(true);
  clearTimeout(pending.current);
  try{
   const snapshot=latest.current;
   if(!await write('save',snapshot)||latest.current!==snapshot)return;
   if(cursor===attempt.questions.length-1)setConfirm(true);
   else navigate(cursor+1);
  }finally{
   advancePending.current=false;setAdvancing(false);
  }
 }
 const disabled=attempt.submitted||seconds===0||busy||conflict;
 const paperOnly=attempt.answeringMode==='handwritten'||attempt.answeringMode==='self-assessment';
 const focused=attempt.mode==='exam'&&!attempt.submitted;
 const answered=(id:string)=>Object.keys(answers).some(key=>(key===id||key.startsWith(id+':'))&&answers[key]?.trim());
 const count=attempt.questions.filter(q=>answered(q.id)).length;
 const responseSummary=paperOnly
  ?attempt.answeringMode==='handwritten'?`${files.length} answer files saved`:'Paper self-assessment'
  :`${count} of ${attempt.questions.length} answered`;
 function navigate(index:number){
  if(index<0||index>=attempt.questions.length)return;
  setCursor(index);setPaletteOpen(false);setVisited(current=>new Set([...current,index]));
 }
 function clearResponse(id:string){
  latest.current=Object.fromEntries(Object.entries(latest.current).filter(([key])=>key!==id&&!key.startsWith(id+':')));
  setAnswers(latest.current);retain(latest.current);setDirty(true);
  clearTimeout(pending.current);pending.current=setTimeout(()=>void write('save'),500);
 }
 return <div className={integrity.workspace} data-focused={focused}>
  <h1>{attempt.title}</h1><p>{attempt.mode==='exam'?'Exam mode':'Practice mode'}</p>
  {attempt.instructions&&<details className={styles.card}><summary>Original examination instructions</summary><p style={{whiteSpace:"pre-wrap"}}>{attempt.instructions}</p></details>}
  {attempt.submitted?
   <section className={styles.card}><h2>{attempt.closeReason==='expired'?'Time expired':'Submitted'}</h2>
    {!attempt.answeringMode&&!attempt.reviewAllowed&&!attempt.resultsPending&&<p>Self-evaluation is available on paid plans.</p>}
    {!attempt.answeringMode&&!attempt.isLive&&<StartTest id={attempt.testId} practice={attempt.reviewAllowed} retry/>}
    {attempt.resultsPending&&<p>Your result will appear after the live mock results are published.</p>}
    {!attempt.resultsPending&&attempt.evaluationState==='evaluation_pending'&&attempt.answeringMode==='handwritten'&&<p>Evaluation pending. Your accepted files are listed below.</p>}
    {attempt.possible>0&&!attempt.resultsPending&&<p>MCQ score {attempt.score} / {attempt.possible}</p>}
    {attempt.answeringMode==="self-assessment"?<p>Record your self-assessed marks below.</p>:
      attempt.answeringMode==="handwritten"?<p>Your uploaded answer sheets are available below. Professional grading is unavailable for this paper.</p>:
      attempt.questions.some(q=>!q.options)&&<p>Written responses and answer sheets are saved for review.</p>}
   </section>:
   <section className={integrity.panel} aria-label="Examination status">
    <div className={integrity.timer}><Icon name="lock" size={17}/><span>Time remaining</span>
      <strong role="timer">{seconds===undefined?'Checking.':`${Math.floor(seconds/3600)}:${String(Math.floor(seconds/60)%60).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`}</strong>
      <progress aria-label="Remaining examination time" max={Math.max(1,attempt.startedAt?(attempt.deadline-attempt.startedAt)/1000:attempt.duration*60)} value={seconds??0}/>
      <small>Server-controlled deadline</small>
    </div>
    <div className={integrity.status} role="status"><Icon name={seconds===0?'lock':connection==='offline'?'cloud-off':connection==='reconnecting'?'redo':'check'} size={19}/>
      <div><strong>{seconds===0?'Deadline reached':conflict?'Response version changed':connection==='offline'?'Connection interrupted':connection==='reconnecting'?'Reconnecting':dirty?'Responses awaiting sync':'All responses saved'}</strong>
      <p>{seconds===0?'Editing is locked. Only responses accepted by the server count.':conflict?'Another session has newer responses. Reload the server copy to continue.':dirty?'Changes on this device are pending until the server accepts them.':'The timer continues during connection interruptions.'}</p></div>
    </div>
    {!attempt.uploadOnly&&(conflict?<button type="button" onClick={()=>{retain();window.location.reload();}}>Load saved server responses</button>:
    <button disabled={disabled||connection!=='connected'} onClick={()=>void write('save')}>Save answers</button>)}
    {focused&&<button type="button" id="exam-submit" className={integrity.finish} disabled={busy||uploading} onClick={()=>{setConfirm(true);requestAnimationFrame(()=>document.getElementById('exam-submission-heading')?.focus());}}>Submit test</button>}
   </section>}
  <div className={focused?integrity.paperLayout:undefined}>
  <aside className={integrity.palette} data-expanded={paletteOpen}><h2>Question palette</h2>
   {focused&&<button type="button" className={integrity.paletteToggle} aria-expanded={paletteOpen} aria-controls="exam-palette" onClick={()=>setPaletteOpen(value=>!value)}>Question palette <span>{responseSummary}</span></button>}
   <div className={integrity.paletteContent} id="exam-palette">
   <nav className={integrity.navigator} aria-label="Examination questions">{attempt.questions.map((q,index)=>{
    const state=review.has(index)?"Review":answered(q.id)?"Answered":visited.has(index)?paperOnly?"Visited":"Unanswered":"Not visited";
    return focused?<button type="button" key={q.id} data-state={state} aria-current={cursor===index?"step":undefined}
      aria-label={`Question ${q.originalNumber??index+1}, ${state}`} disabled={advancing} onClick={()=>navigate(index)}>{q.originalNumber??index+1}</button>:
     <a key={q.id} href={'#question-'+q.id}>{q.originalNumber??index+1}</a>;
   })}</nav><p>{responseSummary}</p>
   {!paperOnly&&<progress aria-label="Questions answered" value={count} max={Math.max(attempt.questions.length,1)}/>}
   </div>
  </aside>
  <div className={integrity.questions}>{attempt.questions.map((q,index)=>(!focused||index===cursor)&&<section key={q.id} className={styles.card} id={'question-'+q.id}>
   <h2>{q.originalNumber??`${index+1}.`} {q.title}</h2><p>{q.marks} marks</p><QuestionBlocks blocks={q.caseStudy}/>
   {q.structured&&(attempt.answeringMode==="digital"&&q.options?q.structured.map(part=><div key={part.key}>
    {part.scenario&&<StructuredBlocks blocks={part.scenario}/>}<StructuredBlocks blocks={part.blocks}/>
   </div>):<div className={attempt.answeringMode==="digital"?integrity.writtenWorkspace:undefined}>
    <div><StructuredParts parts={q.structured} hideRootHeading/></div>
    {attempt.answeringMode==="digital"&&<div>{examWrittenParts(q.structured).map(part=><section key={part.key}>
     <ExamResponseEditor label={`Answer ${part.label}`} disabled={disabled||q.locked} value={answers[q.id+':'+part.key]??''} onChange={value=>change(q.id+':'+part.key,value)}/>
    </section>)}</div>}
   </div>)}

   {q.parts.map(part=><div key={part.label} className={focused&&!q.options?integrity.writtenWorkspace:undefined}><div><h3>{part.label}{part.choice?' / Choose one from '+part.choice:''}</h3>
    <QuestionBlocks blocks={part.prompt}/></div>
    {!q.options&&(!attempt.answeringMode||attempt.answeringMode==="digital")&&(attempt.mode==='exam'?<ExamResponseEditor label={`Answer ${part.label}`} disabled={disabled||q.locked} value={answers[q.id+':'+part.label]??''} onChange={value=>change(q.id+':'+part.label,value)}/>:
      <label className={styles.full}>Answer {part.label}<textarea className={styles.simpleText} maxLength={4000} disabled={disabled||q.locked} value={answers[q.id+':'+part.label]??''} onChange={e=>change(q.id+':'+part.label,e.target.value)}/></label>)}
   </div>)}
   {q.options&&<fieldset disabled={disabled||q.locked||paperOnly} className={integrity.options}><legend>{paperOnly?"Answer options":"Select one answer"}</legend>
    {q.options.map((option,i)=><div key={i}><label>{paperOnly?<span>{String.fromCharCode(65+i)}.</span>:<input type="radio" name={q.id} checked={answers[q.id]===String(i)} onChange={()=>change(q.id,String(i))}/>} {option}
      {q.structured?.[0]?.options[i]&&<StructuredBlocks blocks={q.structured[0].options[i].blocks}/>}</label></div>)}
   </fieldset>}
   {!attempt.uploadOnly&&attempt.mode==='practice'&&attempt.reviewAllowed&&!attempt.submitted&&!q.locked&&
    <button type="button" disabled={disabled} onClick={async()=>{
     clearTimeout(pending.current);setBusy(true);
     if(!await write('lock-question',latest.current,q.id))setBusy(false);
    }}>Submit question for review</button>}
   {q.review&&(q.options?<p>Correct answer: {q.options[q.review.correct??-1]}</p>:
    <CentreReview attemptId={attempt.id} questionId={q.id} review={q.review}/>)}
   {q.review&&!q.options&&q.parts.some(part=>attempt.answers[q.id+':'+part.label]?.trim())&&
    <CentreAiFeedback attemptId={attempt.id} questionId={q.id} parts={q.review.parts}/>}
  </section>)}
  {focused&&<div className={integrity.actions}>
   <button type="button" disabled={advancing||cursor===0} onClick={()=>navigate(cursor-1)}>Previous</button>
   <button type="button" disabled={disabled} aria-pressed={review.has(cursor)} onClick={()=>setReview(current=>{const next=new Set(current);if(next.has(cursor))next.delete(cursor);else next.add(cursor);return next;})}>Mark for Review</button>
   {!attempt.uploadOnly&&attempt.questions[cursor]&&<button type="button" disabled={disabled||!answered(attempt.questions[cursor].id)} onClick={()=>clearResponse(attempt.questions[cursor].id)}>Clear response</button>}
   {!attempt.uploadOnly&&<button type="button" className={integrity.primary} disabled={disabled||advancing} onClick={()=>void saveAndAdvance()}>{cursor===attempt.questions.length-1?"Save & finish":"Save & next"}</button>}
   <button type="button" disabled={advancing||cursor>=attempt.questions.length-1} onClick={()=>navigate(cursor+1)}>Next</button>
  </div>}
  </div></div>
  {(!attempt.answeringMode||attempt.answeringMode==="handwritten")&&<section className={styles.card}><h2>Handwritten answer sheets</h2>
   <p>Upload a complete answer book or attach pages to a question. Transfers must finish before the examination deadline.</p>
   {files.length>0&&<ol className={integrity.uploads}>{files.map((file,i)=>{
    const url='/api/tests/centre?file='+encodeURIComponent(file.id);
    const questionIndex=attempt.questions.findIndex(q=>q.id===file.questionId);
    return <li key={file.id}>
     {file.mime.startsWith('image/')&&<Image src={url+'&preview=1'} width={150} height={130} alt={`Answer page ${i+1}`} unoptimized/>}
     <strong>Page {i+1}</strong><p>{questionIndex<0?'Answer book':`Question ${attempt.questions[questionIndex].originalNumber??questionIndex+1}`}</p>
     <button type="button" aria-expanded={preview===file.id} onClick={()=>setPreview(preview===file.id?null:file.id)}>Preview</button> <a href={url}>Download</a>
     {!disabled&&<div className={integrity.actions}><button type="button" disabled={uploading||i===0} onClick={()=>void movePage(i,-1)}>Earlier</button>
      <button type="button" disabled={uploading||i===files.length-1} onClick={()=>void movePage(i,1)}>Later</button></div>}
    </li>;
   })}</ol>}
   {preview&&<iframe className={integrity.filePreview} title="Private answer sheet preview" sandbox="" src={'/api/tests/centre?file='+encodeURIComponent(preview)+'&preview=1'}/>}
   {!attempt.submitted&&<form onSubmit={upload} className={styles.row}>
    <label>PDF, JPEG or PNG up to 8 MB<input type="file" name="file" accept="application/pdf,image/jpeg,image/png" required disabled={disabled||uploading||files.length>=5}/></label>
    <label>Attach to <select name="questionId" disabled={disabled||uploading}><option value="">Complete answer book</option>
     {attempt.questions.map((q,i)=><option key={q.id} value={q.id}>Question {q.originalNumber??i+1}</option>)}</select></label>
    <button disabled={disabled||uploading||files.length>=5}>{uploading?'Uploading...':'Upload answer sheet'}</button>
   </form>}
  </section>}
  {!attempt.submitted&&(!focused||confirm)&&<div className={integrity.actions}>
   {!confirm?<button type="button" className={integrity.primary} disabled={busy||uploading} onClick={()=>setConfirm(true)}>Finish examination</button>:
    <section className={integrity.confirm} aria-label="Confirm submission"><h2 id="exam-submission-heading" tabIndex={-1}>Submit your examination?</h2>
     <p>{attempt.uploadOnly?`${files.length} answer ${files.length===1?"file":"files"} uploaded. Submission locks your answer sheets.`:<>{count} answered · {attempt.questions.length-count} unanswered · {review.size} marked for review. Submission locks your responses.</>}</p>
     {attempt.uploadOnly&&seconds!==0&&!files.length&&<p>Upload an answer sheet before submitting.</p>}
     <button type="button" disabled={busy} onClick={()=>{setConfirm(false);document.getElementById('exam-submit')?.focus();}}>Return to questions</button>
     <button type="button" className={integrity.primary} disabled={busy||uploading||conflict||(attempt.uploadOnly&&seconds!==0&&!files.length)} onClick={()=>void submit()}>{seconds===0?'Finalise saved responses':'Confirm submission'}</button>
    </section>}
  </div>}
  <p role="status">{message}</p>
 </div>;
}
