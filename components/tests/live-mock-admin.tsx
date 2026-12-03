import {liveMockAdmin} from '@/lib/tests/centre-live-mocks';
import {LiveMockForm} from './live-mock-form';
import {mockTime} from './live-mocks';
import styles from '@/components/questions/question-bank.module.css';

export async function LiveMockAdmin({now}:{now:number}){
 const rows=await liveMockAdmin();
 return <section className={styles.card}>
  <h2>Schedule live mocks</h2>
  <p>Schedule an unused published MCQ mock. Papers with the same series name appear together. All times are IST.</p>
  {rows.map(row=><article className={styles.card} key={row.id}>
   <h3>{row.title}</h3><p>{row.level} � {row.duration} minutes</p>
   {row.starts_at===null?<LiveMockForm action="schedule" id={row.id} label="Schedule mock">
    <label>Starts in IST <input name="startsAt" type="datetime-local" required/></label>
    <label>Shared window ends <input name="endsAt" type="datetime-local"/></label>
    <label>Release permitted from <input name="releaseAt" type="datetime-local"/></label>
    <label>Late entry minutes <input name="late" type="number" min="0" max="300" defaultValue="0"/></label>
    <label>Series name <input name="series" maxLength={80}/></label>
   </LiveMockForm>:<p>{mockTime.format(row.starts_at)} - {mockTime.format(row.ends_at??row.starts_at)} IST</p>}
   {row.starts_at!==null&&row.starts_at>now&&row.cancelled_at===null&&<LiveMockForm action="cancel" id={row.id} label="Cancel examination"/>}
   {row.cancelled_at!==null?<p>Cancelled.</p>:row.published_at!==null?<p>Results published.</p>:
    row.ends_at!==null&&row.ends_at<=now&&<LiveMockForm action="publish" id={row.id} label="Publish results"/>}
   {row.cancelled_at===null&&row.ends_at!==null&&row.ends_at<=now&&<LiveMockForm action="review" id={row.id} label="Record standings decision">
    <label>Entry code <input name="alias" required maxLength={30}/></label>
    <label>Decision <select name="decision"><option value="eligible">Eligible</option><option value="excluded">Disqualified</option></select></label>
    <label>Corrected score, if applicable <input name="score" type="number" min="0" step=".5"/></label>
    <label>Review reason <input name="reason" required maxLength={300}/></label>
   </LiveMockForm>}
  </article>)}
 </section>;
}
