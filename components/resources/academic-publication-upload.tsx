"use client";

import {useState,type FormEvent} from "react";

export function AcademicPublicationUpload(){
  const [message,setMessage]=useState("");
  const [pending,setPending]=useState(false);
  async function publish(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=event.currentTarget;
    setPending(true);
    setMessage("");
    try {
      const response=await fetch("/api/admin/academic/pipeline",{
        method:"POST",headers:{"x-ca-academic-editor":"1"},body:new FormData(form),
      });
      const result=await response.json();
      if (!response.ok) throw new Error(result.error??"Publication failed.");
      setMessage("Published and scheduled for academic processing. Academic document ID: "+result.documentId);
      form.reset();
    } catch(error){
      setMessage(error instanceof Error?error.message:"Publication failed.");
    } finally {
      setPending(false);
    }
  }

  return <details className="rounded-xl border border-[var(--border)] p-4">
    <summary className="cursor-pointer font-semibold">Publish academic material</summary>
    <form className="mt-3 space-y-3" onSubmit={publish}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid min-w-0 gap-1 text-sm">Prepared PDF <input name="pdf" type="file" accept=".pdf,application/pdf" required disabled={pending}/></label>
        <label className="grid min-w-0 gap-1 text-sm">Academic submission JSON <input name="submission" type="file" accept=".json,application/json" required disabled={pending}/></label>
      </div>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" required disabled={pending}/> I have verified this PDF, its academic metadata and publication rights.</label>
      <button className="ui-button" disabled={pending}>{pending?"Publishing…":"Publish and queue processing"}</button>
      <p className="break-words text-sm" role="status">{message}</p>
    </form>
  </details>;
}
