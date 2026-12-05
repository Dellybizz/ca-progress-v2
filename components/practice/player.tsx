"use client";

import Link from "next/link";
import Image from "next/image";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "@/components/ui/icon";
import { StructuredParts } from "@/components/questions/structured-question";
import { browserTransferApi, runQueuedUpload, type QueuedUpload } from "@/lib/resources/transfer-client";
import { forgetUpload, queueUpload, saveUpload, uploadQueue, uploadSource } from "@/lib/resources/transfer-queue";
import type { AcademicPart } from "@/lib/academic/question-bank/server.mjs";
import type { PlayerModel, PracticeAnswer, SelfAssessment, SolutionStatus } from "@/lib/academic/practice-player/service.mjs";
import { AssessmentCard, SolutionPanel, SolutionUnavailable } from "./solution";
import { insightsHref } from "./destinations";
import styles from "./player.module.css";


type Action=(action:string,input?:Record<string,unknown>)=>Promise<Record<string,unknown>>;
type Pending={row:QueuedUpload;progress:number;error?:string};


function showSharedScenarios(parts:AcademicPart[]) {
  const seen=new Set<string>();
  function visit(part:AcademicPart):AcademicPart {
    const key=part.scenario?JSON.stringify(part.scenario):null;
    const scenario=key&&seen.has(key)?null:part.scenario;
    if(key) seen.add(key);
    return {...part,scenario,children:part.children.map(visit)};
  }
  return parts.map(visit);
}

