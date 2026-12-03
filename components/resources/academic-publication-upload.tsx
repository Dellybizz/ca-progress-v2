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

  return <details className="academic-publication-panel">
    <summary className="academic-publication-heading">Publish academic material</summary>
    <form className="academic-publication-form" onSubmit={publish}>
      <div className="academic-publication-grid">
        <label className="academic-publication-field">Prepared PDF <input name="pdf" type="file" accept=".pdf,application/pdf" required disabled={pending}/></label>
        <label className="academic-publication-field">Academic submission JSON <input name="submission" type="file" accept=".json,application/json" required disabled={pending}/></label>
      </div>
      <label className="academic-publication-confirm"><input type="checkbox" required disabled={pending}/> I have verified this PDF, its academic metadata and publication rights.</label>
      <button className="ui-button" disabled={pending}>{pending?"Publishing…":"Publish and queue processing"}</button>
      <p className="academic-publication-message" role="status">{message}</p>
    </form>
  </details>;
}
