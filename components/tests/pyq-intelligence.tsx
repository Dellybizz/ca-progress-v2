import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import Link from 'next/link';
import {examIntelligence} from '@/lib/tests/centre-intelligence';
import {resourceLevels} from '@/lib/resources/curated-types';
import styles from '@/components/questions/question-bank.module.css';

const sources = {pyq:'Previous-year papers',mtp:'Mock test papers',rtp:'Revision test papers'};
const attemptKey = (paper:{year:number;session:string}) => JSON.stringify([paper.year,paper.session.toLowerCase()]);
const attemptLabel = (paper:{year:number;session:string}) => `${paper.session} ${paper.year}`;

export async function PyqIntelligence({level,subject,scheme,source}:{level:string;subject:string;scheme:string;source:string}){
 const year=new Date().getUTCFullYear();
 const category=Object.hasOwn(sources,source)?source as keyof typeof sources:'pyq';
 const {papers,evidence}=await examIntelligence(level,category,year);
 const subjects=[...new Set(papers.map(paper=>paper.subject))].sort();
 const schemes=[...new Set(papers.map(paper=>paper.scheme))].sort();
 const selected=papers.filter(paper=>(!subject||paper.subject===subject)&&(!scheme||paper.scheme===scheme));
 const groups=new Map<string,typeof selected>();
 for(const paper of selected){
  const key=JSON.stringify([paper.subject,paper.scheme]);
  const group=groups.get(key)??[];
  group.push(paper);
  groups.set(key,group);
 }

 return <main className={styles.bank}>
  <nav className={styles.row} aria-label="Resource tools">
   <Link href={`/resources/practice?level=${level}`}>Question Bank</Link>
   <Link href={`/resources/practice?view=revision&level=${level}`}>Revision Hub</Link>
  </nav>
  <h1>Exam Intelligence</h1>
  <form className={styles.form}>
   <input type="hidden" name="view" value="pyq"/>
   <label>Level<select name="level" defaultValue={level}>{resourceLevels.map(item=><option key={item}>{item}</option>)}</select></label>
   <label>Source<select name="source" defaultValue={category}>{Object.entries(sources).map(([key,label])=><option value={key} key={key}>{label}</option>)}</select></label>
   <label>Subject<select name="subject" defaultValue={subject}><option value="">All subjects</option>{subjects.map(item=><option key={item}>{item}</option>)}</select></label>
   <label>Syllabus scheme<select name="scheme" defaultValue={scheme}><option value="">All schemes</option>{schemes.map(item=><option key={item}>{item}</option>)}</select></label>
   <button>Apply filters</button>
  </form>
  <p>{sources[category]} · {year-14}–{year}. Marks and weightage reflect linked, published questions.</p>
  {!groups.size&&<p>No published papers match these filters.</p>}
  {[...groups.entries()].map(([key,group])=>{
   const byId=new Map(group.map(paper=>[paper.id,paper]));
   const linked=evidence.filter(row=>byId.has(row.resource_id));
   const attempts=[...new Map(group.map(paper=>[attemptKey(paper),paper])).entries()];
   const attemptIds=new Map(group.map(paper=>[paper.id,attemptKey(paper)]));
   const totals=new Map<string,number>();
   const cells=new Map<string,typeof linked>();
   const repeats=new Map<number,typeof linked>();
   for(const row of linked){
    totals.set(row.chapter,(totals.get(row.chapter)??0)+row.marks_half);
    const cell=JSON.stringify([row.chapter,attemptIds.get(row.resource_id)]);
    const items=cells.get(cell)??[];
    items.push(row);
    cells.set(cell,items);
    const matches=repeats.get(row.exact_match)??[];
    matches.push(row);
    repeats.set(row.exact_match,matches);
   }
   const chapters=[...totals].sort((a,b)=>b[1]-a[1]);
   const total=linked.reduce((sum,row)=>sum+row.marks_half,0);
   const repeated=[...repeats.values()].filter(rows=>new Set(rows.map(row=>attemptIds.get(row.resource_id))).size>1);
   return <section className={styles.card} key={key}>
    <h2>{group[0].subject} · {group[0].scheme}</h2>
    <p>{group.length} published papers · {linked.length} linked questions</p>
    <details>
     <summary>Papers included</summary>
     <ul>{group.map(paper=><li key={paper.id}><Link href={`/resources/library/${paper.id}`}>{attemptLabel(paper)} · {paper.title}</Link></li>)}</ul>
    </details>
    {!chapters.length ? <p>No linked question marks yet.</p> : <>
     <h3>Chapter weightage</h3>
     <div className={styles.weightage}>{chapters.map(([chapter,marks])=><div key={chapter}>
      <span>{chapter}</span><strong>{Math.round(100*marks/total)}%</strong>
      <progress value={marks} max={total} aria-label={`${chapter} share of tagged marks`}/>
     </div>)}</div>
     <h3>Chapter appearances by attempt</h3>
     <p>Cells without linked evidence are marked “Unknown”. A paper may be only partially tagged.</p>
     <Table label="Chapter appearances by attempt" layout="scroll" scrollClassName={styles.scroll} className={styles.heatmap}>
      <TableHeader><TableRow><TableHead scope="col">Chapter</TableHead>{attempts.map(([attempt,paper])=><TableHead scope="col" key={attempt}>{attemptLabel(paper)}</TableHead>)}</TableRow></TableHeader>
      <TableBody>{chapters.map(([chapter])=><TableRow key={chapter}>
       <TableHead scope="row">{chapter}</TableHead>{attempts.map(([attempt,paper])=>{
        const rows=cells.get(JSON.stringify([chapter,attempt]));
        if(!rows)return <TableCell key={attempt}>Unknown</TableCell>;
        const marks=rows.reduce((sum,row)=>sum+row.marks_half,0)/2;
        return <TableCell key={attempt} data-marks={marks<5?'low':marks<10?'medium':'high'}>
         <details><summary aria-label={`${chapter}, ${attemptLabel(paper)}, ${marks} linked marks`}>{marks}</summary>
          <ul>{rows.map(row=><li key={row.question_id + ":" + row.revision + ":" + row.resource_id}><Link href={`/resources/practice?question=${row.question_id}&revision=${row.revision}`}>{row.title}</Link> · {row.marks_half/2} marks</li>)}</ul>
         </details>
        </TableCell>;
       })}
      </TableRow>)}</TableBody>
     </Table>
     <h3>Exact question repeats</h3>
     {repeated.length?<ul>{repeated.map(rows=><li key={rows[0].exact_match}>
      <strong>{rows[0].title}</strong>
      <ul>{rows.map(row=><li key={row.question_id + ":" + row.revision + ":" + row.resource_id}><Link href={`/resources/practice?question=${row.question_id}&revision=${row.revision}`}>{attemptLabel(byId.get(row.resource_id)!)} · Q{row.source_number}</Link></li>)}</ul>
     </li>)}</ul>:<p>No exact repeats found in the linked questions.</p>}
    </>}
   </section>;
  })}
 </main>;
}

