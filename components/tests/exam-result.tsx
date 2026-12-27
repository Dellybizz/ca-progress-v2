import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import Link from 'next/link';
import type {ReactNode} from 'react';
import type {JSONContent} from '@tiptap/core';
import {Icon} from '@/components/ui/icon';
import {StructuredBlocks} from '@/components/questions/structured-question';
import {expertCreditBalance} from '@/lib/tests/centre-expert-review';
import {ExpertReviewSummary} from './expert-review-summary';
import type {examinationResult} from '@/lib/tests/exam-results';
import {examDocument} from '@/lib/tests/exam-response.mjs';
import {ResultAction} from './exam-result-actions';
import styles from './exam-result.module.css';

type Result=NonNullable<Awaited<ReturnType<typeof examinationResult>>>;
const labels={objective:'Objective evaluation',faculty:'Faculty evaluation',self:'Self-assessment',pending:'Awaiting evaluation',
 omitted:'Unanswered',excluded:'Choice excluded'};
const marks=(half:number|null)=>half===null?'—':String(half/2);
function RenderNode({node}:{node:JSONContent}):ReactNode{
 const children=node.content?.map((item,index)=><RenderNode key={index} node={item}/>);
 switch(node.type){
 case 'text':return (node.marks??[]).reduce<ReactNode>((value,mark)=>mark.type==='bold'?<strong>{value}</strong>:mark.type==='italic'?<em>{value}</em>:
  mark.type==='underline'?<u>{value}</u>:value,node.text??'');
 case 'paragraph':return <p>{children}</p>;
 case 'heading':return <h4>{children}</h4>;
 case 'bulletList':return <ul>{children}</ul>;
 case 'orderedList':return <ol>{children}</ol>;
 case 'listItem':return <li>{children}</li>;
 case 'table':return <div className={styles.scroll}><table><tbody>{children}</tbody></table></div>;
 case 'tableRow':return <tr>{children}</tr>;
 case 'tableHeader':return <th>{children}</th>;
 case 'tableCell':return <td>{children}</td>;
 case 'hardBreak':return <br/>;
 case 'math':return typeof node.attrs?.expression==='string'?<StructuredBlocks blocks={[{type:'formula',latex:node.attrs.expression}]}/>:null;
 default:return children;
 }
}

