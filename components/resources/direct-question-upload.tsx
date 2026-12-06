"use client";

import {useState} from "react";
import {StructuredParts} from "@/components/questions/structured-question";
import type {AcademicBlock,AcademicPart} from "@/lib/academic/question-bank/server.mjs";

type Part = {key:string; label:string; parentKey?:string; marksHalf?:number; blocks:AcademicBlock[]; choiceGroup?:string;
  options?:{key:string; label:string; blocks:AcademicBlock[]}[]};
type Draft = {id:string; title:string; format:string; chapterId:string; marksHalf?:number; parts:Part[]};
type Submission = {schemaVersion:number; questions:Draft[]; paper?:unknown; section?:unknown};
type Issue = {code:string; path:string};
type Entry = {filename:string; input?:Submission; state:"validated"|"registered"|"failed"; issues?:Issue[]};

function previewParts(parts:Part[]) {
  const byKey=new Map<string,AcademicPart>();
  const roots:AcademicPart[]=[];
  for(const raw of parts){
    const part:AcademicPart={key:raw.key,label:raw.label,marksHalf:raw.marksHalf??null,choiceGroup:raw.choiceGroup??null,
      blocks:raw.blocks,scenario:null,options:raw.options??[],children:[]};
    byKey.set(raw.key,part);
    const parent=raw.parentKey?byKey.get(raw.parentKey):undefined;
    (parent?.children??roots).push(part);
  }
  return roots;
}

