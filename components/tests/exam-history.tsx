import Link from 'next/link';
import type {examHistory} from '@/lib/tests/exam-history';
import {targetedExamPractice} from '@/lib/tests/exam-history';
import {summarizeExams} from '@/lib/tests/exam-metrics.mjs';
import styles from './exam-result.module.css';

type History=Awaited<ReturnType<typeof examHistory>>;
type Params={status?:string;q?:string;cohort?:string;ref?:string;page?:string;format?:string;attemptType?:string};
const labels:Record<string,string>={active:'In progress',expired:'Time expired',submitted:'Submitted · Awaiting release',
 pending:'Awaiting evaluation',partial:'Partially evaluated','self-assessed':'Self-assessed',evaluated:'Evaluated'};
const display=(name:string)=>name.replaceAll('-',' ');
const fmt=(value:number|null|undefined)=>value==null?'—':Math.round(value)+'%';
const stamp=(date:number)=>new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeZone:'Asia/Kolkata'}).format(date);

function Chart({trend}:{trend:History['summary']['cohorts'][number]['trend']}){
 if(trend.length<2)return <p>Two comparable evaluated attempts are required for a trend.</p>;
 const coord=(index:number,value:number)=>[42+index*610/(trend.length-1),145-128*Math.min(100,Math.max(0,value))/100];
 return <figure className={styles.trend}><svg viewBox="0 0 680 162" role="img" aria-label="Score trend on a zero to 100 percent scale">
  {[0,25,50,75,100].map(value=>{const [,y]=coord(0,value);return <g key={value}><text x="0" y={y+4}>{value}%</text><path d={`M42 ${y}H652`}/></g>;})}
  {(['percent','objective','written'] as const).map((key,index)=><g key={key} data-series={index}>
   {trend.map((row,i)=>{
    const value=row[key],prev=trend[i-1]?.[key];
    if(value===null)return null;
    const [x,y]=coord(i,value);
    return <g key={row.id}>{prev!=null&&<line x1={coord(i-1,prev)[0]} y1={coord(i-1,prev)[1]} x2={x} y2={y}/>}<circle cx={x} cy={y} r={3}><title>{`${stamp(row.date)} · ${key}: ${fmt(value)}`}</title></circle></g>;
   })}
  </g>)}
 </svg><figcaption>Overall · Objective · Descriptive. Dates and values appear on chart points.</figcaption></figure>;
}

