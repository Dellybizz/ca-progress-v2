import 'katex/dist/katex.min.css';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {getStudentContext} from '@/lib/academic/student-context';
import {resourceCategories,resourceLevels} from '@/lib/resources/curated-types';
import {getCuratedResource,listCuratedResources} from '@/lib/resources/curated-service';
import {practiceQuestions,publishedQuestion,questionFacets,structuredPracticeQuestions,legacyPracticeSolution} from '@/lib/questions/service';
import {questionTypes} from '@/lib/questions/content';
import {QuestionBlocks} from '@/components/questions/blocks';
import {PyqIntelligence} from '@/components/tests/pyq-intelligence';
import {getQuestionBankContext} from '@/lib/academic/question-bank/server.mjs';
import {StructuredParts} from '@/components/questions/structured-question';
import {PracticeReveal} from '@/components/questions/practice-reveal';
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
  if(!question) {
   const {bank}=await getQuestionBankContext();
   const structured=await bank.getQuestion(id,revision);
   if(!structured) notFound();
   return <main className={styles.bank}>
    <Link href={`/resources/practice?${new URLSearchParams({level:structured.level,subject:structured.subject,chapter:structured.chapter})}`}>Back to chapter practice</Link>
    <h1>{structured.title}</h1>
    <p>{structured.subject} / {structured.chapter}</p>
    <StructuredParts parts={structured.parts}/>
    <PracticeReveal id={structured.id} revision={structured.revision}/>
    <Link href={`/practice/notes?question=${encodeURIComponent(structured.id)}`}>Notes for this question</Link>
    {structured.occurrences.length>0&&<h2>Original occurrences</h2>}
    {structured.occurrences.map(item=><p key={item.id}>{[item.sourceType,item.attemptId?.split(':').at(-1),`Question ${item.originalNumber}`,`PDF page ${item.page}`].filter(Boolean).join(' · ')}</p>)}
   </main>;
  }
  const resource=question.resource_id?await getCuratedResource(question.resource_id):null;
  const requested=value('solution')==='1';
  const viewer=requested?await getStudentContext():null;
  const solution=viewer?.userId?await legacyPracticeSolution(id,revision,viewer.userId):null;
  const reveal=Boolean(solution);
  const href=`/resources/practice?question=${id}&revision=${revision}`;
  return <main className={styles.bank}>
   <Link href={`/resources/practice?${new URLSearchParams({level:question.level,subject:question.subject,chapter:question.chapter})}`}>Back to chapter practice</Link>
   <h1>{question.title}</h1>
   <p>{[question.subject,question.chapter,question.scheme,question.applicability,question.difficulty,question.marks_half/2+' marks'].filter(Boolean).join(' / ')}</p>
   {question.resource_id&&<p>{resource&&resource.paper_key===question.source_paper_key&&
    <Link href={`/resources/library/${resource.id}?page=${question.source_page}`}>{resource.title}</Link>}{' / '}Source page {question.source_page}, question {question.source_number}</p>}
   <QuestionBlocks blocks={question.body.caseStudy}/>
   {question.body.parts.map((part,index)=><section key={part.label} className={styles.card}>
    <h2>{part.label}</h2>
    {part.choice&&<p>Choose one from {part.choice}</p>}
    <QuestionBlocks blocks={part.prompt}/>
    {solution&&<><h3>Worked solution</h3><QuestionBlocks blocks={solution.parts[index].solution}/><h3>Marking scheme</h3>
     <ul>{solution.parts[index].rubric.map((step,index)=><li key={index}>{step.criterion} / {step.marks}</li>)}</ul></>}
   </section>)}
   {requested&&!reveal&&<p>Solution unavailable. Sign in and finish any open strict test before revealing it.</p>}
   <Link href={reveal?href:href+'&solution=1'} prefetch={false}>{reveal?'Hide worked solution':'Show worked solution'}</Link>
  </main>;
 }
 const context=await getStudentContext();
 const selected=context.selection?.level??'intermediate';
 const level=resourceLevels.find(item=>item===(value('level')||selected))??'intermediate';
 if(value('view')==='pyq')return <PyqIntelligence level={level} subject={value('subject')} scheme={value('scheme')} source={value('source')}/>;
 const subject=value('subject'),chapter=value('chapter'),topic=value('topic');
 const source=value('source'),kind=value('type'),search=value('q');
 const revisionHub=value('view')==='revision';
 if(revisionHub){
  const assets=(await listCuratedResources()).filter(item=>item.level===level&&(item.category==='notes'||item.category==='reference'));
  const results=assets.filter(item=>(!subject||item.subject===subject)&&(!chapter||item.chapter===chapter));
  return <main className={styles.bank}>
   <nav className={styles.row} aria-label="Resource tools"><Link href="/resources?tab=icai">Official Library</Link><Link href={`/resources/practice?level=${level}`}>Question Bank</Link></nav>
   <h1>Revision Hub</h1>
   <form className={styles.form}>
    <input type="hidden" name="view" value="revision"/>
    <label>Level<select name="level" defaultValue={level}>{resourceLevels.map(item=><option key={item}>{item}</option>)}</select></label>
    <label>Subject<select name="subject" defaultValue={subject}><option value="">All subjects</option>{[...new Set(assets.map(item=>item.subject))].sort().map(item=><option key={item}>{item}</option>)}</select></label>
    <label>Chapter<select name="chapter" defaultValue={chapter}><option value="">All chapters</option>{[...new Set(assets.map(item=>item.chapter).filter(Boolean))].sort().map(item=><option key={item}>{item}</option>)}</select></label>
    <button>Apply filters</button>
   </form>
   {results.length===0&&<p>No published revision materials match these filters.</p>}
   {results.map(item=><article className={styles.card} key={item.id}>
    <h2><Link href={`/resources/library/${item.id}`}>{item.title}</Link></h2>
    <p>{[resourceCategories[item.category],item.subject,item.chapter,item.scheme,item.applicability].filter(Boolean).join(' · ')}</p>
   </article>)}
  </main>;
 }
 const [questions,facets,structured]=await Promise.all([
  practiceQuestions(level,subject,chapter,source,kind,topic,search),questionFacets(level),
  structuredPracticeQuestions(level,subject,chapter,source,kind,topic,search),
 ]);
 return <main className={styles.bank}>
  <nav className={styles.row} aria-label="Resource tools"><Link href="/resources?tab=icai">Official Library</Link><Link href={`/resources/practice?view=revision&level=${level}`}>Revision Hub</Link></nav><h1>Question Bank</h1>
  <Link href={`/resources/practice?view=pyq&level=${level}`}>Exam Intelligence</Link>
  <nav className={styles.row} aria-label="CA level">
   {resourceLevels.map(item=><Link key={item} className={styles.sticker} href={`/resources/practice?level=${item}`} aria-current={item===level?'page':undefined}>{item[0].toUpperCase()+item.slice(1)}</Link>)}
  </nav>
  <form className={styles.form}>
   <input type="hidden" name="level" value={level}/>
   <label className={styles.full}>Find questions<input type="search" name="q" maxLength={240} defaultValue={search} placeholder="For example, questions about borrowing costs"/></label>
   <label>Subject<select name="subject" defaultValue={subject}><option value="">All subjects</option>{[...new Set([...facets,...structured].map(item=>item.subject))].map(item=><option key={item}>{item}</option>)}</select></label>
   <label>Chapter<select name="chapter" defaultValue={chapter}><option value="">All chapters</option>{[...new Set([...facets,...structured].map(item=>item.chapter))].sort().map(item=><option key={item}>{item}</option>)}</select></label>
   <label>Topic<select name="topic" defaultValue={topic}><option value="">All topics</option>{[...new Set(facets.flatMap(item=>item.topic?[item.topic]:[]))].sort().map(item=><option key={item}>{item}</option>)}</select></label>
   <label>Source<select name="source" defaultValue={source}><option value="">All sources</option>{Object.entries(resourceCategories).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
   <label>Question type<select name="type" defaultValue={kind}><option value="">All types</option>{questionTypes.map(type=><option key={type}>{type}</option>)}</select></label>
   <button>Apply filters</button>
  </form>
  {questions.length===0&&structured.length===0&&<p>No published questions match these filters.</p>}
  {structured.map(question=><article key={question.question_id} className={styles.card}>
   <h2><Link href={`/resources/practice?question=${question.question_id}&revision=${question.revision}`}>{question.title}</Link></h2>
   <p>{[question.subject,question.chapter,question.format].join(' · ')}</p>
  </article>)}
  {questions.map(question=><article key={question.question_id} className={styles.card}>
   <h2><Link href={`/resources/practice?question=${question.question_id}&revision=${question.revision}`}>{question.title}</Link></h2>
   <p>{[question.source_category && resourceCategories[question.source_category as keyof typeof resourceCategories],question.question_type,question.subject,question.chapter,question.topic,question.scheme,question.applicability,question.marks_half/2+' marks'].filter(Boolean).join(' · ')}</p>
   <div className={styles.row}>
    {question.resource_id && question.source_page && <Link href={`/resources/library/${question.resource_id}?page=${question.source_page}`}>Source page {question.source_page}{question.source_number ? ` · Q${question.source_number}` : ''}</Link>}
    <Link href={`/resources/practice?question=${question.question_id}&revision=${question.revision}&solution=1`} prefetch={false}>View solution</Link>
   </div>
  </article>)}
  {questions.length===100&&<p>Showing the first 100 questions. Filter by subject or chapter to narrow the list.</p>}
 </main>;
}