function Handwritten({ action, files, owner, itemId, locked, onBusy }: {
  action:Action;files:PlayerModel["attachments"];owner:string;itemId:string;locked:boolean;onBusy:(busy:boolean)=>void;
}) {
  const [pending,setPending]=useState<Pending[]>([]);
  const [running,setRunning]=useState(false);
  const [error,setError]=useState("");
  const [preview,setPreview]=useState<string|null>(null);
  const scope="practice:"+itemId;
  useEffect(()=>{
    let mounted=true;
    void uploadQueue(owner,scope).then(rows=>{
      if(mounted)setPending(rows.map(row=>({row,progress:row.progress,error:row.error??"Upload pending. Retry when connected."})));
    }).catch(()=>{if(mounted)setError("Saved uploads on this device could not be loaded.");});
    return ()=>{mounted=false;};
  },[owner,scope]);
  const update=(id:string,values:Partial<Pending>)=>setPending(old=>old.map(item=>item.row.id===id?{...item,...values}:item));
  async function upload(item:Pending) {
    const {row}=item;
    const controller=new AbortController();
    try {
      if(!row.resourceId) {
        const file=await uploadSource(row);
        if(!file) throw new Error("This device no longer has the file. Remove it and add the original again.");
        await runQueuedUpload(row,file,{
        api:browserTransferApi,signal:controller.signal,save:value=>saveUpload(value,undefined,scope),
        onProgress:progress=>update(row.id,{progress,error:undefined}),
        });
      }
      if(!row.resourceId) throw new Error("Missing upload receipt");
      await action("attach",{resourceId:row.resourceId});
      await action("done");
      await forgetUpload(row,scope);
      setPending(old=>old.filter(value=>value.row.id!==row.id));
    } catch(error) {
      update(row.id,{error:error instanceof Error?error.message:"Upload failed. Retry to continue."});
    }
  }
  async function add(list:FileList|null) {
    if(!list||running||locked) return;
    setError("");setRunning(true);onBusy(true);
    try {
      for(const file of Array.from(list).slice(0,Math.max(0,20-files.length-pending.length))) {
        if(file.type!=="application/pdf"||file.size<=0) {setError("Choose an answer PDF.");continue;}
        const row=await queueUpload(owner,file,{filename:file.name,mimeType:file.type,sizeBytes:file.size,title:file.name.slice(0,160),visibility:"private"},scope);
        const item={row,progress:0};setPending(old=>[...old,item]);await upload(item);
      }
    } catch(error) {setError(error instanceof Error?error.message:"One of the selected files could not be read.");}
    finally {setRunning(false);onBusy(false);}
  }
  async function retry(item:Pending){setRunning(true);onBusy(true);try{await upload(item);}finally{setRunning(false);onBusy(false);}}
  async function move(index:number,delta:number){
    const previous=files.map(file=>file.id),ordered=[...previous];const next=index+delta;
    if(next<0||next>=ordered.length)return;
    [ordered[index],ordered[next]]=[ordered[next],ordered[index]];
    try {await action("reorder",{resources:ordered,previous});}catch(error){setError((error as Error).message);}
  }
  const current=files.find(file=>file.id===preview),currentIndex=files.findIndex(file=>file.id===preview);
  return <div className={styles.work}>
    <h3>My Handwritten Answer</h3><p>{files.length} private {files.length===1?"file":"files"} saved.</p>
    {!locked&&<div className={styles.actions}>
      <label className={styles.button}><span className={styles.uploadIcon}><Icon name="download" size={17}/></span> Choose answer PDF<input className={styles.hidden} type="file" accept="application/pdf" disabled={running}
        onChange={event=>{void add(event.currentTarget.files);event.currentTarget.value="";}}/></label>
    </div>}
    {error&&<p role="alert">{error}</p>}
    {pending.map(item=><div key={item.row.id} className={styles.file}><span>{item.row.descriptor.filename}</span>
      {item.error?<><small role="status">{item.error}</small><button disabled={running||locked} onClick={()=>void retry(item)}>Retry</button>
        <button disabled={running} onClick={()=>void forgetUpload(item.row,scope).then(()=>setPending(old=>old.filter(value=>value.row.id!==item.row.id)))
          .catch(()=>setError("The pending upload could not be removed."))}>Remove</button></>
        : <progress aria-label={`Uploading ${item.row.descriptor.filename}`} value={item.progress} max={100}/>}</div>)}
    {files.length>0&&<ol className={styles.fileList}>{files.map((file,index)=><li className={styles.file} key={file.id}>
      <button type="button" className={styles.attachmentPreview} aria-pressed={preview===file.id} onClick={()=>setPreview(file.id)}>
        {file.mimeType.startsWith("image/")?<Image width={132} height={150} unoptimized alt="" src={`/api/resources/${file.id}/access?preview=1`}/>:
          <Icon name="notes" size={32}/>}
        <span>{index+1}. {file.title}</span>
      </button>
      {!locked&&<div className={styles.actions}><button disabled={!index||running} aria-label={`Move ${file.title} earlier`} onClick={()=>void move(index,-1)}>↑</button>
        <button disabled={index===files.length-1||running} aria-label={`Move ${file.title} later`} onClick={()=>void move(index,1)}>↓</button>
        <button disabled={running} onClick={()=>{void action("detach",{resourceId:file.id}).catch(error=>setError(error.message));}}>Remove</button></div>}
    </li>)}</ol>}
    {current&&<section className={styles.work} aria-label="Private attachment preview">
      <div className={styles.actions}><button disabled={currentIndex===0} onClick={()=>setPreview(files[currentIndex-1].id)}>Previous file</button>
        <button disabled={currentIndex===files.length-1} onClick={()=>setPreview(files[currentIndex+1].id)}>Next file</button>
        <button onClick={()=>setPreview(null)}>Close preview</button></div>
      {current.mimeType==="application/pdf"?<iframe className={styles.comparisonPdf} title={`Private preview of ${current.title}`}
        src={`/api/resources/${current.id}/access?preview=1`}/>:
        <Image width={600} height={720} unoptimized className={styles.attachmentFull} alt={current.title} src={`/api/resources/${current.id}/access?preview=1`}/>}
      <Link href={`/resources/${current.id}/view`}>Open full resource viewer</Link>
    </section>}
  </div>;
}

type QuestionView={model:PlayerModel;bookmarked:boolean};

async function readQuestion(sessionId:string,ordinal:number,signal?:AbortSignal):Promise<QuestionView>{
  const response=await fetch("/api/academic/practice-player",{
    method:"POST",headers:{"Content-Type":"application/json","x-ca-practice-player":"1"},
    body:JSON.stringify({action:"read",sessionId,ordinal}),signal,
  });
  const payload=await response.json();
  if(!response.ok)throw new Error(payload.error??"Could not open this question.");
  return payload as QuestionView;
}

