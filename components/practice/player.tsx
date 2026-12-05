"use client";

import Link from "next/link";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/ui/icon";
import { StructuredBlocks } from "@/components/questions/structured-question";
import { NoteEditor, type NoteEditorProps } from "@/components/resources/note-editor";
import { browserTransferApi, runQueuedUpload, type QueuedUpload } from "@/lib/resources/transfer-client";
import { forgetUpload, queueUpload, saveUpload, uploadQueue, uploadSource } from "@/lib/resources/transfer-queue";
import type { AcademicPart } from "@/lib/academic/question-bank/server.mjs";
import type { PlayerModel, PracticeAnswer, SelfAssessment, SolutionStatus } from "@/lib/academic/practice-player/service.mjs";
import { AssessmentCard, SolutionPanel, SolutionUnavailable } from "./solution";
import { insightsHref } from "./destinations";
import styles from "./player.module.css";

const ExamResponseEditor = dynamic(() => import("@/components/tests/exam-response-editor").then(module => module.ExamResponseEditor), { ssr: false });

const methods = [
  {id:"answer",label:"Write answer",icon:"notes"},
  {id:"notes",label:"Type in Notes",icon:"notes"},
  {id:"upload",label:"Write & Upload",icon:"arrow"},
  {id:"done",label:"Just Mark Done",icon:"checklist"},
] as const;
type Method=typeof methods[number]["id"];
type Action=(action:string,input?:Record<string,unknown>)=>Promise<Record<string,unknown>>;
type Pending={row:QueuedUpload;progress:number;error?:string};
const accepted=new Set(["image/jpeg","image/png","image/webp","application/pdf"]);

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

function Part({ part, selected, choose, locked, answer }: {
  part:AcademicPart;selected:Record<string,string>;choose:(part:string,option:string)=>void;locked:boolean;answer:PracticeAnswer|null;
}) {
  return <section className={styles.part}>
    {part.scenario&&<div className={styles.scenario}><StructuredBlocks blocks={part.scenario}/></div>}
    <div className={styles.partTitle}><strong>{part.label}</strong>{part.marksHalf!=null&&<span>{part.marksHalf/2} marks</span>}</div>
    {part.choiceGroup&&<p>Choose one from {part.choiceGroup}.</p>}
    <StructuredBlocks blocks={part.blocks}/>
    {part.options.length>0&&<fieldset className={styles.options} disabled={locked}>
      <legend className={styles.hidden}>Options for {part.label}</legend>
      {part.options.map(option=>{
        const correct=answer?.keys.some(key=>key.partKey===part.key&&key.optionKey===option.key);
        return <label className={styles.option} key={option.key} data-correct={correct||undefined}>
          <input type="radio" name={part.key} checked={selected[part.key]===option.key} onChange={()=>choose(part.key,option.key)}/>
          <span className={styles.letter}>{option.label}</span><div><StructuredBlocks blocks={option.blocks}/></div>
          {correct&&<strong className={styles.correct}>Correct option</strong>}
        </label>;
      })}
    </fieldset>}
    {part.children.map(child=><Part key={child.key} part={child} selected={selected} choose={choose} locked={locked} answer={answer}/>)}
  </section>;
}

function hasParts(parts:AcademicPart[],condition:(part:AcademicPart)=>boolean):boolean {
  return parts.some(part=>condition(part)||hasParts(part.children,condition));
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
        if(!accepted.has(file.type)||file.size<=0) {setError("Choose a JPEG, PNG, WebP or PDF file.");continue;}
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
    <h3>My Handwritten Answer</h3><p>{files.length} private {files.length===1?"file":"files"} saved. Uploading is optional.</p>
    {!locked&&<div className={styles.actions}>
      <label className={styles.button}><Icon name="arrow" size={17}/> Add pages<input className={styles.hidden} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple disabled={running}
        onChange={event=>{void add(event.currentTarget.files);event.currentTarget.value="";}}/></label>
      <label className={styles.button}>Capture photo<input className={styles.hidden} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" disabled={running}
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

function PracticeAnswerWriter({ draftKey, locked }: { draftKey: string; locked: boolean }) {
  const [value, setValue] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let current = true;
    queueMicrotask(() => {
      if (!current) return;
      try {
        setValue(localStorage.getItem(draftKey) ?? "");
      } catch {
        setValue("");
        setMessage("Draft storage is unavailable on this device.");
      }
    });
    return () => { current = false; };
  }, [draftKey]);

  return <>
    {value !== null && <ExamResponseEditor label="Your answer" initiallyOpen value={value} disabled={locked} onChange={next => {
      setValue(next);
      try {
        if (next) localStorage.setItem(draftKey, next);
        else localStorage.removeItem(draftKey);
        setMessage(next ? "Draft saved on this device." : "");
      } catch {
        setMessage("Draft could not be saved. Copy your answer before leaving.");
      }
    }} />}
    <p role="status">{message || "Practice drafts are saved on this device."}</p>
  </>;
}