export async function ExamHistory({data,mode,params,historyPath}:{data:History;historyPath?:string;mode:'attempts'|'performance';params:Params}){
 const url=(view:string,changes:Params={})=>{
  const query=Object.fromEntries(Object.entries(changes).filter(([,value])=>value));
  if(view==='attempts'&&historyPath)return historyPath+'?'+new URLSearchParams(query);
  return '/tests/centre?'+new URLSearchParams({mode:view,...query});
 };
 const {attempts}=data;
 const ref=attempts.find(row=>row.id===params.ref);
 const summary=ref?summarizeExams([ref]):data.summary;
 const groups=summary.cohorts;
 const cohort=groups.find(group=>group.key===params.cohort)??groups[0];
 const matching=attempts.filter(row=>(!params.status||row.status===params.status)&&(!params.format||row.format===params.format)
  &&(!params.attemptType||(params.attemptType==='first')===(row.number===1))
  &&(!params.q||[row.title,row.format,row.level,...row.lines.map(line=>line.subject??'')].some(value=>value.toLowerCase().includes(params.q!.toLowerCase().slice(0,120)))));
 const pages=Math.max(1,Math.ceil(matching.length/16));
 const page=Math.min(pages,Math.max(1,parseInt(params.page??'1',10)||1));
 const chapters=await Promise.all(summary.chapters.slice(0,12).map(async row=>({...row,href:await targetedExamPractice(row.questionId,row.revision)})));
 const subjects=new Map<string,{earned:number;maximum:number}>();
 for(const row of summary.chapters){
  const total=subjects.get(row.subject)??{earned:0,maximum:0};
  total.earned+=row.earned;total.maximum+=row.maximum;subjects.set(row.subject,total);
 }
 return <div className={styles.result}>
  <nav className={styles.resultNav}><Link aria-current={mode==='performance'?'page':undefined} href={url('performance')}>Test Performance</Link>
   <Link aria-current={mode==='attempts'?'page':undefined} href={url('attempts')}>My Test History</Link></nav>
  {mode==='performance'?<>
   <section className={styles.panel}><h1>{ref?'Where you lost marks':'Test Performance'}</h1>
    {ref&&<p>{ref.title} · <Link href={'?attempt='+ref.id}>Examination result</Link></p>}
    <div className={styles.metrics}>
     {(ref?[['Marks available',ref.maximum===null?'—':ref.maximum/2],['Marks earned',ref.score===null?'—':ref.score/2],
      ['Lost on evaluated attempts',summary.chapters.reduce((n,row)=>n+row.lost,0)/2],['Known unattempted marks',summary.unattempted/2]]:
      [['Evaluated tests',summary.evaluated],['Average score',fmt(cohort?.average)],['Best score',fmt(cohort?.best)],
       ['Recent improvement',cohort?.improvement==null?'—':`${cohort.improvement>=0?'+':''}${Math.round(cohort.improvement)} pts`]]).map(([label,value])=>
       <div key={label}><small>{label}</small><strong>{value}</strong></div>)}
    </div>
    {!ref&&<><h2>Score trend</h2>{cohort?<><form className={styles.cohort}><input type="hidden" name="mode" value="performance"/>
     <label>Comparable attempts <select name="cohort" defaultValue={cohort.key}>{groups.map(group=>{
      const [level,format,mode,half,difficulty]=JSON.parse(group.key) as [string,string,string,number,string];
      return <option key={group.key} value={group.key}>{[level,display(format),mode,half/2+' marks',difficulty].join(' · ')}</option>;
     })}</select></label><button>Apply</button></form><Chart trend={cohort.trend}/></>:<p>Score trends will appear after an independently evaluated examination is released.</p>}</>}
    <p><small>{summary.first} first attempts · {summary.retakes} retakes · {summary.attempted/2} tracked attempted marks · {summary.unattempted/2} known unattempted marks</small></p>
    <p><small>{summary.timeCount?Math.round(summary.elapsed/60000)+' minutes across '+summary.timeCount+' timed submissions':'No measured examination time'}</small></p>
   </section>
   {!ref&&<section className={styles.panel}><h2>Subject-wise performance</h2>{[...subjects].map(([subject,row])=><div key={subject} className={styles.section}>
    <span>{subject}</span><strong>{fmt(row.earned*100/row.maximum)}</strong>
    <progress aria-label={subject} value={Math.max(0,row.earned)} max={row.maximum}/></div>)}
    {!subjects.size&&<p>No released question-level marks are available.</p>}</section>}
   <section className={styles.panel}><h2>Chapter-wise revision priorities</h2>
    {!chapters.length&&<p>No independently evaluated chapter evidence yet.</p>}
    {chapters.map(row=><div className={styles.section} key={row.subject+'|'+row.chapter}><span>{row.chapter} · {row.subject}</span>
     <strong>{row.earned/2} / {row.maximum/2}</strong><progress aria-label={row.chapter} max={row.maximum} value={Math.max(0,row.earned)}/>
     <small>{row.lost/2} lost on evaluated responses · {row.omitted/2} unattempted</small>
     {row.href&&<Link href={row.href}>Practise related concepts →</Link>}</div>)}
    <Link href="/practice/mistakes">Mistake Book</Link> · <Link href="/practice/revision">My Revision</Link>
   </section>
  </>:<section className={styles.panel}><h1>My Test History</h1>
   <nav className={styles.resultNav}>{[['','All'],['evaluated','Evaluated'],['pending','Pending'],['partial','Partial'],['submitted','Submitted'],['self-assessed','Self-assessed']].map(([value,label])=>
    <Link key={value} aria-current={(params.status??'')===value?'page':undefined} href={url('attempts',{...params,status:value,page:undefined})}>{label}</Link>)}</nav>
   <form className={styles.cohort}><input type="hidden" name="mode" value="attempts"/><input type="hidden" name="status" value={params.status??''}/>
    <label>Search exams <input name="q" defaultValue={params.q} maxLength={120}/></label>
    <label>Format <select name="format" defaultValue={params.format}><option value="">All formats</option>
     {[...new Set(attempts.map(row=>row.format))].map(format=><option value={format} key={format}>{display(format)}</option>)}</select></label>
    <label>Attempt <select name="attemptType" defaultValue={params.attemptType}><option value="">All attempts</option><option value="first">First attempt</option><option value="retake">Retake</option></select></label>
    <button>Apply</button></form>
   {!matching.length&&<p>{attempts.length?'No examinations match these filters.':'Your examinations will appear after you start a timed test.'}</p>}
   {matching.slice((page-1)*16,page*16).map(row=><article key={row.id} className={styles.historyCard}>
    <header><div><strong>{row.title}</strong><small>{display(row.format)} · {row.submittedAt?stamp(row.submittedAt):'In exam history'} · Attempt {row.number}</small></div>
     <strong>{row.score!==null?`${row.score/2}/${(row.maximum??0)/2}`:row.self.maximum?`${row.self.awarded/2}/${row.self.maximum/2} self-assessed`:labels[row.status]}</strong></header>
    <footer><small>{labels[row.status]}{row.revision?' · Result revision '+row.revision:''}</small>
     <Link href={'?attempt='+row.id}>{row.status==='active'?'Resume exam':row.status==='evaluated'||row.status==='self-assessed'?'View result':'View submission'} →</Link></footer>
   </article>)}
   {pages>1&&<nav className={styles.resultNav}>{page>1&&<Link href={url('attempts',{...params,page:String(page-1)})}>Previous</Link>}
    <span>Page {page} of {pages}</span>{page<pages&&<Link href={url('attempts',{...params,page:String(page+1)})}>Next</Link>}</nav>}
  </section>}
 </div>;
}
