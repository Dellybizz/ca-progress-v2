import Link from 'next/link';
import {revisionEvidence} from '@/lib/tests/centre-intelligence';
import {RevisionActions} from './revision-actions';
import styles from '@/components/questions/question-bank.module.css';

const day=86400000;
const percent=(earned:number,max:number)=>Math.round(100*earned/max);
const date=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'});

export async function RevisionIntelligence({userId,level}:{userId:string;level:string}){
 const rows=await revisionEvidence(userId,level);
 if(!rows)return <section className={styles.card}><h2>Revision insights</h2><p>Available on paid plans.</p></section>;
 const chapters=new Map<string,{subject:string;chapter:string;scheme:string;count:number;earned:number;max:number}>();
 const schemes=new Map<string,{count:number;earned:number;max:number}>();
 for(const row of rows){
  const key=JSON.stringify([row.subject,row.chapter,row.scheme]);
  const chapter=chapters.get(key)??{subject:row.subject,chapter:row.chapter,scheme:row.scheme,count:0,earned:0,max:0};
  const scheme=schemes.get(row.scheme)??{count:0,earned:0,max:0};
  for(const group of [chapter,scheme]){group.count++;group.earned+=row.earned_half;group.max+=row.max_half;}
  chapters.set(key,chapter);schemes.set(row.scheme,scheme);
 }
 const due=rows.filter(row=>row.earned_half<row.max_half).map(row=>{
  const score=row.earned_half/row.max_half;
  return {...row,due:row.updated_at+(score<0.5?1:score<0.75?3:7)*day};
 }).sort((a,b)=>a.due-b.due).slice(0,20);
 return <section className={styles.card}>
  <h2>Revision insights</h2>
  <Link href={`/resources/practice?view=pyq&level=${level}`}>View previous-year paper trends</Link>
  <p>Based on the latest self-assessment for each of up to 100 written questions. AI estimates and reviewer marks are excluded.</p>
  {!rows.length&&<p>Save self-assessed marks on a submitted written answer to start building revision history.</p>}
  {[...schemes.entries()].map(([scheme,total])=><p key={scheme}><strong>{scheme} indicative readiness</strong>{' � '}
   {total.count>=5?`${percent(total.earned,total.max)}% across ${total.count} questions`:
    `Need at least 5 self-assessed questions (${total.count} recorded)`}</p>)}
  {!!chapters.size&&<h3>Chapter mastery</h3>}
  {[...chapters.values()].sort((a,b)=>a.earned/a.max-b.earned/b.max).map(chapter=>
   <article key={JSON.stringify([chapter.subject,chapter.chapter,chapter.scheme])} className={styles.card}>
    <h4>{chapter.chapter}</h4><p>{chapter.subject} � {chapter.scheme} � {percent(chapter.earned,chapter.max)}% across {chapter.count} assessed {chapter.count===1?'question':'questions'}</p>
    <RevisionActions selection={{level,subject:chapter.subject,chapter:chapter.chapter,scheme:chapter.scheme}}/>
   </article>)}
  {!!due.length&&<h3>Suggested spaced revision</h3>}
  {due.map(row=>{
   const attempt=`/tests/centre?attempt=${row.attempt_id}#question-${row.question_id}`;
   const selection={level,subject:row.subject,chapter:row.chapter,scheme:row.scheme,questionId:row.question_id,revision:row.revision};
   return <article key={row.question_id} className={styles.card}>
    <h4>{row.title}</h4><p>{row.chapter} � {row.earned_half/2} / {row.max_half/2} � {row.due<=Date.now()?'Due now':date.format(row.due)}</p>
    {row.gaps.length>0&&<><p>Rubric steps to practise</p><ul>{row.gaps.map((gap,index)=><li key={index}>{gap}</li>)}</ul></>}
    <div className={styles.row}><Link href={attempt}>Review past answer</Link>
     {row.paper_id&&<Link href={`/resources/library/${row.paper_id}?page=${row.source_page??1}`}>Open source paper</Link>}
    </div>
    <RevisionActions selection={selection} dueAt={row.due} sourceLink={attempt}/>
   </article>;
  })}
 </section>;
}