export function DirectQuestionUpload({showHistory=true}:{showHistory?:boolean}) {
  const [entries,setEntries]=useState<Entry[]>([]);
  const [pending,setPending]=useState(false);

  async function send(filename:string,input:Submission,validateOnly:boolean):Promise<Entry> {
    const action=validateOnly?"direct-question-validate":"direct-question-upload";
    const body=JSON.stringify({action,input});
    if(new Blob([body]).size>700_000) return {filename,state:"failed",issues:[{code:"REQUEST_TOO_LARGE",path:""}]};
    try {
      const response=await fetch("/api/admin/academic/pipeline",{
        method:"POST",headers:{"content-type":"application/json","x-ca-academic-editor":"1"},body,
      });
      const result=await response.json();
      if(!response.ok) return {filename,state:"failed",issues:result.issues??[{code:"UPLOAD_HTTP_"+response.status,path:""}]};
      return {filename,input,state:validateOnly?"validated":"registered"};
    } catch {
      return {filename,state:"failed",issues:[{code:"UPLOAD_UNAVAILABLE",path:""}]};
    }
  }

  async function validate(files:File[]) {
    setPending(true);
    const checked:Entry[]=[];
    for(const file of files) {
      if(file.size>8_000_000) {
        checked.push({filename:file.name,state:"failed",issues:[{code:"REQUEST_TOO_LARGE",path:""}]});
        continue;
      }
      let parsed:Submission;
      try {
        parsed=JSON.parse(await file.text());
      } catch {
        checked.push({filename:file.name,state:"failed",issues:[{code:"INVALID_JSON",path:""}]});
        continue;
      }
      if (!Array.isArray(parsed?.questions) || ![1,2,3].includes(parsed.schemaVersion) || Object.keys(parsed).some(key=>!(parsed.schemaVersion===3?["questions","schemaVersion","paper","section"]:["questions","schemaVersion"]).includes(key))) {
        checked.push({filename:file.name,state:"failed",issues:[{code:"INVALID_SUBMISSION",path:""}]});continue;
      }
      if(!parsed.questions.length || parsed.questions.length>1000){
        checked.push({filename:file.name,state:"failed",issues:[{code:"INVALID_BATCH_SIZE",path:"/questions"}]});continue;
      }
      const metadata=parsed.schemaVersion===3?{paper:parsed.paper,section:parsed.section}:{};
      const seen=new Set<string>();
      const unique:{question:Draft;label:string}[]=[];
      for(const [index,question] of parsed.questions.entries()){
        const label=file.name+" · record "+(index+1);
        if(question?.id && seen.has(question.id)){
          checked.push({filename:label,state:"failed",issues:[{code:"DUPLICATE_QUESTION",path:"/questions/"+index+"/id"}]});continue;
        }
        if(question?.id)seen.add(question.id);
        unique.push({question,label});
      }
      for(let start=0;start<unique.length;start+=20){
        const batch=unique.slice(start,start+20);
        const name=batch.length===1?batch[0].label:file.name+" · "+batch.length+" records starting at "+batch[0].label;
        const result=await send(name,{schemaVersion:parsed.schemaVersion,...metadata,questions:batch.map(item=>item.question)},true);
        if(result.state==="validated" || batch.length===1){checked.push(result);continue;}
        for(const item of batch)checked.push(await send(item.label,{schemaVersion:parsed.schemaVersion,...metadata,questions:[item.question]},true));
      }
    }
    setEntries(checked);
    setPending(false);
  }

  async function register() {
    setPending(true);
    const updated:Entry[]=[];
    for(const entry of entries) {
      updated.push(entry.state==="validated"&&entry.input?await send(entry.filename,entry.input,false):entry);
    }
    setEntries(updated);
    setPending(false);
  }

  function downloadResults() {
    const report=entries.map(({filename,state,issues,input})=>({filename,state,issues,questionIds:input?.questions.map(q=>q.id)}));
    const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:"application/json"}));
    const link=document.createElement("a");
    link.href=url;
    link.download="direct-question-validation.json";
    link.click();
    window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  return <><StagedSeptemberReplacement/><details className="academic-publication-panel">
    <summary className="academic-publication-heading">Upload Questions</summary>
    <div className="academic-publication-form">
      <a href="/api/admin/academic/pipeline?direct-question-spec" download="direct-question-v1.json">Download submission schema</a>
      <label className="academic-publication-field">Question JSON files
        <input type="file" accept=".json,application/json" multiple disabled={pending} onChange={event=>{
          const files=Array.from(event.currentTarget.files??[]);
          event.currentTarget.value="";
          if(files.length) void validate(files);
        }}/>
      </label>
      <div role="status">{pending?"Processing submissions…":null}</div>
      {entries.length>0 && <p aria-live="polite">{entries.filter(e=>e.state==="validated").length} ready to register · {entries.filter(e=>e.state==="registered").length} registered · {entries.filter(e=>e.state==="failed").length} rejected</p>}
      {entries.length>0 && <button type="button" className="ui-button" disabled={pending} onClick={downloadResults}>Download results</button>}
      {entries.some(entry=>entry.state==="validated") &&
        <button type="button" className="ui-button" disabled={pending} onClick={()=>void register()}>Register validated drafts</button>}
      {entries.map((entry,index)=><section key={index}>
        <h3>{entry.filename}</h3>
        <p>{entry.state==="registered"?"Registered as drafts":entry.state==="validated"?"Validated":"Rejected"}</p>
        {entry.issues?.map((issue,i)=><p key={i}><code>{issue.code}</code> {issue.path}</p>)}
        {entry.input && <p>{entry.input.questions.length} questions</p>}
        {entry.input?.questions.map(question=><details key={question.id}>
          <summary>{question.title} · {question.format} · {question.chapterId}{question.marksHalf!=null?` · ${question.marksHalf/2} marks`:""}</summary>
          <StructuredParts parts={previewParts(question.parts)}/>
        </details>)}
      </section>)}
    </div>
  </details><AnswerUploadAndHistory showHistory={showHistory}/></>;
}

function AnswerUploadAndHistory({showHistory}:{showHistory:boolean}){
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  const [records,setRecords]=useState<{index:number;id?:string;answerId?:string;status:string;reason?:string}[]>([]);
  const [history,setHistory]=useState<{id:string;revision:number;state:string;title:string;uploaded:string}[]>([]);
  async function upload(file:File){
    setBusy(true);setRecords([]);setStatus("");
    try {
      if(file.size>700000)throw Error("Answer file exceeds 700 KB.");
      const input=JSON.parse(await file.text());
      const body=JSON.stringify({action:"direct-answer-upload",input});
      if(new Blob([body]).size>700000)throw Error("Answer submission exceeds 700 KB.");
      const response=await fetch("/api/admin/academic/pipeline",{method:"POST",headers:{"content-type":"application/json","x-ca-academic-editor":"1"},body});
      const result=await response.json();if(!response.ok)throw Error(result.error??"Upload failed.");
      setRecords(result.records);
    }catch(error){setStatus(error instanceof Error?error.message:"Upload failed.");}finally{setBusy(false);}
  }
  async function loadHistory(){
    try{
      const response=await fetch("/api/admin/academic/pipeline?direct-upload-history");
      if(!response.ok)throw Error("Upload history unavailable.");
      const result=await response.json();setHistory(result.records);setStatus(result.records.length?"":"No registered question uploads.");
    }catch{setStatus("Upload history unavailable.");}
  }
  return <><details className="academic-publication-panel"><summary>Upload Answers</summary>
    <p>Upload JSON with schemaVersion 1 and an answers array. Each record needs the question id, revision and structured answer.</p>
    <label>Answer JSON <input type="file" accept=".json" disabled={busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value="";if(file)void upload(file);}}/></label>
    {records.map(row=><p key={row.index}>Record {row.index+1} · {row.id} · {row.status} {row.reason??row.answerId}</p>)}
  </details>{showHistory&&<details className="academic-publication-panel" onToggle={e=>{if(e.currentTarget.open)void loadHistory();}}>
    <summary>Upload History</summary><p>Latest 100 registered question revisions</p>
    <button type="button" onClick={()=>void loadHistory()}>Refresh history</button>
    {history.map(row=><p key={row.id+":"+row.revision}>{row.title} · {row.id} · revision {row.revision} · {row.state} · {row.uploaded}</p>)}
  </details>}<p role="status">{status}</p></>;
}