export async function ExamResult({result,user}:{result:Result;user:string}){
 const {gates,lines}=result;
 const independents=lines.filter(line=>['faculty','objective','omitted'].includes(line.method));
 const independentHalf=independents.reduce((sum,line)=>sum+(line.awarded??0),0);
 const independentMaximum=independents.reduce((sum,line)=>sum+line.maximum,0);
 const fullyIndependent=independentMaximum===result.available && independents.length>0;
 const separate=lines.filter(line=>line.method==='self');
 const pending=lines.filter(line=>line.method==='pending');
 const hasEvidence=independents.length>0||separate.length>0;
 const score=fullyIndependent?Math.max(0,independentHalf):null;
 const percent=score===null||!result.available?null:Math.round(score*100/result.available);
 const elapsed=result.duration===null?null:Math.floor(result.duration/60000);
 const summary=gates.results?(!hasEvidence?'Awaiting evaluation':pending.length?'Partially evaluated':'Results released'):'Submitted · Awaiting release';
 const sections=[...new Set(lines.map(line=>line.section))];
 const hasScripts=lines.some(line=>line.pages.length)||result.unassignedPages.length>0;
 const hasCredits=result.mayReview&&hasScripts&&await expertCreditBalance(user)>0;
 return <article className={styles.result}>
  <header className={styles.hero}>
   <Icon name="checklist" size={26}/><h1>Examination Result</h1><p>{result.title}</p>
   <div className={styles.ring} style={{background:percent===null?undefined:
     `conic-gradient(var(--color-success,#26836b) ${Math.min(100,percent)}%, var(--color-border) 0)`}}>
    <div><strong>{gates.results?marks(score):'—'}</strong><small>{result.available===null?'Marks':'out of '+marks(result.available)}</small></div>
   </div>
   <strong>{percent!==null&&gates.results?`${percent}% overall score`:summary}</strong>
   {result.mayRetake&&<Link href={`/practice/tests?view=custom&paperId=${result.testId}`}>Review instructions to retake</Link>}
   {percent!==null&&gates.results&&<small>{summary} · independently evaluated</small>}
  </header>
  <div className={styles.metrics}>
   <div><small>Independent marks</small><strong>{gates.results&&independentMaximum?marks(fullyIndependent?score:independentHalf)+' / '+marks(independentMaximum):'—'}</strong></div>
   <div><small>Self-assessed marks</small><strong>{gates.results&&separate.length?marks(separate.reduce((n,l)=>n+(l.awarded??0),0))+' / '+marks(separate.reduce((n,l)=>n+l.maximum,0)):'—'}</strong></div>
   <div><small>Examination time</small><strong>{elapsed===null?'Unavailable':`${Math.floor(elapsed/60)}h ${elapsed%60}m`}</strong></div>
   <div><small>Attempted marks</small><strong>{result.unassignedPages.length?'Partly unassigned':marks(lines.filter(line=>line.attempted&&line.method!=='excluded').reduce((n,l)=>n+l.maximum,0))}</strong></div>
  </div>
  {!gates.results&&<p role="status">Your responses are locked. Marks will appear when the configured result release permits access.</p>}
  {gates.results&&<>
   <section className={styles.panel}><Link href={`/tests/centre?mode=performance&ref=${result.id}`}>Where you lost marks →</Link><h2>Section-wise performance</h2>
    {sections.map(section=>{
     const graded=independents.filter(line=>line.section===section);
     const earned=graded.reduce((n,l)=>n+(l.awarded??0),0);
     const max=graded.reduce((n,l)=>n+l.maximum,0);
     return <div key={section} className={styles.section}><span>{section}</span>
      <strong>{max?marks(earned)+' / '+marks(max):'Awaiting independent marks'}</strong>
      {max>0&&<progress aria-label={section} value={Math.max(0,earned)} max={max}/>}</div>;
    })}
   </section>
   <section className={styles.panel}><h2>Question-wise marks</h2>
    <Table label="Question-wise marks" layout="scroll" scrollClassName={styles.scroll} scrollLabel="Question-wise marks table"><TableHeader><TableRow><TableHead>Question</TableHead><TableHead>Topic</TableHead><TableHead>Evaluation</TableHead><TableHead>Marks</TableHead></TableRow></TableHeader><TableBody>
    {lines.map(line=><TableRow key={line.key}><TableHead scope="row"><a href={'#question-'+line.questionId}>{line.label}</a></TableHead><TableCell>{line.title}</TableCell>
     <TableCell>{labels[line.method]}</TableCell><TableCell>{marks(line.awarded)} / {marks(line.maximum)}</TableCell></TableRow>)}
    </TableBody></Table>
   </section>
  </>}
  <section className={styles.panel}><h2>Review submitted answers</h2>
   {!result.mayReview&&<p>Verified solutions are currently restricted.</p>}
   {result.unassignedPages.map((page,index)=><p key={page.id}><a href={'/api/tests/centre?preview=1&file='+page.id}>Open answer-book page {index+1}</a></p>)}
   {lines.map(line=><details className={styles.answer} id={'question-'+line.questionId} key={line.key}>
    <summary><strong>Question {line.label}</strong><span>{gates.results?labels[line.method]:'Submitted'}{gates.results&&line.awarded!==null?` · ${marks(line.awarded)} / ${marks(line.maximum)}`:''}</span></summary>
    <div className={styles.comparison}>
     <div><h3>Your submitted answer</h3>
      {line.selected&&<StructuredBlocks blocks={line.selected.blocks}/>}
      {line.typed.map(part=>{
       let doc=null;
       try{doc=examDocument(part.value);}catch{/* Older responses remain readable as literal text. */}
       return <div key={part.key}><h4>{part.label}</h4>{doc?<RenderNode node={doc}/>:<p className={styles.literal}>{part.value}</p>}</div>;
      })}
      {line.pages.map((page,index)=><p key={page.id}><a href={'/api/tests/centre?preview=1&file='+page.id}>Open handwritten page {index+1}</a></p>)}
      {!line.selected&&!line.typed.length&&!line.pages.length&&<p>No answer attached to this question.</p>}
     </div>
     {line.solution&&<div><h3>Verified solution</h3>
      <StructuredBlocks blocks={line.solution.blocks}/>
      {!line.solution.blocks.length&&<p>Solution available as an official reference.</p>}
      {line.correct&&<p>Correct option {line.correct}</p>}
      {line.reference&&<p><a href={line.reference}>Open verified answer document</a></p>}
      {line.solution.rubric.length>0&&<><h4>Marking breakdown</h4>
       {line.canSelf&&line.solution.rubric.reduce((n,c)=>n+c.marksHalf,0)===line.maximum ?
        <ResultAction id={result.id} questionId={line.questionId} criteria={line.solution.rubric} awards={line.rubricAwards?.criteria}/>:
        <ul>{line.solution.rubric.map(c=><li key={c.partKey+':'+c.ordinal}>{c.criterion} · {marks(c.marksHalf)} marks</li>)}</ul>}
      </>}
     </div>}
    </div>
    {gates.results&&line.method!=='excluded'&&<ResultAction id={result.id} questionId={line.questionId}/>}
   </details>)}
  </section>
  {result.mayReview&&hasScripts&&(hasCredits||result.facultyState)&&<ExpertReviewSummary userId={user} attemptId={result.id} hasScripts
   questions={lines.filter(line=>!line.objective).map(line=>({id:line.questionId,title:'Question '+line.label,marks:line.maximum/2}))}/>}
  <section className={styles.panel}><h2>Evaluation methods</h2>
   <dl><dt>Objective evaluation</dt><dd>Uses the verified key and the frozen paper’s marking rules.</dd>
    <dt>Self-assessment</dt><dd>Marks recorded by you against the verified rubric.</dd>
    <dt>Faculty evaluation</dt><dd>Marks recorded by an authorised reviewer, where available.</dd>
    <dt>Awaiting evaluation</dt><dd>Marks remain pending until sufficient evaluation evidence is available.</dd></dl>
  </section>
 </article>;
}

