"use client";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {Icon} from "@/components/ui/icon";
import {questionHref} from "./destinations";
import type {PracticeEvidenceRow,PracticeReport} from "@/lib/academic/student-data/practice-report.mjs";
import s from "./performance.module.css";

const percent=(value:number|null)=>value===null?"Insufficient data":`${Math.round(value*100)}%`;
const date=(time:number,zone="UTC")=>new Intl.DateTimeFormat("en-IN",{day:"numeric",month:"short",timeZone:zone}).format(time);
const href=(row:PracticeEvidenceRow)=>/^[a-f0-9-]{36}$/i.test(row.sessionId)?`/practice/session/${row.sessionId}?question=${row.ordinal}`:questionHref(row.questionId,row.revision);
const breakdownLabels=["Objectively evaluated","Self-assessed only","Completed without evaluation"];
function Cards({items}:{items:[string,string|number][]}){
  return <div className={s.cards}>{items.map(([label,value])=><div className={s.card} key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>;
}
function Title({title,detail}:{title:string;detail:string}){
  return <header className={s.header}><div><h1>{title}</h1><p>{detail}</p></div><Icon name="chart" size={22}/></header>;
}

export function Performance({report}:{report:PracticeReport}){
  const {totals,breakdown,trend,groups}=report;
  const subjects=new Map<string,{completed:number;correct:number;evaluated:number;due:number}>();
  for(const row of groups){
    const total=subjects.get(row.subject)??{completed:0,correct:0,evaluated:0,due:0};
    total.completed+=row.completed;total.correct+=row.correct;total.evaluated+=row.evaluated;total.due+=row.due;
    subjects.set(row.subject,total);
  }
  return <section className={s.page}>
    <Title title="Practice Performance" detail="Your completion, evaluated accuracy and revision activity."/>
    <Cards items={[["Unique questions completed",totals.completed],["Objectively evaluated responses",totals.evaluated],
      ["Objective accuracy",percent(totals.accuracy)],["Self-assessed written questions",totals.self]]}/>
    <section className={s.block}><h2>Completion breakdown</h2>
      {totals.completed>0?<div className={s.stack} aria-hidden="true">{breakdown.map((count,index)=><span key={index} data-series={index} style={{flexGrow:count}}/>)}</div>:<p>No questions completed yet.</p>}
      <ul className={s.legend}>{breakdownLabels.map((label,index)=><li key={label}><span data-series={index}/>{label}<strong>{breakdown[index]}</strong></li>)}</ul>
    </section>
    <section className={s.block}><h2>Objective accuracy trend</h2>
      {trend.length<2?<p>At least two weeks with verified objective responses are needed for a trend.</p>:
        <div className={s.chart} aria-label="Weekly objective accuracy">{trend.map(bucket=><div key={bucket.week}>
          <strong>{percent(bucket.correct/bucket.total)}</strong><div><span style={{height:`${bucket.correct/bucket.total*100}%`}}/></div>
          <small>{date(bucket.week)}</small><small>{bucket.correct}/{bucket.total}</small>
        </div>)}</div>}
      <p>First attempt {percent(totals.first)} · Repeated attempt {percent(totals.repeat)}</p>
    </section>
    <section className={s.block}><h2>Practice activity</h2>
      <Cards items={[["Unique questions viewed",totals.viewed],["Submitted attempts",totals.submitted],["Questions with typed work",totals.typed],
        ["Questions with handwritten work",totals.handwritten],["Unique solutions revealed",totals.revealed],["Unique questions reviewed",totals.reviewed],
        ["Measured active time",totals.activeMs?`${Math.round(totals.activeMs/60000)} min`:"No samples yet"]]}/>
    </section>
    <section className={s.block}><h2>Subject and chapter performance</h2>
      {subjects.size===0&&<p>Performance appears here after you complete or revise questions.</p>}
      {[...subjects].map(([subject,total])=><details className={s.row} key={subject}>
        <summary>{subject} <small>{total.completed} completed · {total.due} due</small></summary>
        <p>Objective accuracy {percent(total.evaluated?total.correct/total.evaluated:null)}</p>
        <ul className={s.plain}>{groups.filter(row=>row.subject===subject).map(row=><li key={row.chapter}>{row.chapter} · {row.completed} completed · {row.due} due · {percent(row.evaluated?row.correct/row.evaluated:null)}</li>)}</ul>
      </details>)}
    </section>
    <Link href="/practice/revision">My Revision</Link>
  </section>;
}

export function MistakeBook({report}:{report:PracticeReport}){
  const [subject,S]=useState(""),[chapter,C]=useState(""),[concept,T]=useState(""),[difficulty,D]=useState(""),[frequency,F]=useState("1");
  const [state,setState]=useState("all");
  const {mistakes}=report;
  const distinct=(items:(string|null)[])=>[...new Set(items.filter(Boolean))].sort() as string[];
  const field=(label:string,value:string,set:(value:string)=>void,options:string[])=><label>{label}<select value={value} onChange={event=>set(event.target.value)}><option value="">All</option>{options.map(text=><option key={text}>{text}</option>)}</select></label>;
  const matches=mistakes.filter(row=>(!subject||row.subject===subject)&&(!chapter||row.chapter===chapter)&&
    (!concept||row.concepts.includes(concept))&&(!difficulty||row.difficulty===difficulty)&&row.objective+row.self>=Number(frequency)
    &&(state==="all"||(state==="corrected")===row.corrected));
  return <section className={s.page}>
    <Title title="Mistake Book" detail="Revisit verified errors and mistakes you flagged in written work."/>
    <Cards items={[["Unresolved questions",mistakes.filter(row=>!row.corrected).length],["Corrected questions",mistakes.filter(row=>row.corrected).length]]}/>
    <div className={s.filters}>
      {field("Subject",subject,value=>{S(value);C("");},distinct(mistakes.map(row=>row.subject)))}
      {field("Chapter",chapter,C,distinct(mistakes.filter(row=>!subject||row.subject===subject).map(row=>row.chapter)))}
      {field("Concept",concept,T,distinct(mistakes.flatMap(row=>row.concepts)))}
      {field("Difficulty",difficulty,D,distinct(mistakes.map(row=>row.difficulty)))}
      <label>Minimum mistakes<select value={frequency} onChange={event=>F(event.target.value)}>{["1","2","3","5"].map(n=><option key={n}>{n}</option>)}</select></label>
      <label>Status<select value={state} onChange={event=>setState(event.target.value)}><option value="all">All</option><option value="unresolved">Unresolved</option><option value="corrected">Corrected</option></select></label>
    </div>
    {!matches.length&&<p className={s.row}>{mistakes.length?"No mistakes match these filters.":"No verified errors or flagged written mistakes yet."}</p>}
    {matches.map(row=><article className={s.row} key={`${row.questionId}:${row.revision}`}>
      <div className={s.rowHead}><div><h2>{row.title}</h2><p>{row.subject} · {row.chapter}</p></div><small>{row.corrected?"Corrected":"Needs review"}</small></div>
      <div className={s.badges}>{row.objective>0&&<span>{row.objective} objective error{row.objective===1?"":"s"}</span>}
      {row.self>0&&<span>{row.self} self-flagged written {row.self===1?"answer":"answers"}</span>}</div>
      <div className={s.links}><Link href={href(row)}>Open question & solution</Link>{row.noteId&&<Link href={`/notes/${encodeURIComponent(row.noteId)}`}>Personal Notes</Link>}</div>
    </article>)}
    <Link className={s.primary} href="/practice/question-bank?category=previously-incorrect">Practise previously incorrect questions</Link>
  </section>;
}

export function RevisionPlan({report,timezone}:{report:PracticeReport;timezone:string}){
  const router=useRouter();
  const [pending,P]=useState(""),[notice,N]=useState("");
  const today=report.revisions.filter(row=>row.when==="today").length;
  const overdue=report.revisions.filter(row=>row.when==="overdue").length;
  const ready=report.revisions.find(row=>row.when!=="upcoming");
  async function change(row:PracticeReport["revisions"][number],action:string,days?:number){
    P(row.itemId);N("");
    try{
      const response=await fetch("/api/academic/practice-player",{method:"POST",headers:{"content-type":"application/json","x-ca-practice-player":"1"},
        body:JSON.stringify({sessionId:row.sessionId,ordinal:row.ordinal,action,days,dueAt:row.dueAt,requestKey:crypto.randomUUID()})});
      if(!response.ok){const result=await response.json().catch(()=>null);throw new Error(result?.error??"Could not save the revision change.");}
      N(action==="complete-revision"?"Revision recorded.":"Revision date saved.");router.refresh();
    }catch(error){N(error instanceof Error?error.message:"Could not save the revision change.");}finally{P("");}
  }
  return <section className={s.page}>
    <Title title="My Revision" detail="Focus on questions due for another review."/>
    <Cards items={[["Overdue",overdue],["Due today",today],["Mastered by verified practice",report.totals.mastered]]}/>
    <div className={s.plan}><small>YOUR REVISION PLAN</small><h2>{today+overdue} questions to review</h2>
      <p>Based on your revision schedule and manual requests.</p>
      {ready&&<Link className={s.primary} href={href(ready)}>Start Revision</Link>}
    </div>
    {notice&&<p role="status">{notice}</p>}
    <section className={s.block}><h2>Revision priorities</h2>
      {!report.revisions.length&&<p>No revision dates yet. A verified evaluation or manual request can add one.</p>}
      {report.revisions.map(row=><article className={s.row} key={row.questionId}>
        <div className={s.rowHead}><div><h2>{row.title}</h2><p>{row.subject} · {row.chapter}</p></div><small data-when={row.when}>{row.when==="overdue"?"Overdue":row.when==="today"?"Due today":"Upcoming"} · {date(row.dueAt,timezone)}</small></div>
        <p>{row.manual?"Manual request":"Adaptive schedule"}</p>
        <div className={s.links}><Link href={href(row)}>Open question</Link>
          <button disabled={Boolean(pending)} onClick={()=>void change(row,"complete-revision")}>Mark reviewed</button>
          <label>Reschedule <select disabled={Boolean(pending)} value="" onChange={event=>void change(row,"reschedule-revision",Number(event.target.value))}>
            <option value="" disabled>Choose interval</option>{report.intervalDays.map(n=><option key={n} value={n}>In {n} {n===1?"day":"days"}</option>)}
          </select></label>
        </div>
      </article>)}
    </section>
    <section className={s.block}><h2>Adaptive revision cycle</h2><ol className={s.cycle}>
      <li>Practice</li>{report.intervalDays.map(n=><li key={n}><strong>{n}</strong> {n===1?"day":"days"}</li>)}
    </ol><p>Intervals increase with consecutive reliable correct responses. Manual dates take precedence.</p></section>
  </section>;
}