function StagedSeptemberReplacement(){
 const [files,setFiles]=useState<{name:string;count:number}[]>([]);
 const [canPublish,setCanPublish]=useState(false);
 const [status,setStatus]=useState("");
 const [working,setWorking]=useState(false);
 const [registered,setRegistered]=useState(false);
 const [evidence,setEvidence]=useState("");
 const [rights,setRights]=useState("");
 const [confirmation,setConfirmation]=useState("");
 async function load(){
  setWorking(true);setStatus("");
  try{const r=await fetch("/api/admin/academic/pipeline?staged-sep2026");const d=await r.json();if(!r.ok)throw Error(d.error??"Staged files unavailable");setFiles(d.files);setCanPublish(d.canPublish);}
  catch(e){setStatus(e instanceof Error?e.message:"Unable to load staged inventory");}
  finally{setWorking(false);}
 }
 async function send(action:string,input:unknown){const r=await fetch("/api/admin/academic/pipeline",{method:"POST",headers:{"content-type":"application/json","x-ca-academic-editor":"1"},body:JSON.stringify({action,input})});const d=await r.json();if(!r.ok)throw Error(d.error??JSON.stringify(d.issues??"Request failed"));return d;}
 async function register(){
  setWorking(true);setRegistered(false);
  try{let count=0;for(const file of files){const r=await send("register-staged-sep2026",{name:file.name});count+=r.questions.length;setStatus(count+" of 153 questions registered");}setRegistered(count===153);}
  catch(e){setStatus(e instanceof Error?e.message:"Registration failed");}
  finally{setWorking(false);}
 }
 async function replace(){
  setWorking(true);
  try{const r=await send("replace-staged-sep2026",{confirmation,evidence,rightsReference:rights});setStatus(r.published+" published; "+r.removed+" previous versions removed from the active catalogue.");setRegistered(false);}
  catch(e){setStatus(e instanceof Error?e.message:"Replacement failed; previous bank retained");}
  finally{setWorking(false);}
 }
 return <details className="academic-publication-panel"><summary className="academic-publication-heading">September 2026 staged question replacement</summary>
 <p>Ten private files, 153 questions, Papers 1–5. Paper 6 is not included. The current bank stays live until the replacement succeeds.</p>
 <button type="button" className="ui-button" disabled={working} onClick={()=>void load()}>Load staged inventory</button>
 {files.length>0&&<><p>{files.length} files · {files.reduce((sum,f)=>sum+f.count,0)} questions</p>
 <button type="button" className="ui-button" disabled={working} onClick={()=>void register()}>Register all staged drafts</button></>}
 {canPublish&&registered&&<form onSubmit={e=>{e.preventDefault();void replace();}}>
 <label>Academic review evidence<textarea required maxLength={16000} value={evidence} onChange={e=>setEvidence(e.target.value)}/></label>
 <label>Private publication rights reference<input required maxLength={2000} value={rights} onChange={e=>setRights(e.target.value)}/></label>
 <label>Type REPLACE 153 QUESTIONS to confirm removal of every other published question<input required value={confirmation} onChange={e=>setConfirmation(e.target.value)}/></label>
 <button className="ui-button" disabled={working||confirmation!=="REPLACE 153 QUESTIONS"||!evidence.trim()||!rights.trim()}>Publish and replace question bank</button>
 </form>}
 <p role="status">{status}</p></details>;
}