export function PracticePlayer({model,owner,bookmarked,initialUpload=false}:QuestionView&{owner:string;initialUpload?:boolean}) {
  const [view,setView]=useState<QuestionView>({model,bookmarked});
  const [cache,setCache]=useState(()=>new Map([[model.item.ordinal,{model,bookmarked}]]));
  const [preloadFailed,setPreloadFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [navigationError,setNavigationError]=useState("");
  const loaded=useRef(new Set([model.item.ordinal]));
  const sessionId=model.session.id;
  const ordinal=view.model.item.ordinal;

  useEffect(()=>{
    const controller=new AbortController();
    const position=model.items.findIndex(row=>row.ordinal===model.item.ordinal);
    const queue=[...model.items.slice(position+1),...model.items.slice(0,position).reverse()]
      .filter(row=>!loaded.current.has(row.ordinal));
    async function preload(){
      while(queue.length&&!controller.signal.aborted){
        const next=queue.shift();
        if(!next)return;
        try{
          const entry=await readQuestion(sessionId,next.ordinal,controller.signal);
          if(controller.signal.aborted)return;
          loaded.current.add(next.ordinal);
          setCache(previous=>new Map(previous).set(next.ordinal,entry));
        }catch{
          if(!controller.signal.aborted)setPreloadFailed(true);
        }
      }
    }
    for(let worker=0;worker<Math.min(4,queue.length);worker++)void preload();
    return ()=>controller.abort();
  },[model.items,model.item.ordinal,retry,sessionId]);

  function switchQuestion(target:number){
    const next=cache.get(target);
    if(!next||target===ordinal)return;
    const url=new URL(window.location.href);
    url.searchParams.set("question",String(target));
    url.searchParams.delete("work");
    window.history.replaceState(null,"",url);
    setNavigationError("");
    setView({bookmarked:next.bookmarked,model:{
      ...next.model,session:view.model.session,items:view.model.items,
    }});
  }

  async function refreshQuestion(){
    try{
      const fresh=await readQuestion(sessionId,ordinal);
      setView(fresh);
      setCache(previous=>{
        const updated=new Map(previous).set(ordinal,fresh);
        for(const [key,entry] of updated){
          if(entry.model.item.questionId===fresh.model.item.questionId){
            updated.set(key,{...entry,bookmarked:fresh.bookmarked});
          }
        }
        return updated;
      });
    }catch{
      setNavigationError("Your change was saved. The question status could not be refreshed.");
    }
  }

  return <PracticeQuestion key={view.model.item.id} {...view} owner={owner}
    initialUpload={initialUpload&&view.model.item.id===model.item.id}
    readyQuestions={cache} navigationError={navigationError} onSwitch={switchQuestion}
    preloadFailed={preloadFailed} onRetry={()=>{setPreloadFailed(false);setRetry(value=>value+1);}}
    refreshQuestion={refreshQuestion}/>;
}

function PracticeQuestion({model,owner,bookmarked,initialUpload,readyQuestions,navigationError,onSwitch,preloadFailed,onRetry,refreshQuestion}:
  QuestionView&{owner:string;initialUpload:boolean;readyQuestions:ReadonlyMap<number,QuestionView>;navigationError:string;
    onSwitch:(target:number)=>void;preloadFailed:boolean;onRetry:()=>void;refreshQuestion:()=>Promise<void>}) {
  const {session,item,items,question}=model;
  const questionDialog=useRef<HTMLDialogElement>(null);
  const submissionDialog=useRef<HTMLDialogElement>(null);
  const [uploadForm,setUploadForm]=useState(initialUpload);
  const [uploading,setUploading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [answer,setAnswer]=useState<PracticeAnswer|null>(null);
  const [assessment,setAssessment]=useState<SelfAssessment|null>(null);
  const [solutionStatus,setSolutionStatus]=useState<SolutionStatus|null>(null);
  const [answerOpen,setAnswerOpen]=useState(false);
  const [answerError,setAnswerError]=useState("");
  const answerHeading=useRef<HTMLHeadingElement>(null);
  const showAnswerButton=useRef<HTMLButtonElement>(null);
  const beforeAnswerScroll=useRef(0);
  const restoreQuestionScroll=useRef(false);
  const readingPane=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const pane=readingPane.current;
    if(!pane)return;
    const scrollPane=pane;
    const tables=Array.from(pane.querySelectorAll<HTMLTableElement>("table[data-question-table]"));
    if(!tables.length)return;

    // The horizontal overflow wrapper keeps wide tables usable on narrow screens.
    // Offset the real headers against the vertical reading pane, within each table.
    function pinHeadings(){
      const top=scrollPane.getBoundingClientRect().top;
      const offsets=tables.map(table=>{
        const header=table.tHead;
        const body=table.tBodies[0];
        if(!header||!body)return null;
        const height=header.offsetHeight;
        const bounds=body.getBoundingClientRect();
        return {header,offset:Math.max(0,Math.min(top-bounds.top+height,bounds.height))};
      });
      for(const entry of offsets)if(entry)entry.header.style.translate=entry.offset?`0 ${entry.offset}px`:"";
    }
    const observer=new ResizeObserver(pinHeadings);
    observer.observe(pane);
    for(const table of tables)observer.observe(table);
    pane.addEventListener("scroll",pinHeadings,{passive:true});
    pinHeadings();
    return ()=>{observer.disconnect();pane.removeEventListener("scroll",pinHeadings);};
  },[question]);
  useLayoutEffect(()=>{
    const dialog=questionDialog.current;
    const submission=submissionDialog.current;
    if(dialog&&!dialog.open)dialog.showModal();
    if(initialUpload&&!submission?.open)submission?.showModal();
    return ()=>{submission?.close();dialog?.close();};
  },[initialUpload]);
  useEffect(()=>{
    if(answerOpen){
      answerHeading.current?.focus({preventScroll:true});
      return;
    }
    if(!restoreQuestionScroll.current)return;
    const pane=readingPane.current;
    const dialog=questionDialog.current;
    if(!pane||!dialog)return;
    const restore=()=>{pane.scrollTop=beforeAnswerScroll.current;};
    restore();
    // The desktop pane can reflow until its width transition finishes.
    const finish=(event:TransitionEvent)=>{
      if(event.target===dialog&&event.propertyName==="width")restore();
    };
    dialog.addEventListener("transitionend",finish);
    if(!showAnswerButton.current?.disabled)showAnswerButton.current?.focus({preventScroll:true});
    else questionHeading.current?.focus({preventScroll:true});
    restoreQuestionScroll.current=false;
    return ()=>dialog.removeEventListener("transitionend",finish);
  },[answerOpen]);
  const [clock,setClock]=useState(()=>Date.now());
  const active=session.state==="active";
  const opening=useRef<string|null>(null);
  const questionHeading=useRef<HTMLHeadingElement>(null);
  const questionRail=useRef<HTMLElement>(null);
  const currentQuestionButton=useRef<HTMLButtonElement>(null);
  const currentIndex=items.findIndex(row=>row.ordinal===item.ordinal);
  const questionNumber=currentIndex+1;
  const previousQuestion=items[currentIndex-1];
  const nextQuestion=items[currentIndex+1];
  useEffect(()=>{
    const rail=questionRail.current;
    const button=currentQuestionButton.current;
    if(!rail||!button)return;
    const viewport=rail.getBoundingClientRect();
    const selected=button.getBoundingClientRect();
    if(selected.top<viewport.top)rail.scrollTop+=selected.top-viewport.top-4;
    else if(selected.bottom>viewport.bottom)rail.scrollTop+=selected.bottom-viewport.bottom+4;
  },[questionNumber]);
  const [opened,setOpened]=useState(false);
  const action:Action=async(name,values={})=>{
    if(!navigator.onLine) throw new Error("You're offline. Reconnect and try this action again.");
    const response=await fetch("/api/academic/practice-player",{method:"POST",headers:{"Content-Type":"application/json","x-ca-practice-player":"1"},
      body:JSON.stringify({sessionId:session.id,ordinal:item.ordinal,action:name,requestKey:crypto.randomUUID(),...values})});
    const result=await response.json();
    if(!response.ok) throw new Error(result.error??"Try again.");
    if(!["open","reveal"].includes(name)) await refreshQuestion();
    return result;
  };
  useEffect(()=>{
    if(!active||opened)return;
    const controller=new AbortController();
    const requestKey=opening.current??=crypto.randomUUID();
    const record=()=>void fetch("/api/academic/practice-player",{method:"POST",signal:controller.signal,headers:{"Content-Type":"application/json","x-ca-practice-player":"1"},
      body:JSON.stringify({sessionId:session.id,ordinal:item.ordinal,action:"open",requestKey})}).then(response=>{if(response.ok)setOpened(true);}).catch(()=>{});
    record();window.addEventListener("online",record);
    return ()=>{controller.abort();window.removeEventListener("online",record);};
  },[active,opened,session.id,item.ordinal]);
  useEffect(()=>{
    if(!session.timerStartedMs)return;
    const timer=setInterval(()=>setClock(Date.now()),1000);
    return ()=>clearInterval(timer);
  },[session.timerStartedMs]);
  useEffect(()=>{
    if(!uploading)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[uploading]);
  const protectNavigation=(event:{preventDefault():void})=>{
    if(!uploading)return;
    event.preventDefault();
    setMessage("Wait for your work to save before leaving this question.");
    questionHeading.current?.focus();
  };
  const run=async(name:string,values:Record<string,unknown>={})=>{
    setBusy(true);setMessage("");
    try {
      await action(name,values);
      if(name==="done")setMessage("Marked as done. No score recorded.");
      return true;
    }catch(error){setMessage((error as Error).message);return false;}
    finally{setBusy(false);}
  };
  const showAnswer=async()=>{
    beforeAnswerScroll.current=readingPane.current?.scrollTop??0;
    setAnswer(null);
    setAssessment(null);
    setSolutionStatus(null);
    setAnswerError("");
    setBusy(true);
    setAnswerOpen(true);
    try{
      const result=await action("reveal");
      setAnswer((result.answer as PracticeAnswer|undefined)??null);
      setAssessment((result.assessment as SelfAssessment|undefined)??null);
      setSolutionStatus((result.solutionStatus as SolutionStatus|undefined)??null);
    }catch(error){
      setAnswerError((error as Error).message);
    }finally{
      setBusy(false);
    }
  };
  const closeAnswer=()=>{
    restoreQuestionScroll.current=true;
    setAnswerOpen(false);
  };
  const go=(ordinal:number)=>{
    if(ordinal===item.ordinal||!items.some(row=>row.ordinal===ordinal))return;
    if(uploading||busy){setMessage("Wait for your work to save before moving to another question.");return;}
    onSwitch(ordinal);
  };
  const progress=items.filter(entry=>entry.done||entry.submitted).length;
  const seconds=Math.floor((session.elapsedMs+(session.timerStartedMs?Math.max(0,clock-session.timerStartedMs):0))/1000);
  const time=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;
  const statusText=message||navigationError;
  const status=statusText&&<p className={styles.notice} role="status">{statusText}</p>;
  const showSubmission=(upload=false)=>{
    setMessage("");
    setUploadForm(upload);
    submissionDialog.current?.showModal();
  };
  const closeSubmission=()=>{if(!busy&&!uploading)submissionDialog.current?.close();};
  const closeQuestion=()=>{
    if(busy||uploading)return;
    questionDialog.current?.close();
  };
  return <div className={styles.player}>
    <header className={styles.header}><div><Link href="/practice/question-bank" onNavigate={protectNavigation}>Question Bank</Link><h1><Icon name="book" size={21}/> Practice Session</h1></div>
      <div className={styles.actions}><button disabled={busy||!active} aria-pressed={bookmarked} onClick={()=>void run("bookmark",{active:!bookmarked})}><Icon name="book" size={16}/>{bookmarked?"Saved":"Save"}</button>
        {active&&<button disabled={busy||uploading} onClick={()=>void run("pause")}>Pause session</button>}
        {session.state==="paused"&&<button className={styles.primary} disabled={busy} onClick={()=>void run("resume")}>Resume session</button>}
        <button disabled={busy||!active} onClick={()=>void run("timer",{active:!session.timerStartedMs})}>{session.timerStartedMs?`Pause timer · ${time}`:seconds?`Resume timer · ${time}`:"Start timer"}</button></div></header>
    <div className={styles.progress}><span>Question {questionNumber} of {items.length}</span><span>{progress} completed</span></div>
    <progress aria-label="Practice completion" value={progress} max={items.length}/>
    <div className={styles.actions}>
      <button className={styles.primary} onClick={()=>questionDialog.current?.showModal()}>Open question</button>
      <Link href={insightsHref(item.questionId,item.revision,session.targetAttemptId??"")} onNavigate={protectNavigation}>Question Insights</Link>
      {!active&&<Link href="/practice/history">Practice History</Link>}
    </div>

    <dialog ref={questionDialog} className={styles.questionDialog} data-answer-open={answerOpen} aria-labelledby="practice-session-title"
      onCancel={event=>{event.preventDefault();if(answerOpen)closeAnswer();else closeQuestion();}}>
      <div className={styles.questionShell}>
        <header className={styles.modalHeader}>
          <div className={styles.modalTitle}>
            <h2 id="practice-session-title" ref={questionHeading} tabIndex={-1}>Question {questionNumber} <small>of {items.length}</small></h2>
            {question?.marksHalf!=null&&<div className={styles.questionMeta}><strong>{question.marksHalf/2} marks</strong></div>}
          </div>
          <button ref={showAnswerButton} className={styles.outlineButton} type="button" aria-expanded={answerOpen} aria-controls="practice-answer-viewer"
            disabled={!question||busy} onClick={()=>answerOpen?closeAnswer():void showAnswer()}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/></svg>
            {answerOpen?"Hide Answer":"Show Answer"}
          </button>
          <button className={styles.closeButton} aria-label="Close question" disabled={busy||uploading} onClick={closeQuestion}><Icon name="close" size={15}/></button>
        </header>

        <div className={styles.questionLayout}>
          <nav ref={questionRail} className={styles.questionRail} aria-label="Jump to question">
            {items.map((row,index)=><button key={row.ordinal} type="button"
              ref={index===currentIndex?currentQuestionButton:undefined}
              aria-label={`Question ${index+1}${row.done||row.submitted?", completed":""}`}
              aria-current={index===currentIndex?"step":undefined}
              data-complete={Boolean(row.done||row.submitted)} disabled={busy||uploading||!readyQuestions.has(row.ordinal)}
              onClick={()=>go(row.ordinal)}>{index+1}</button>)}
          </nav>
          <div ref={readingPane} className={styles.modalBody} tabIndex={0} role="region" aria-label="Question reading area">
            {status}
            {readyQuestions.size<items.length&&<p className={styles.notice} role="status">
              {preloadFailed?<><span>Some questions could not load. </span><button type="button" onClick={onRetry}>Retry</button></>:
                <>Preparing questions · {readyQuestions.size} of {items.length} ready</>}
            </p>}
            <section className={styles.questionPaper} aria-label="Question">
              <div className={styles.paperContent}>
                {model.instructions.length>0&&<details className={styles.instructions}><summary>Original instructions</summary>
                  {model.instructions.map((line,index)=><p key={index}>{line}</p>)}</details>}
                {question?<StructuredParts parts={showSharedScenarios(question.parts)} hideRootHeading isCorrect={(part,option)=>
                  answerOpen&&(answer?.keys.some(key=>key.partKey===part&&key.optionKey===option)??false)}/>:
                  <p>This question revision is currently unavailable.</p>}
              </div>
            </section>
          </div>

        </div>

        <footer className={styles.modalFooter}>
          <button type="button" disabled={!previousQuestion||busy||uploading||!readyQuestions.has(previousQuestion.ordinal)} onClick={()=>previousQuestion&&go(previousQuestion.ordinal)}><span className={styles.previousIcon}><Icon name="arrow" size={16}/></span> Previous</button>
          <div className={styles.actions}>
            {(Boolean(question)&&active||model.attachments.length>0)&&<button type="button" className={styles.primary}
              disabled={busy||uploading} onClick={()=>showSubmission(!active)}><Icon name="check" size={17}/> {active?"Submit":"View upload"}</button>}
            {nextQuestion?<button type="button" className={styles.outlineButton} disabled={busy||uploading||!readyQuestions.has(nextQuestion.ordinal)} onClick={()=>go(nextQuestion.ordinal)}>Next <Icon name="arrow" size={16}/></button>:
              active&&<button type="button" className={styles.outlineButton} disabled={busy||uploading} onClick={()=>void run("finish").then(saved=>{if(saved)questionDialog.current?.close();})}>Finish session</button>}
          </div>
        </footer>
      </div>
      <aside id="practice-answer-viewer" className={styles.answerViewer} aria-labelledby="practice-answer-title" inert={!answerOpen}>
        <header className={styles.answerHeader}>
          <h2 id="practice-answer-title" ref={answerHeading} tabIndex={-1}>Answer Viewer</h2>
          <button type="button" aria-label="Close answer viewer" onClick={closeAnswer}><Icon name="close" size={16}/></button>
        </header>
        <div className={styles.answerBody} tabIndex={0} role="region" aria-label="Answer reading area">
          {answerError&&<p className={styles.notice} role="alert">{answerError}</p>}
          {!answer&&!solutionStatus&&!answerError&&answerOpen&&<p role="status">Loading answer…</p>}
          {solutionStatus&&<SolutionUnavailable status={solutionStatus} canContinue={!busy&&!uploading}
            onContinue={closeAnswer}/>}
          {answer&&question&&<>
            <SolutionPanel question={question} answer={answer} compare={false} onCompare={()=>showSubmission(true)}/>
            <AssessmentCard key={answer.id} initial={assessment} maxHalf={question.marksHalf} save={async(values)=>{
              setBusy(true);
              try{await action("assess",{...values,answerId:answer.id});}finally{setBusy(false);}
            }}/>
          </>}
        </div>
      </aside>
    </dialog>

    <dialog ref={submissionDialog} className={styles.submissionDialog} aria-labelledby="submission-title"
      onCancel={event=>{event.preventDefault();closeSubmission();}}>
      <header className={styles.submissionHeader}>
        <Icon name={uploadForm?"book":"notes"} size={24}/>
        <h2 id="submission-title">{uploadForm?"Submit Answer PDF":"Choose submission method"}</h2>
        <button className={styles.closeButton} aria-label="Close submission" disabled={busy||uploading} onClick={closeSubmission}><Icon name="close" size={15}/></button>
      </header>
      <div className={styles.submissionBody}>
        {status}
        {uploadForm?<Handwritten action={action} files={model.attachments} owner={owner} itemId={item.id} locked={!active} onBusy={setUploading}/>:
          <><p>You can either mark this question as completed without uploading, or submit a handwritten answer PDF.</p>
            <div className={styles.submissionChoices}>
              <button type="button" className={styles.doneChoice} disabled={busy||Boolean(item.done||item.submitted)}
                onClick={()=>void run("done").then(saved=>{if(saved)submissionDialog.current?.close();})}>
                <span className={styles.checkCircle}><Icon name="check" size={16}/></span>{item.done||item.submitted?"Marked as Done":"Mark as Done"}
              </button>
              <button type="button" className={styles.uploadChoice} onClick={()=>setUploadForm(true)}>
                <span className={styles.uploadIcon}><Icon name="download" size={23}/></span>Submit Answer PDF
              </button>
            </div>
          </>}
      </div>
      <footer className={styles.submissionFooter}>
        <button type="button" className={styles.outlineButton} disabled={busy||uploading} onClick={closeSubmission}>{uploadForm?"Close":"Cancel"}</button>
      </footer>
    </dialog>
  </div>;
}