export function PracticePlayer({model,owner,bookmarked,initialUpload=false}:{model:PlayerModel;owner:string;bookmarked:boolean;initialUpload?:boolean}) {
  const router=useRouter();
  const {session,item,items,question}=model;
  const [method,setMethod]=useState<Method>(initialUpload?"upload":(question && hasParts(question.parts, part => !part.children.length && !part.options.length) ? "answer" : "notes"));
  const [note,setNote]=useState<NoteEditorProps|null>(null);
  const [expanded,setExpanded]=useState(false);
  const [dirty,setDirty]=useState(false);
  const [uploading,setUploading]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [answer,setAnswer]=useState<PracticeAnswer|null>(null);
  const [assessment,setAssessment]=useState<SelfAssessment|null>(null);
  const [solutionStatus,setSolutionStatus]=useState<SolutionStatus|null>(null);
  const [compare,setCompare]=useState(false);
  const [selected,setSelected]=useState(item.selections);
  const [clock,setClock]=useState(()=>Date.now());
  const active=session.state==="active";
  const opening=useRef<string|null>(null);
  const questionHeading=useRef<HTMLHeadingElement>(null);
  const [opened,setOpened]=useState(false);
  const path=`/practice/session/${session.id}`;
  const action:Action=async(name,values={})=>{
    if(!navigator.onLine) throw new Error("You're offline. Reconnect and try this action again.");
    const response=await fetch("/api/academic/practice-player",{method:"POST",headers:{"Content-Type":"application/json","x-ca-practice-player":"1"},
      body:JSON.stringify({sessionId:session.id,ordinal:item.ordinal,action:name,requestKey:crypto.randomUUID(),...values})});
    const result=await response.json();
    if(!response.ok) throw new Error(result.error??"Try again.");
    if(!["open","reveal","note","select"].includes(name)) router.refresh();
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
    if(!dirty&&!uploading)return;
    const warn=(event:BeforeUnloadEvent)=>{event.preventDefault();event.returnValue="";};
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[dirty,uploading]);
  const protectNavigation=(event:{preventDefault():void})=>{
    if(!dirty&&!uploading)return;
    event.preventDefault();
    setMessage("Wait for your work to save before leaving this question.");
    questionHeading.current?.focus();
  };
  const run=async(name:string,values:Record<string,unknown>={})=>{
    setBusy(true);setMessage("");
    try {
      const result=await action(name,values);
      if(name==="reveal"){
        setAnswer((result.answer as PracticeAnswer|undefined)??null);
        setAssessment((result.assessment as SelfAssessment|undefined)??null);
        setSolutionStatus((result.solutionStatus as SolutionStatus|undefined)??null);
        if(!result.answer)setCompare(false);
      }
      if(name==="note"&&result.mode==="ready"&&result.canManage)setNote(result as NoteEditorProps);
      if(name==="submit")setMessage("Response submitted.");
      if(name==="done")setMessage("Marked as done. No score recorded.");
      return true;
    }catch(error){setMessage((error as Error).message);return false;}
    finally{setBusy(false);}
  };
  const go=(ordinal:number)=>{
    if(ordinal<1||ordinal>items.length)return;
    if(dirty||uploading||busy){setMessage("Wait for your work to save before moving to another question.");return;}
    router.push(`${path}?question=${ordinal}`);
  };
  let description:ReactNode=null;
  const source=item.occurrenceId?question?.occurrences.find(entry=>entry.id===item.occurrenceId):question?.occurrences[0];
  if(source)description=[source.sourceType,source.attemptId?.split(":").at(-1),`Question ${source.originalNumber}`,`Source page ${source.page}`].filter(Boolean).join(" · ");
  const progress=items.filter(entry=>entry.done||entry.submitted).length;
  const seconds=Math.floor((session.elapsedMs+(session.timerStartedMs?Math.max(0,clock-session.timerStartedMs):0))/1000);
  const time=`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}`;
  const objective=question&&hasParts(question.parts,part=>part.options.length>0);
  const written=question&&hasParts(question.parts,part=>!part.children.length&&!part.options.length);
  const hasPersonalWork=Boolean(question);
  const records=[
    [opened||model.activity.viewed,"Question opened","Recorded on first successful open"],
    [item.noteId||note,"Practice note linked","Saved through CA Progress Notes"],
    [model.attachments.length,"Handwritten work attached",`${model.attachments.length} private ${model.attachments.length===1?"file":"files"}`],
    [Object.keys(selected).length&&!item.submitted,"Response draft saved","Selections saved before submission"],
    [item.submitted,"Response submitted","Saved attempt"],
    [item.done,"Marked as done","Self-reported completion"],
    [item.revealed||answer,"Solution previously revealed","Current availability is checked when opened"],
    [model.activity.assessed,"Self-assessment saved","Personal rating, marks or confidence"],
    [model.activity.evaluated,"Objective or reviewed evaluation recorded","Verified result"],
    [model.activity.revisionRequested,"Revision requested","On the revision queue"],
    [bookmarked,"Bookmarked","Saved to your Practice bookmarks"],
  ].filter(([present])=>Boolean(present));
  const solution=question&&answer&&<SolutionPanel question={question} answer={answer} compare={compare} onCompare={()=>{
    setCompare(value=>!value);
    if(!compare){
      setExpanded(false);
      if(method==="done")setMethod("notes");
    }
  }}/>;
  return <div className={styles.player}>
    <header className={styles.header}><div><Link href="/practice/question-bank" onNavigate={protectNavigation}>Question Bank</Link><h1><Icon name="book" size={21}/> Practice Session</h1></div>
      <div className={styles.actions}><button disabled={busy||!active} aria-pressed={bookmarked} onClick={()=>void run("bookmark",{active:!bookmarked})}><Icon name="book" size={16}/>{bookmarked?"Saved":"Save"}</button>
        {active&&<button disabled={busy||dirty||uploading} onClick={()=>void run("pause")}>Pause session</button>}
        {session.state==="paused"&&<button className={styles.primary} disabled={busy||dirty} onClick={()=>void run("resume")}>Resume session</button>}
        <button disabled={busy||!active} onClick={()=>void run("timer",{active:!session.timerStartedMs})}>{session.timerStartedMs?`Pause timer · ${time}`:seconds?`Resume timer · ${time}`:"Start timer"}</button></div></header>
    <div className={styles.progress}><span>Question {item.ordinal} of {items.length}</span><span>{progress} completed</span></div>
    <progress aria-label="Practice completion" value={progress} max={items.length}/>
    {message&&<p className={styles.notice} role="status">{message}</p>}
    <div className={styles.readingLayout}>
    <nav className={styles.palette} aria-label="Question list"><h2>Question list</h2><div className={styles.questionNumbers}>{items.map(row=><button type="button" key={row.ordinal}
      aria-current={item.ordinal===row.ordinal?"step":undefined} data-complete={Boolean(row.done||row.submitted)}
      aria-label={`Question ${row.ordinal}${row.done||row.submitted?", completed":row.skipped?", skipped":""}`} onClick={()=>go(row.ordinal)}><span className={styles.questionNumber}>{row.ordinal}</span><span>{row.done||row.submitted?"Completed":row.skipped?"Skipped":"Question "+row.ordinal}</span></button>)}</div></nav>
    <div className={styles.split} data-notes={Boolean(written&&method!=="done")} data-expanded={expanded&&method==="notes"} data-compare={compare}>
      <section className={styles.question} aria-label="Question">
        {question?<><div className={styles.meta}><span>{question.subject}{description&&` · ${description}`}</span>
          {question.marksHalf!=null&&<strong>{question.marksHalf/2} marks</strong>}</div>
          {model.instructions.length>0&&<details className={styles.scenario}><summary>Original instructions</summary>
            {model.instructions.map((line,index)=><p key={index}>{line}</p>)}</details>}
          <div className={styles.questionHeading}><h2 ref={questionHeading} tabIndex={-1}>{question.title}</h2>
          <Link href={insightsHref(item.questionId,item.revision,session.targetAttemptId??"")} onNavigate={protectNavigation}>Question Insights</Link></div>
          {showSharedScenarios(question.parts).map(part=><Part key={part.key} part={part} selected={selected} answer={answer} locked={!active||busy||Boolean(item.submitted)}
            choose={(part,option)=>{setBusy(true);void action("select",{part,option}).then(()=>setSelected(value=>({...value,[part]:option}))).catch(error=>setMessage(error.message)).finally(()=>setBusy(false));}}/>)}
          <div className={styles.actions}>
            {objective&&<button className={styles.primary} disabled={busy||!active||Boolean(item.submitted)||!Object.keys(selected).length} onClick={()=>void run("submit")}>{item.submitted?"Submitted":"Submit response"}</button>}
            <button className={!written?styles.primary:undefined} disabled={busy} onClick={()=>void run("reveal")}>{answer?"Show answer again":"View answer"}</button>
            {!written&&<button disabled={busy||!active||Boolean(item.done)} onClick={()=>void run("done")}>{item.done?"Marked as done":"Mark as done"}</button>}
          </div>
          {!compare&&solution}
          {solutionStatus&&<SolutionUnavailable status={solutionStatus} canContinue={!busy&&!dirty&&!uploading}
            onContinue={()=>item.ordinal<items.length?go(item.ordinal+1):router.push("/practice/question-bank")}/>}
        </>:<p>This pinned question revision is currently unavailable. Use the question list to continue.</p>}
    <footer className={styles.footer}><button onClick={()=>go(item.ordinal-1)} disabled={item.ordinal<=1}>Previous</button>
      <div className={styles.actions}>
        {active&&<button disabled={busy||uploading||dirty} onClick={()=>{void run("skip").then(saved=>{if(saved&&item.ordinal<items.length)go(item.ordinal+1);});}}>Skip</button>}
        {item.ordinal<items.length?<button className={styles.primary} onClick={()=>go(item.ordinal+1)}>Next</button>:
          active&&<button className={styles.primary} disabled={busy||dirty||uploading} onClick={()=>void run("finish")}>Finish session</button>}
      </div>
    </footer>
      </section>
      {hasPersonalWork&&<section className={styles.workspace} aria-label={compare?"Your personal work":"Answer workspace"}>
        <h2>{compare?"Your Practice Notes and working":"Choose your answering method"}</h2>
        <div className={styles.methods}>{methods.filter(entry=>(!compare||entry.id!=="done")&&(written||entry.id!=="answer")).map(entry=><button type="button" key={entry.id} aria-pressed={method===entry.id} onClick={()=>setMethod(entry.id)}>
          <Icon name={entry.icon} size={20}/>{entry.id==="done"&&item.done?"Marked as done":entry.label}
        </button>)}</div>
        {written&&method==="answer"&&<div className={styles.work}>
          <PracticeAnswerWriter key={item.id} draftKey={`ca-practice-answer:${owner}:${item.id}`} locked={!active}/>
        </div>}
        <div hidden={method!=="notes"} className={styles.work}>
          <div className={styles.header}><h3>Practice Notes</h3>{note&&<button aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?"Restore split view":"Expand editor"}</button>}</div>
          {note?<NoteEditor {...note} compact onDirtyChange={setDirty}/>:<><p>Open the existing rich-text editor for your answer and workings.</p>
            <button disabled={busy||(!active&&!item.noteId)} onClick={()=>void run("note")}>{item.noteId?"Open linked note":"Open Notes editor"}</button></>}
        </div>
        <div hidden={method!=="upload"}><Handwritten action={action} files={model.attachments} owner={owner} itemId={item.id} locked={!active} onBusy={setUploading}/></div>
        {!compare&&method==="done"&&<div className={styles.work}><h3>Self-reported completion</h3><p>Complete this question without an answer or upload.</p>
          <button className={styles.primary} disabled={busy||!active||Boolean(item.done)} onClick={()=>void run("done")}>{item.done?"Marked as done":"Mark as done"}</button></div>}
      </section>}
      {compare&&solution}
    </div>
    </div>
    {answer&&question&&<AssessmentCard key={answer.id} initial={assessment} maxHalf={question.marksHalf} save={async(values)=>{
      setBusy(true);
      try{await action("assess",{...values,answerId:answer.id});}finally{setBusy(false);}
    }}/>}
    <section className={styles.activity} aria-labelledby="question-activity">
      <h2 id="question-activity">Question Activity</h2>
      <p>{question?.subject} · Question {item.ordinal}</p>
      {records.length?<ol>{records.map(([,label,detail])=><li key={String(label)}><strong>{String(label)}</strong><small>{String(detail)}</small></li>)}</ol>:
        <p>No activity has been saved for this question yet.</p>}
    </section>
    {!active&&<p role="status">{session.state==="paused"?"Session paused. Work is saved.":"Completed session · Review your saved work."} <Link href="/practice/history">Practice History</Link></p>}
  </div>;
}
