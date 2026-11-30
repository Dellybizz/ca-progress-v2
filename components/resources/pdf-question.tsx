'use client';

import {useId,useState} from 'react';

export function PdfQuestion({id,kind,page,onPage}:{
 id:string;kind:'paper'|'answer';page:number;onPage:(page:number)=>void;
}){
 const inputId=useId();
 const [question,setQuestion]=useState('');
 const [pending,setPending]=useState(false);
 const [result,setResult]=useState<{answer:string;document:string;citations:{page:number;quote:string}[]}>();
 const [error,setError]=useState('');
 async function submit(event:React.FormEvent){
  event.preventDefault();
  if(pending||!question.trim())return;
  setPending(true);setResult(undefined);setError('');
  try{
   const response=await fetch('/api/curated-resources/ask',{
    method:'POST',headers:{'Content-Type':'application/json','x-ca-resource-ai':'1'},
    body:JSON.stringify({id,kind,page,question}),
   });
   const data=await response.json();
   if(!response.ok)throw Error(data.error || 'Ask this PDF is unavailable.');
   setResult(data);
  }catch(cause){setError(cause instanceof Error?cause.message:'Ask this PDF is unavailable.');}
  finally{setPending(false);}
 }
 return <section className="ca-pdf-question" aria-label="Ask this PDF">
  <form onSubmit={submit}>
   <label htmlFor={inputId}>Ask this PDF</label>
   <p>Pro pilot · Uses page {page} and its neighbouring pages.</p>
   <div>
    <input id={inputId} value={question} onChange={event=>setQuestion(event.target.value)} maxLength={500} required placeholder="What does this section explain?" />
    <button type="submit" disabled={pending||!question.trim()}>{pending?'Looking up the pages…':'Ask'}</button>
   </div>
  </form>
  {error&&<p role="alert">{error}</p>}
  {result&&<div role="status">
   <strong>AI explanation</strong>
   <p>{result.answer}</p>
   <ol>{result.citations.map((citation,index)=><li key={index}>
    <button type="button" onClick={()=>onPage(citation.page)}>{result.document} · page {citation.page}</button>
    <blockquote>{citation.quote}</blockquote>
   </li>)}</ol>
  </div>}
 </section>;
}
