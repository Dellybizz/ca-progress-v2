"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import s from "./exam-builder.module.css";

export function ExamAcknowledgement({id,mode}:{id:string;mode:string}) {
  const router=useRouter();
  const [checked,setChecked]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  async function start(){
    setBusy(true);setError("");
    try{
      const response=await fetch("/api/tests/centre",{method:"POST",headers:{"Content-Type":"application/json","x-ca-test-centre":"1"},
        body:JSON.stringify({action:"start",id,acknowledged:checked})});
      const result=await response.json();
      if(!response.ok)throw new Error(result.error);
      router.push("/tests/centre?attempt="+encodeURIComponent(result.id));
    }catch(error){setError(error instanceof Error?error.message:"Unable to start the examination.");setBusy(false);}
  }
  return <div className={s.builder}>
    <label><input type="checkbox" checked={checked} onChange={event=>setChecked(event.target.checked)}/> I have read and understood the examination instructions.</label>
    <button type="button" disabled={!checked||busy} onClick={()=>void start()}>{busy?"Starting examination…":"Start examination"}</button>
    {mode==="self-assessment"&&<p>Enter your own marks after submitting the timed paper.</p>}
    {error&&<p role="alert">{error}</p>}
  </div>;
}
