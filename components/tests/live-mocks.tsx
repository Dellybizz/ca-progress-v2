import Link from 'next/link';
import {liveMocks,liveMockResults} from '@/lib/tests/centre-live-mocks';
import {LiveMockForm} from './live-mock-form';
import {StartTest} from './centre-start';
import styles from '@/components/questions/question-bank.module.css';

export const mockTime=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});

export async function LiveMocks({userId,level,selected,now}:{userId:string;level:string;selected?:string;now:number}){
 const events=await liveMocks(userId,level);
 const event=events.find(item=>item.test_id===selected&&item.published_at!==null);
 const results=event?await liveMockResults(event.test_id,userId):null;
 const own=results?.scores.find(row=>row.own);
 return <section className={styles.card}>
  <h2>All India live mocks</h2>
  <p>Times are in IST. Register before the start. Late starts share the same finish time. Published standings show your entry code and score.</p>
  {!events.length&&<p>No scheduled live mocks for this level.</p>}
  {events.map(item=><article key={item.test_id} className={styles.card}>
   <h3>{item.title}</h3>
   <p>{mockTime.format(item.starts_at)} - {mockTime.format(item.ends_at)} IST</p>
   {item.registered&&<p>Your entry code is {item.registered}</p>}
   {!item.registered&&now<item.starts_at&&<LiveMockForm id={item.test_id} action="register" label="Register"/>}
   {item.registered&&now<item.starts_at&&<p>Registration confirmed. Return at the start time.</p>}
   {item.attempt_id&&<Link href={`/tests/centre?attempt=${item.attempt_id}`}>{now<item.ends_at?'Open attempt':'View attempt'}</Link>}
   {item.registered&&!item.attempt_id&&now>=item.starts_at&&now<item.ends_at&&<StartTest id={item.test_id}/>}
   {item.published_at!==null?<p><Link href={`?mode=live&level=${level}&event=${item.test_id}#mock-results`}>Open results and leaderboard</Link></p>:
    now>=item.ends_at&&<p>Results awaiting publication.</p>}
  </article>)}
  {event&&results&&<section id="mock-results" className={styles.card}>
   <h3>{event.title} leaderboard</h3>
   <p>Only nonblank attempts submitted before the deadline are ranked. Equal scores share a rank. Percentile is the share of eligible attempts scoring strictly lower. Rankings reflect submitted MCQ scores in an unproctored mock.</p>
   {own&&<p><strong>Your rank {own.rank} of {own.cohort}</strong> � {own.score_half/2} marks � {(100*own.lower/own.cohort).toFixed(1)} percentile</p>}
   {!results.scores.length&&<p>No eligible submissions.</p>}
   {!!results.scores.length&&<ol>{results.scores.filter(row=>row.rank<=20).sort((a,b)=>a.rank-b.rank||a.alias.localeCompare(b.alias)).map(row=><li key={row.alias} value={row.rank}>
    Entry {row.alias}{row.own?' (you)':''} � {row.score_half/2} marks
   </li>)}</ol>}
   {!!results.leaders.length&&<><h4>Subject toppers</h4><ul>{results.leaders.map(row=><li key={JSON.stringify([row.subject,row.alias])}>{row.subject} � Entry {row.alias} � {row.score_half/2} marks</li>)}</ul></>}
  </section>}
 </section>;
}
