import {examHistory} from '@/lib/tests/exam-history';
import {ExamHistory} from '@/components/tests/exam-history';
import {examinationResult} from '@/lib/tests/exam-results';
import {ExamResult} from '@/components/tests/exam-result';
import 'katex/dist/katex.min.css';
import Link from 'next/link';
import {notFound} from 'next/navigation';
import {optionalUser} from '@/lib/auth/server';
import {getStudentContext} from '@/lib/academic/student-context';
import {resourceLevels} from '@/lib/resources/curated-types';
import {attemptView,centreDashboard,centreMistakes,centreReviewAccess} from '@/lib/tests/centre-service';
import {LoginRequired} from '@/components/auth/login-required';
import {StartTest} from '@/components/tests/centre-start';
import {TestAttempt} from '@/components/tests/centre-attempt';
import {ExpertReviewSummary} from '@/components/tests/expert-review-summary';
import {RevisionIntelligence} from '@/components/tests/revision-intelligence';
import {LiveMocks} from '@/components/tests/live-mocks';
import styles from '@/components/questions/question-bank.module.css';

export const dynamic='force-dynamic';
export default async function TestCentrePage({searchParams}:{searchParams:Promise<{attempt?:string;level?:string;mode?:string;event?:string;status?:string;q?:string;cohort?:string;ref?:string;page?:string;format?:string;attemptType?:string}>}){
 const user=await optionalUser();
 if(!user)return <main className={styles.bank}><h1 className="sr-only">Test Centre</h1><LoginRequired next="/tests/centre" title="Sign in to take tests and resume attempts"/></main>;
 const params=await searchParams;
 if(params.attempt){
  if(typeof params.attempt!=='string'||!/^[a-f0-9-]{36}$/i.test(params.attempt))notFound();
  const result=await examinationResult(user.id,params.attempt);
  if(result)return <main className={styles.bank}><Link href="/tests/centre?mode=attempts">My Attempts</Link><ExamResult result={result} user={user.id}/></main>;
  const attempt=await attemptView(user.id,params.attempt);
  if(!attempt)notFound();
  if(attempt.submitted&&attempt.answeringMode){
   const closedResult=await examinationResult(user.id,attempt.id);
   if(closedResult)return <main className={styles.bank}><Link href="/tests/centre?mode=attempts">My Attempts</Link><ExamResult result={closedResult} user={user.id}/></main>;
  }
  return <main className={styles.bank}><Link href="/tests/centre?mode=attempts">My Attempts</Link>
   <TestAttempt key={attempt.id+':'+attempt.submitted+':'+attempt.questions.filter(q=>q.locked).length} attempt={attempt}/>
   {attempt.submitted&&!attempt.answeringMode&&<ExpertReviewSummary userId={user.id} attemptId={attempt.id} hasScripts={attempt.scripts.length>0} questions={attempt.questions}/>}
  </main>;
 }
 if(params.mode==='attempts'||params.mode==='performance')return <main className={styles.bank}><ExamHistory data={await examHistory(user.id)} mode={params.mode} params={params}/></main>;
 const [data,context]=await Promise.all([centreDashboard(user.id),getStudentContext()]);
 const level=resourceLevels.find(item=>item===(params.level??context.selection?.level))??'intermediate';
 const mistakes=params.mode==='mistakes'?await centreMistakes(user.id):undefined;
 const practice=params.mode!=='attempts'&&params.mode!=='mistakes'&&params.mode!=='revision'&&await centreReviewAccess(user.id);
 const modes=[['chapter','Chapter tests'],['subject','Subject tests'],['mock','Full mocks'],['attempts','My Attempts'],['mistakes','Mistake Notebook'],['revision','Revision insights'],['live','Live mocks']] as const;
 const mode=modes.find(([id])=>id===params.mode)?.[0]??'chapter';
 const tests=data.tests.filter(test=>test.level===level&&test.kind===mode);
 const complete=data.attempts.filter(a=>a.submitted_at!==null).length;
 return <main className={styles.bank}>
  <h1>Test Centre</h1>
  <div className={styles.row}><span className={styles.sticker}>{complete} submitted</span><span className={styles.sticker}>{data.attempts.length-complete} in history awaiting submission</span><Link href="/tests">Private test archive</Link></div>
  <nav aria-label="Test type" className={styles.row}>{modes.map(([id,label])=><Link key={id} className={styles.sticker} aria-current={mode===id?'page':undefined} href={`/tests/centre?level=${level}&mode=${id}`}>{label}</Link>)}</nav>
  {mode==='live'?<>
   <nav aria-label="CA level" className={styles.row}>{resourceLevels.map(item=><Link key={item} className={styles.sticker} href={`?mode=live&level=${item}`} aria-current={item===level?'page':undefined}>{item[0].toUpperCase()+item.slice(1)}</Link>)}</nav>
   <LiveMocks userId={user.id} level={level} selected={params.event} now={data.now}/>
  </>:mode==='revision'?(context.selection?.level?<RevisionIntelligence userId={user.id} level={context.selection.level}/>:
   <section className={styles.card}><h2>Revision insights</h2><p>Choose a personal study context to see your revision evidence.</p></section>):mode==='mistakes'?<section className={styles.card}><h2>Mistake Notebook</h2>
   {mistakes===null?<p>Upgrade to use the Mistake Notebook.</p>:!mistakes?.length?<p>Questions where you awarded fewer than full marks will appear here.</p>:
    mistakes.map(item=><p key={item.attempt_id+':'+item.question_id}><Link href={'/tests/centre?attempt='+item.attempt_id+'#question-'+item.question_id}>{item.title}</Link> � {item.earned_half/2} / {item.max_half/2}</p>)}
  </section>:mode==='attempts'?<section className={styles.card}><h2>My Attempts</h2>
   {!data.attempts.length&&<p>Your started and submitted tests will appear here.</p>}
   {data.attempts.map(a=><p key={a.id}><Link href={'/tests/centre?attempt='+a.id}>{a.title}</Link> / {a.submitted_at!==null?'Submitted':a.deadline>data.now?'Resume':'Time expired'}</p>)}
  </section>:<>
   <nav aria-label="CA level" className={styles.row}>{resourceLevels.map(item=><Link key={item} aria-current={level===item?'page':undefined} className={styles.sticker} href={`/tests/centre?level=${item}&mode=${mode}`}>{item[0].toUpperCase()+item.slice(1)}</Link>)}</nav>
   <section className={styles.card}><h2>{modes.find(([id])=>id===mode)?.[1]}</h2>
    {!tests.length&&<p>No tests have been published for this selection.</p>}
    {tests.map(test=><article key={test.id} className={styles.card}><h3>{test.title}</h3><p>{test.duration} minutes</p><StartTest id={test.id} practice={practice}/></article>)}
   </section>
  </>}
 </main>;
}
