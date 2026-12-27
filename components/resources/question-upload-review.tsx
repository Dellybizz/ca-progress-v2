"use client";

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import {Fragment,useEffect,useState} from "react";
import {StructuredParts} from "@/components/questions/structured-question";
import type {AcademicPart} from "@/lib/academic/question-bank/server.mjs";
import styles from "./question-upload-review.module.css";
import manager from "./resource-manager.module.css";

const api="/api/admin/academic/pipeline";
type Revision={id:string;revision:number;title:string;state:string;chapter:string;attempt:string|null};
type Preview={title:string;parts:AcademicPart[]};
const pin=(r:Revision)=>r.id+":"+r.revision;

async function request(url:string, options?:RequestInit){
 const response=await fetch(url,options);
 const result=await response.json();
 if(!response.ok||!result)throw Error(result?.error??"The requested record is unavailable.");
 return result;
}

export function QuestionUploadReview(){
 const [rows,setRows]=useState<Revision[]>([]);
 const [selected,setSelected]=useState<string[]>([]);
 const [filter,setFilter]=useState("draft");
 const [search,setSearch]=useState("");
 const [query,setQuery]=useState("");
 const [offset,setOffset]=useState(0);
 const [more,setMore]=useState(false);
 const [canPublish,setCanPublish]=useState(false);
 const [loading,setLoading]=useState(true);
 const [working,setWorking]=useState(false);
 const [message,setMessage]=useState("");
 const [evidence,setEvidence]=useState("");
 const [bulkDelete,setBulkDelete]=useState(false);
 const [deleteTarget,setDeleteTarget]=useState<Revision|null>(null);
 const [preview,setPreview]=useState<Preview|null>(null);
 const [refresh,setRefresh]=useState(0);

 useEffect(()=>{
  const controller=new AbortController();
  const params=new URLSearchParams({"direct-upload-review":"",state:filter,q:query,offset:String(offset)});
  request(api+"?"+params,{signal:controller.signal}).then(result=>{
   setRows(result.records);setMore(result.hasMore);setCanPublish(result.canPublish);
  }).catch(error=>{
   if(!controller.signal.aborted){setRows([]);setMore(false);setMessage(error.message);}
  }).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return ()=>controller.abort();
 },[filter,query,offset,refresh]);

 function resetView(){
  setLoading(true);setSelected([]);setPreview(null);setDeleteTarget(null);setBulkDelete(false);setMessage("");setRefresh(value=>value+1);
 }

 async function openPreview(row:Revision){
  setWorking(true);setPreview(null);setMessage("");
  try {setPreview(await request(api+"?"+new URLSearchParams({"question-review":row.id,revision:String(row.revision)})));}
  catch(error){setMessage(error instanceof Error?error.message:"Preview unavailable.");}
  finally{setWorking(false);}
 }

 async function publish(){
  setWorking(true);setMessage("");
  const failures:string[]=[];
  let count=0;
  try {
   for(const row of rows.filter(row=>row.state==="draft"&&selected.includes(pin(row)))){
    try {
     await request(api,{method:"POST",headers:{"content-type":"application/json","x-ca-academic-editor":"1"},
      body:JSON.stringify({action:"publish-direct-question",id:row.id,revision:row.revision,input:{evidence}})});
     count++;
    } catch(error){failures.push(pin(row)+" — "+(error instanceof Error?error.message:"Publication failed"));}
   }
   resetView();
   setMessage([count+" revisions published.",...failures].join("\n"));
  } finally {setWorking(false);}
 }

 async function changeDeletion(targets:Revision[], deleting:boolean){
  setWorking(true);setMessage("");
  try {
   const failures:string[]=[];
   let count=0;
   for(const row of targets){
    try {
     await request(api,{method:"POST",headers:{"content-type":"application/json","x-ca-academic-editor":"1"},
      body:JSON.stringify({action:deleting?(row.state==="published"?"archive-published-question":"delete-direct-draft"):(row.state==="archived"?"restore-published-question":"restore-direct-draft"),id:row.id,revision:row.revision})});
     count++;
    } catch(error){failures.push(pin(row)+" — "+(error instanceof Error?error.message:"Update failed"));}
   }
   setOffset(0);resetView();setMessage([count+(deleting?" drafts deleted. Restore them from Deleted.":" questions restored."),...failures].join("\n"));
  } catch(error){setMessage(error instanceof Error?error.message:"Could not update draft.");}
  finally{setWorking(false);}
 }

 const selectable=rows.filter(row=>["draft","deleted","published","archived"].includes(row.state));
 const selectedRemovable=selectable.filter(row=>["draft","published"].includes(row.state)&&selected.includes(pin(row)));
 const selectedDrafts=selectable.filter(row=>row.state==="draft"&&selected.includes(pin(row)));
 const selectedDeleted=selectable.filter(row=>["deleted","archived"].includes(row.state)&&selected.includes(pin(row)));
 return <section className={manager.card} aria-labelledby="review-heading" aria-busy={loading||working}>
  <h2 id="review-heading" className={styles.reviewHeading}>Review question uploads</h2>
  <form className={manager.toolbar} onSubmit={event=>{event.preventDefault();setOffset(0);setQuery(search.trim());resetView();}}>
   <label>Search by title or ID<input maxLength={160} value={search} onChange={e=>setSearch(e.target.value)}/></label>
   <label>Status<select value={filter} disabled={working} onChange={e=>{setFilter(e.target.value);setOffset(0);resetView();}}>
    <option value="draft">Draft</option><option value="published">Published</option><option value="deleted">Deleted drafts</option><option value="archived">Archived published</option><option value="all">All statuses</option>
   </select></label>
   <button className="ui-button" disabled={working}>Search</button>
  </form>
  <p role="status" className={styles.status}>{loading?"Loading revisions…":working?"Working…":message}</p>
  {canPublish&&selected.length>0&&<div className={styles.controls}>
   <strong>{selected.length} selected</strong>
   <button type="button" className="ui-button" disabled={working||loading} onClick={()=>{setSelected([]);setBulkDelete(false);}}>Clear selection</button>
   {selectedRemovable.length>0&&<button type="button" className="ui-button" disabled={working||loading} onClick={()=>setBulkDelete(true)}>Delete selected ({selectedRemovable.length})</button>}
   {selectedDeleted.length>0&&<button type="button" className="ui-button" disabled={working||loading} onClick={()=>void changeDeletion(selectedDeleted,false)}>Restore selected ({selectedDeleted.length})</button>}
  </div>}
  {bulkDelete&&selectedRemovable.length>0&&<section className={styles.preview} aria-labelledby="delete-selected-heading">
   <h3 id="delete-selected-heading">Delete {selectedRemovable.length} selected questions?</h3>
   <p>Published questions will be removed from the active catalogue; historical revisions remain available for existing submissions.</p>
   <div className={styles.controls}>
    <button className="ui-button" disabled={working} onClick={()=>setBulkDelete(false)}>Cancel</button>
    <button className="ui-button" disabled={working} onClick={()=>void changeDeletion(selectedRemovable,true)}>Confirm delete</button>
   </div>
  </section>}
  <Table label="Question upload review" layout="scroll" scrollClassName={styles.scroll} className={manager.table}>
   <TableHeader><TableRow>{canPublish&&<TableHead scope="col"><input type="checkbox" aria-label="Select all manageable revisions on this page" disabled={working||loading||!selectable.length} checked={selectable.length>0&&selectable.every(row=>selected.includes(pin(row)))} onChange={e=>setSelected(e.target.checked?selectable.map(pin):[])}/></TableHead>}<TableHead scope="col">Question</TableHead><TableHead scope="col">Revision</TableHead><TableHead scope="col">Status</TableHead><TableHead scope="col">Review</TableHead></TableRow></TableHeader>
   <TableBody>{rows.map(row=><Fragment key={pin(row)}><TableRow>
    {canPublish&&<TableCell>{["draft","deleted","published","archived"].includes(row.state)&&<input aria-label={"Select "+row.title} type="checkbox" disabled={working||loading} checked={selected.includes(pin(row))} onChange={e=>setSelected(e.target.checked?[...selected,pin(row)]:selected.filter(key=>key!==pin(row)))}/>}</TableCell>}
    <TableHead scope="row">{row.title}<small>{row.chapter}{row.attempt&&" · "+row.attempt}</small></TableHead><TableCell>{row.revision}</TableCell><TableCell><span className={manager.badge} data-state={row.state}>{row.state}</span></TableCell>
    <TableCell><div className={styles.rowActions}><button type="button" className="ui-button" disabled={working||loading} onClick={()=>void openPreview(row)}>Preview</button>
     {canPublish&&["draft","published"].includes(row.state)&&<button type="button" className="ui-button" disabled={working||loading} onClick={()=>{setDeleteTarget(row);setMessage("");}} aria-expanded={deleteTarget!==null&&pin(deleteTarget)===pin(row)}>{row.state==="published"?"Delete published question":"Delete draft"}</button>}
     {canPublish&&["deleted","archived"].includes(row.state)&&<button type="button" className="ui-button" disabled={working||loading} onClick={()=>void changeDeletion([row],false)}>Restore question</button>}
    </div></TableCell>
   </TableRow>
   {deleteTarget&&pin(deleteTarget)===pin(row)&&<TableRow><TableCell colSpan={canPublish?6:5}>
    <section className={styles.preview} aria-labelledby="delete-draft-heading">
     <h3 id="delete-draft-heading">Delete this question?</h3>
     <p>{row.title} · revision {row.revision}. You can restore it from the Deleted or Archived filter.</p>
     <div className={styles.controls}>
      <button className="ui-button" disabled={working} onClick={()=>setDeleteTarget(null)}>Cancel</button>
      <button className="ui-button" disabled={working} onClick={()=>void changeDeletion([row],true)}>Confirm delete</button>
     </div>
    </section>
   </TableCell></TableRow>}
   </Fragment>)}</TableBody>
  </Table>
  {!loading&&!rows.length&&<p>No matching question revisions.</p>}
  <div className={styles.controls}>
   <button className="ui-button" disabled={!offset||working||loading} onClick={()=>{setOffset(offset-50);resetView();}}>Previous</button>
   <span>Page {offset/50+1}</span>
   <button className="ui-button" disabled={!more||working||loading} onClick={()=>{setOffset(offset+50);resetView();}}>Next</button>
  </div>
  {preview&&<article className={styles.preview}><h3>{preview.title}</h3><button className="ui-button" onClick={()=>setPreview(null)}>Close preview</button><StructuredParts parts={preview.parts}/></article>}
  {canPublish&&selectedDrafts.length>0&&<form className={styles.publish} onSubmit={e=>{e.preventDefault();void publish();}}>
   <label>Academic review notes<textarea required maxLength={16000} value={evidence} onChange={e=>setEvidence(e.target.value)} placeholder="Record the source checks supporting publication."/></label>
   <button className="ui-button" disabled={working||loading||!selected.length||!evidence.trim()}>Publish selected ({selectedDrafts.length})</button>
  </form>}
 </section>;
}

