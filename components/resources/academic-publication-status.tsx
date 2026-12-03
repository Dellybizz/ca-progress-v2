"use client";

import {useState,type FormEvent} from "react";

type Issue = {feature?:string;label?:string;page?:number;cause?:string;code?:string;key?:string|number};
type Job = {
  fileId:string;
  state:string;
  updatedAt:string;
  report:{
    stage?:string;
    cause?:string;
    code?:string;
    action?:string;
    issues?:Issue[];
    waiting?:string[];
    answers?:number;
    readiness?:{
      practice:number;
      weightage:boolean;
      weightageNote?:string;
      timedPaper:string;
      gradedTest:string;
    };
  };
};
const states:Record<string,string>={queued:"Queued",processing:"Processing",waiting:"Waiting",indexed:"Indexed",blocked:"Needs academic correction",failed:"Processing failed",withdrawn:"Withdrawn"};
const endpoint="/api/admin/academic/pipeline";

export function AcademicPublicationStatus({canRetry}:{canRetry:boolean}){
  const [documentId,setDocumentId]=useState("");
  const [jobs,setJobs]=useState<Job[]>([]);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  async function load(event?:FormEvent<HTMLFormElement>,retry=false){
    event?.preventDefault();
    const id=documentId.trim();
    if(!id)return;
    setBusy(true);
    setMessage("");
    setJobs([]);
    try{
      const response=retry?await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json","x-ca-academic-editor":"1"},
        body:JSON.stringify({action:"retry-publication",id})}):
        await fetch(endpoint+"?publication&document="+encodeURIComponent(id));
      if(!response.ok)throw new Error();
      const {jobs}=await response.json() as {jobs:Job[]};
      setJobs(jobs);
      if(!jobs.length)setMessage("No academic publication job was found for this document.");
    }catch{
      setMessage(retry?"The publication job could not be retried.":"Publication status is unavailable.");
    }finally{
      setBusy(false);
    }
  }
  return <details className="academic-publication-panel">
    <summary className="academic-publication-heading">Academic publication status</summary>
    <form className="academic-publication-form academic-publication-search" onSubmit={load}>
      <label className="academic-publication-field">
        Academic document ID
        <input className="academic-publication-input"
          required value={documentId} onChange={event=>{setDocumentId(event.target.value);setJobs([]);setMessage("");}} disabled={busy}/>
      </label>
      <button className="ui-button" disabled={busy}>Check status</button>
      {canRetry&&jobs.some(job=>["failed","waiting","blocked"].includes(job.state))&&
        <button type="button" className="ui-button" onClick={()=>void load(undefined,true)} disabled={busy}>Retry processing</button>}
    </form>
    <p role="status" className="academic-publication-message">{busy?"Loading publication status…":message}</p>
    {jobs.map(({fileId,state,report})=><article data-state={state} key={fileId} className="academic-publication-record">
      <header>
        <h3>{states[state]??state}</h3>
        <p className="academic-publication-version">PDF version {fileId}</p>
      </header>
      {state!=="withdrawn"&&report.readiness&&<dl className="academic-publication-grid">
        <div><dt>Practice</dt><dd>{report.readiness.practice} {report.readiness.practice===1?"question":"questions"} indexed</dd></div>
        <div><dt>Weightage</dt><dd>{report.readiness.weightage?"Paper coverage verified":report.readiness.weightageNote??"Paper coverage unverified"}</dd></div>
        <div><dt>Original timed paper</dt><dd>{report.readiness.timedPaper}</dd></div>
        <div><dt>Graded Test</dt><dd>{report.readiness.gradedTest}</dd></div>
      </dl>}
      {Boolean(report.answers)&&<p>{report.answers} {report.answers===1?"answer":"answers"} linked</p>}
      {report.waiting?.length? <p>Awaiting question matches for {report.waiting.join(", ")}</p>:null}
      {report.cause||report.code||report.action?<p>{report.cause??report.code??report.action}</p>:null}
      {report.issues?.length?<ul className="academic-publication-issues">
        {report.issues.map((issue,index)=><li key={index}>
          {[issue.page&&"Page "+issue.page,issue.label&&"Question "+issue.label,issue.feature,issue.cause??issue.code,issue.key].filter(Boolean).join(" · ")}
        </li>)}
      </ul>:null}
    </article>)}
  </details>;
}
