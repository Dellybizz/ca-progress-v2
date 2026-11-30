'use client';
import Link from 'next/link';

import {useState,type FormEvent} from 'react';
import {useRouter} from 'next/navigation';
import {resourceLevels} from '@/lib/resources/curated-types';
import type {QuestionVersion} from '@/lib/questions/service';
import {questionTypes,validateContent,type Content} from '@/lib/questions/content';
import {QuestionBlocks} from './blocks';
import styles from './question-bank.module.css';

const fields = [['title','Title'],['subject','Subject'],['chapter','Chapter'],['scheme','Syllabus scheme'],['applicability','Applicability / assessment year']] as const;
const example=JSON.stringify({
 caseStudy:[],
 parts:[{label:'(a)',choice:'',prompt:[{type:'text',text:'Enter the question.'}],solution:[{type:'text',text:'Enter the worked solution.'}],rubric:[{criterion:'Enter a marking criterion.',marks:1}]}],
},null,2);

export function QuestionEditor({questions,resources}:{questions:QuestionVersion[];resources:{id:string;title:string;level:string;state:string}[]}) {
 const router=useRouter();
 const [editing,setEditing]=useState<QuestionVersion>();
 const [content,setContent]=useState(example);
 const [advanced,setAdvanced]=useState(false);
 const [preview,setPreview]=useState<ReturnType<typeof validateContent>>();
 const [status,setStatus]=useState('');
 const [busy,setBusy]=useState(false);
 const savedTags = editing ? JSON.parse(editing.content) as Content : null;
 function edit(item?:QuestionVersion){
  setEditing(item);setAdvanced(Boolean(item));setContent(item?JSON.stringify(JSON.parse(item.content),null,2):example);setPreview(undefined);
 }
 async function submit(event:FormEvent<HTMLFormElement>,publish=false){
  event.preventDefault();
  const body=new FormData(event.currentTarget);
  body.set('action',publish?'publish':'draft');
  if(!publish&&!advanced){
   body.set('content',JSON.stringify({parts:[{label:'(a)',prompt:[{type:'text',text:body.get('prompt')}],
    solution:[{type:'text',text:body.get('solution')}],rubric:[{criterion:body.get('criterion'),marks:Number(body.get('marks'))}]}]}));
   for(const field of ['prompt','solution','criterion','marks'])body.delete(field);
  }
  setBusy(true);setStatus('');
  try{
   const response=await fetch('/api/admin/question-bank',{method:'POST',headers:{'x-ca-question-editor':'1'},body});
   if(!response.ok) throw Error((await response.json()).error);
   setStatus(publish?'Version approved and published.':'New draft revision saved.');
   if(!publish) edit();
   router.refresh();
  }catch(error){setStatus(error instanceof Error?error.message:'Request failed.');}
  finally{setBusy(false);}
 }
 return <main className={styles.bank}>
  <Link href="/admin/resources/library">Resource Manager</Link><h1>Question Bank</h1>
  <p role="status">{status}</p>
  <section className={styles.card}>
   <h2>{editing?'Create a revision':'New question'}</h2>
   {!editing&&<button type="button" aria-pressed={advanced} onClick={()=>{setAdvanced(!advanced);setPreview(undefined);}}>{advanced?'Use simple editor':'Use structured editor'}</button>}
   <form key={editing?editing.question_id+editing.revision:'new'} className={styles.form} onSubmit={event=>void submit(event)}>
    <input type="hidden" name="id" value={editing?.question_id??''}/>
    <input type="hidden" name="revision" value={editing?.revision??''}/>
    <label>Level<select name="level" defaultValue={editing?.level??'intermediate'}>{resourceLevels.map(level=><option key={level}>{level}</option>)}</select></label>
    <label>Difficulty<select name="difficulty" defaultValue={editing?.difficulty??'standard'}>{['introductory','standard','advanced'].map(value=><option key={value}>{value}</option>)}</select></label>
    {fields.map(([key,label])=><label key={key}>{label}<input name={key} required={key!=='applicability'} maxLength={240} defaultValue={editing?.[key]}/></label>)}
    <label>Question type<select name="question_type" defaultValue={savedTags?.questionType??''}><option value="">Unclassified</option>{questionTypes.map(type=><option key={type}>{type}</option>)}</select></label>
    <label>Topic<input name="topic" maxLength={160} defaultValue={savedTags?.topic}/></label>
    <label>Source PDF<select name="resource_id" defaultValue={editing?.resource_id??''}><option value="">Original question</option>{resources.map(resource=><option value={resource.id} key={resource.id}>{resource.title} / {resource.level} / {resource.state}</option>)}</select></label>
    <label>Source page<input name="source_page" type="number" min="1" max="10000" defaultValue={editing?.source_page??''}/></label>
    <label>Source question number<input name="source_number" maxLength={80} defaultValue={editing?.source_number??''}/></label>
    {advanced?<><label className={styles.full}>Question, solution and marking rubric<textarea name="content" required maxLength={60000} value={content} onChange={event=>setContent(event.target.value)}/></label>
    <div className={styles.full}>Use text, equation (LaTeX), table (headers and rows) or image (URL and alt text) blocks. A blank choice is compulsory. Give alternatives the same choice label and marks.</div></>:<>
     <label className={styles.full}>Question<textarea className={styles.simpleText} name="prompt" required maxLength={5000}/></label>
     <label className={styles.full}>Worked solution<textarea className={styles.simpleText} name="solution" required maxLength={5000}/></label>
     <label>Marking criterion<input name="criterion" required maxLength={500}/></label>
     <label>Marks<input name="marks" type="number" step="0.5" min="0.5" max="100" required/></label>
    </>}
    <div className={styles.row}><button disabled={busy}>Save draft</button>
     {advanced&&<button type="button" onClick={()=>{try{setPreview(validateContent(content));setStatus('');}catch(error){setStatus(String(error));setPreview(undefined);}}}>Preview edits</button>}
     {editing&&<button type="button" onClick={()=>edit()}>Cancel</button>}</div>
   </form>
   {preview&&<section className={styles.card}>
    <h2>Preview / {preview.marksHalf/2} marks</h2>
    <QuestionBlocks blocks={preview.content.caseStudy}/>
    {preview.content.parts.map(part=><section key={part.label}>
     <h3>{part.label}{part.choice?' / Choice '+part.choice:''}</h3>
     <QuestionBlocks blocks={part.prompt}/><h4>Worked solution</h4><QuestionBlocks blocks={part.solution}/>
     <ul>{part.rubric.map((step,index)=><li key={index}>{step.criterion} / {step.marks}</li>)}</ul>
    </section>)}
   </section>}
  </section>
  <h2>Questions</h2>
  {questions.length===0&&<p>No questions have been added.</p>}
  {questions.map(question=><article className={styles.card} key={question.question_id}>
   <strong>{question.title}</strong><p>{question.subject} / {question.chapter} / {question.state} v{question.revision}</p>
   <div className={styles.row}><button type="button" disabled={busy} onClick={()=>edit(question)}>Revise</button>
   <details><summary>Review saved version</summary>
    {JSON.parse(question.content).parts.map((part: import('@/lib/questions/content').Part)=><section key={part.label}>
     <h3>{part.label}{part.choice?' / Choice '+part.choice:''}</h3><QuestionBlocks blocks={part.prompt}/>
     <h4>Worked solution</h4><QuestionBlocks blocks={part.solution}/>
     <ul>{part.rubric.map((step,index)=><li key={index}>{step.criterion} / {step.marks}</li>)}</ul>
    </section>)}
   </details>
   {question.state==='draft'&&<form className={styles.row} onSubmit={event=>void submit(event,true)}>
    <input type="hidden" name="id" value={question.question_id}/><input type="hidden" name="revision" value={question.revision}/>
    <label><input type="checkbox" name="approved" value="yes" required/> I reviewed the prompt, solution and marks</label>
    <button disabled={busy}>Approve and publish</button>
   </form>}</div>
  </article>)}
 </main>;
}
