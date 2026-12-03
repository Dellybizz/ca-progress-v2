import Link from 'next/link';
import {liveMocks,liveMockResults} from '@/lib/tests/centre-live-mocks';
import {Icon} from '@/components/ui/icon';
import {LiveMockForm} from './live-mock-form';
import {MockCountdown} from './mock-countdown';
import {StartTest} from './centre-start';
import styles from './live-mocks.module.css';

export const mockTime=new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
const day=new Intl.DateTimeFormat('en-IN',{day:'2-digit',timeZone:'Asia/Kolkata'});
const month=new Intl.DateTimeFormat('en-IN',{month:'short',timeZone:'Asia/Kolkata'});

export async function LiveMocks({userId,level,selected,now}:{userId:string;level:string;selected?:string;now:number}){
 const events=await liveMocks(userId,level);
 const event=events.find(item=>item.test_id===selected);
 const results=event&&event.published_at!==null?await liveMockResults(event.test_id,userId):null;
 const own=results?.scores.find(row=>row.own);
 const eventLink=(id:string)=>'/tests/centre?'+new URLSearchParams({mode:'live',level,event:id})+'#mock-event';
 const series=[...new Set(events.flatMap(item=>item.series_title?[item.series_title]:[]))];
 const cutoff=event&&event.late_minutes!==null?Math.min(event.ends_at,event.starts_at+Math.max(1,event.late_minutes)*60000):event?.ends_at;
 return <section className={styles.hub}>
  <h2>Mock Test Series</h2>
  {!events.length&&<p className={styles.card}>No scheduled examinations for this level.</p>}
  {series.map(title=><div key={title} className={styles.series}><small>MOCK SERIES</small><h3>{title}</h3>
   <div>{events.filter(item=>item.series_title===title).length} scheduled papers</div></div>)}
  {events.map(item=><article key={item.test_id} className={styles.card}>
   <div className={styles.event}><time className={styles.date} dateTime={new Date(item.starts_at).toISOString()}><strong>{day.format(item.starts_at)}</strong><small>{month.format(item.starts_at)}</small></time>
    <div><h3>{item.title}</h3><p>{mockTime.format(item.starts_at)} IST · {item.duration} min</p></div></div>
   <footer className={styles.action}><small>{item.cancelled_at!==null?'Cancelled':item.published_at!==null?'Results released':now>=item.ends_at?'Ended':now>=item.starts_at?'In progress':item.registered?'Registered':'Registration open'}</small>
    <Link href={eventLink(item.test_id)}>View examination</Link></footer>
  </article>)}
  {event&&<article id="mock-event" className={styles.waiting}>
   <Icon name="calendar" size={23}/><h3>{event.title}</h3>{event.series_title&&<p>{event.series_title}</p>}
   <p>{mockTime.format(event.starts_at)} to {mockTime.format(event.ends_at)} IST</p>
   {event.cancelled_at!==null?<strong>This examination was cancelled.</strong>:<>
    {now<event.starts_at&&<MockCountdown key={event.test_id+':'+now} startsAt={event.starts_at} serverNow={now}/>}
    <div className={styles.metrics}><span><small>Individual duration</small><strong>{event.duration} min</strong></span><span><small>Entry</small><strong>{event.late_minutes===null?'Shared window':event.late_minutes===0?'Start minute':event.late_minutes+' min grace'}</strong></span></div>
    <p>One attempt. The shared window can shorten a late attempt. The paper opens at the scheduled start. Objective results are released after the event.</p>
    {event.registered?<><strong>Registration confirmed</strong><p>Entry code {event.registered}</p>
     <LiveMockForm action="privacy" id={event.test_id} visible={!event.show_alias} label={event.show_alias?'Hide entry code on leaderboard':'Show entry code on leaderboard'}/></>:
     now<event.starts_at?<LiveMockForm id={event.test_id} action="register" label="Register"/>:<p>Registration is closed.</p>}
    {event.attempt_id?<Link href={'/tests/centre?attempt='+encodeURIComponent(event.attempt_id)}>{now<event.ends_at?'Open attempt':'View attempt'}</Link>:
     event.registered&&now>=event.starts_at&&cutoff!==undefined&&now<cutoff?<StartTest id={event.test_id}/>:
     now<event.starts_at?<p>Examination not yet open</p>:<p>The entry window has closed.</p>}
    {now>=event.ends_at&&event.published_at===null&&<p>Results awaiting publication.</p>}
   </>}
  </article>}
  {event&&results&&<section className={styles.result}>
   <h3>Mock Leaderboard</h3><p>{event.title} · Released objective results</p>
   <div className={styles.metrics}><span><small>Your rank</small><strong>{own?.rank??'—'}</strong></span><span><small>Eligible participants</small><strong>{results.scores[0]?.cohort??0}</strong></span></div>
   {!results.scores.length?<p>No eligible submissions.</p>:<ol>{results.scores.map((row,index)=>
    <li key={index} data-own={Boolean(row.own)}><strong>{row.rank}</strong><span>{row.own?'You':row.alias?'Entry '+row.alias:'Private entry'}</span><strong>{row.score_half/2} marks</strong></li>)}</ol>}
   <p>Equal scores share a rank. Only nonblank objective attempts submitted before the deadline qualify.</p>
  </section>}
 </section>;
}
