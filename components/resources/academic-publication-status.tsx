"use client";

import {useState,type FormEvent} from "react";

type Issue = {label?:string;page?:number;cause?:string;code?:string;key?:string|number};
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
  return <details className="rounded-xl border border-[var(--border)] p-4">
    <summary className="cursor-pointer font-semibold">Academic publication status</summary>
    <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={load}>
      <label className="grid min-w-0 flex-1 gap-1 text-sm">
        Academic document ID
        <input className="w-full rounded-lg border border-[var(--border)] bg-transparent px-3 py-2"
          required value={documentId} onChange={event=>{setDocumentId(event.target.value);setJobs([]);setMessage("");}} disabled={busy}/>
      </label>
      <button className="ui-button" disabled={busy}>Check status</button>
      {canRetry&&jobs.some(job=>["failed","waiting","blocked"].includes(job.state))&&
        <button type="button" className="ui-button" onClick={()=>void load(undefined,true)} disabled={busy}>Retry processing</button>}
    </form>
    <p role="status" className="mt-2 text-sm">{busy?"Loading publication status…":message}</p>
    {jobs.map(({fileId,state,report})=><article key={fileId} className="mt-3 space-y-3 rounded-lg border border-[var(--border)] p-3 text-sm">
      <header>
        <h3 className="font-semibold">{states[state]??state}</h3>
        <p className="break-all opacity-70">PDF version {fileId}</p>
      </header>
      {state!=="withdrawn"&&report.readiness&&<dl className="grid gap-2 sm:grid-cols-2">
        <div><dt className="font-medium">Practice</dt><dd>{report.readiness.practice} questions indexed</dd></div>
        <div><dt className="font-medium">Weightage</dt><dd>{report.readiness.weightage?"Paper coverage verified":"Paper coverage unverified"}</dd></div>
        <div><dt className="font-medium">Original timed paper</dt><dd>{report.readiness.timedPaper}</dd></div>
        <div><dt className="font-medium">Graded Test</dt><dd>{report.readiness.gradedTest}</dd></div>
      </dl>}
      {Boolean(report.answers)&&<p>{report.answers} answers linked</p>}
      {report.waiting?.length? <p>Awaiting question matches for {report.waiting.join(", ")}</p>:null}
      {report.cause||report.code||report.action?<p>{report.cause??report.code??report.action}</p>:null}
      {report.issues?.length?<ul className="list-disc space-y-1 pl-5">
        {report.issues.map((issue,index)=><li key={index}>
          {[issue.page&&"Page "+issue.page,issue.label&&"Question "+issue.label,issue.cause??issue.code,issue.key].filter(Boolean).join(" · ")}
        </li>)}
      </ul>:null}
    </article>)}
  </details>;
}
