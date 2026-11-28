'use client';

import {useState,type FormEvent} from 'react';
import {resourceLevels} from '@/lib/resources/curated-types';
import styles from '@/components/questions/question-bank.module.css';

type Question={question_id:string;revision:number;title:string;subject:string;chapter:string;level:string};
export function TestBuilder({questions}:{questions:Question[]}){
 const [level,setLevel]=useState('intermediate'),[term,setTerm]=useState(''),[selected,setSelected]=useState<Question[]>([]);
 const [message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const matches=questions.filter(q=>q.level===level&&!selected.some(s=>s.question_id===q.question_id)
  &&[q.title,q.subject,q.chapter].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
 async function publish(event:FormEvent<HTMLFormElement>){
  event.preventDefault();
  const form=event.currentTarget;
  setBusy(true);setMessage('');
  try{
   const response=await fetch('/api/admin/test-centre',{method:'POST',headers:{'x-ca-test-editor':'1'},body:new FormData(form)});
   if(!response.ok)throw Error((await response.json()).error);
   setMessage('Published to the Test Centre.');setSelected([]);form.reset();
  }catch(error){setMessage(error instanceof Error?error.message:'Unable to publish.');}
  finally{setBusy(false);}
 }
 return <form onSubmit={publish}>
  <section className={styles.card}>
   <div className={styles.form}>
    <label>Test title<input name="title" required maxLength={240}/></label>
    <label>Level<select name="level" value={level} onChange={e=>{setLevel(e.target.value);setSelected([]);}}>{resourceLevels.map(x=><option key={x}>{x}</option>)}</select></label>
    <label>Type<select name="kind"><option value="chapter">Chapter test</option><option value="subject">Subject test</option><option value="mock">Full mock</option></select></label>
    <label>Duration in minutes<input name="duration" required type="number" min="1" max="300" defaultValue="30"/></label>
   </div>
  </section>
  <section className={styles.card}><h2>Add published questions</h2>
   <input type="search" aria-label="Find questions" placeholder="Search questions, subjects or chapters" value={term} onChange={e=>setTerm(e.target.value)}/>
   {matches.length===0&&<p>No published questions match.</p>}
   <ul>{matches.slice(0,25).map(q=><li key={q.question_id}><button type="button" disabled={selected.length===30} onClick={()=>setSelected([...selected,q])}>Add {q.title}</button> {q.subject} / {q.chapter}</li>)}</ul>
   {matches.length>25&&<p>Search to narrow the results.</p>}
  </section>
  <section className={styles.card}><h2>Test paper</h2>
   <p>Questions appear in the order below. Add answer options to score a question as an MCQ.</p>
   {selected.map((q,index)=><article key={q.question_id} className={styles.card}>
    <input type="hidden" name="question" value={q.question_id+':'+q.revision}/>
    <h3>{index+1}. {q.title}</h3>
    <div className={styles.form}>
     <label>MCQ options, one per line<textarea style={{minHeight:88}} name={'options:'+q.question_id} maxLength={3005}/></label>
     <label>Correct option number<input name={'correct:'+q.question_id} type="number" min="1" max="6"/></label>
    </div>
    <button type="button" onClick={()=>setSelected(selected.filter(item=>item.question_id!==q.question_id))}>Remove</button>
   </article>)}
   <button disabled={busy||!selected.length}>{busy?'Publishing...':'Publish test'}</button>
   <p role="status">{message}</p>
  </section>
 </form>;
}
