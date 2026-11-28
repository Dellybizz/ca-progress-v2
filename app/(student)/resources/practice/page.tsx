import 'katex/dist/katex.min.css';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getStudentContext} from '@/lib/academic/student-context';
import {resourceLevels} from '@/lib/resources/curated-types';
import {getCuratedResource} from '@/lib/resources/curated-service';
import {practiceQuestions,publishedQuestion,questionFacets} from '@/lib/questions/service';
import {QuestionBlocks} from '@/components/questions/blocks';
import {PyqIntelligence} from '@/components/tests/pyq-intelligence';
import styles from '@/components/questions/question-bank.module.css';

export const dynamic='force-dynamic';
type Params=Record<string,string|string[]|undefined>;

export default async function ChapterPractice({searchParams}:{searchParams:Promise<Params>}){
 const params=await searchParams;
 const value=(key:string)=>{const param=params[key];return typeof param==='string'?param.slice(0,240):'';};
 const id=value('question'),revision=Number(value('revision'));
 if(id){
  if(!/^[a-f0-9-]{36}$/i.test(id)||!Number.isSafeInteger(revision)||revision<1) notFound();
  const question=await publishedQuestion(id,revision);
  if(!question) notFound();
  const resource=question.resource_id?await getCuratedResource(question.resource_id):null;
  const reveal=value('solution')==='1';
  const href=`/resources/practice?question=${id}&revision=${revision}`;
  return <main className={styles.bank}>
   <Link href={`/resources/practice?${new URLSearchParams({level:question.level,subject:question.subject,chapter:question.chapter})}`}>Back to chapter practice</Link>
   <h1>{question.title}</h1>
   <p>{[question.subject,question.chapter,question.scheme,question.applicability,question.difficulty,question.marks_half/2+' marks'].filter(Boolean).join(' / ')}</p>
   {question.resource_id&&<p>{resource&&resource.paper_key===question.source_paper_key&&
    <Link href={`/resources/library/${resource.id}?page=${question.source_page}`}>{resource.title}</Link>}{' / '}Source page {question.source_page}, question {question.source_number}</p>}
   <QuestionBlocks blocks={question.body.caseStudy}/>
   {question.body.parts.map(part=><section key={part.label} className={styles.card}>
    <h2>{part.label} / {part.rubric.reduce((sum,step)=>sum+step.marks,0)} marks</h2>
    {part.choice&&<p>Choose one from {part.choice}</p>}
    <QuestionBlocks blocks={part.prompt}/>
    {reveal&&<><h3>Worked solution</h3><QuestionBlocks blocks={part.solution}/><h3>Marking scheme</h3>
     <ul>{part.rubric.map((step,index)=><li key={index}>{step.criterion} / {step.marks}</li>)}</ul></>}
   </section>)}
   <Link href={reveal?href:href+'&solution=1'} prefetch={false}>{reveal?'Hide worked solution':'Show worked solution'}</Link>
  </main>;
 }
 const context=await getStudentContext();
 const selected=context.selection?.level??'intermediate';
 const level=resourceLevels.find(item=>item===(value('level')||selected))??'intermediate';
 if(value('view')==='pyq')return <PyqIntelligence level={level}/>;
 const subject=value('subject'),chapter=value('chapter');
 const [questions,facets]=await Promise.all([practiceQuestions(level,subject,chapter),questionFacets(level)]);
 return <main className={styles.bank}>
  <Link href="/resources">Resource Library</Link><h1>Chapter practice</h1>
  <Link href={`/resources/practice?view=pyq&level=${level}`}>Previous-year paper trends</Link>
  <nav className={styles.row} aria-label="CA level">
   {resourceLevels.map(item=><Link key={item} className={styles.sticker} href={`/resources/practice?level=${item}`} aria-current={item===level?'page':undefined}>{item[0].toUpperCase()+item.slice(1)}</Link>)}
  </nav>
  <form className={styles.form}>
   <input type="hidden" name="level" value={level}/>
   <label>Subject<select name="subject" defaultValue={subject}><option value="">All subjects</option>{[...new Set(facets.map(item=>item.subject))].map(item=><option key={item}>{item}</option>)}</select></label>
   <label>Chapter<select name="chapter" defaultValue={chapter}><option value="">All chapters</option>{[...new Set(facets.map(item=>item.chapter))].sort().map(item=><option key={item}>{item}</option>)}</select></label>
   <button>Apply filters</button>
  </form>
  {questions.length===0&&<p>No published questions match these filters.</p>}
  {questions.map(question=><article key={question.question_id} className={styles.card}>
   <h2><Link href={`/resources/practice?question=${question.question_id}&revision=${question.revision}`}>{question.title}</Link></h2>
   <p>{[question.subject,question.chapter,question.scheme,question.applicability,question.difficulty,question.marks_half/2+' marks'].filter(Boolean).join(' / ')}</p>
  </article>)}
  {questions.length===100&&<p>Showing the first 100 questions. Filter by subject or chapter to narrow the list.</p>}
 </main>;
}
