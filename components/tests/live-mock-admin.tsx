import {liveMockAdmin} from '@/lib/tests/centre-live-mocks';
import {LiveMockForm} from './live-mock-form';
import {mockTime} from './live-mocks';
import styles from '@/components/questions/question-bank.module.css';

export async function LiveMockAdmin({now}:{now:number}){
 const rows=await liveMockAdmin();
 return <section className={styles.card}>
  <h2>Schedule live mocks</h2>
  <p>Use a published full mock made entirely of MCQs, before any student starts it. The end is calculated from the test duration.</p>
  {rows.map(row=><article className={styles.card} key={row.id}>
   <h3>{row.title}</h3><p>{row.level} � {row.duration} minutes</p>
   {row.starts_at===null?<LiveMockForm action="schedule" id={row.id} label="Schedule mock">
    <label>Starts in IST <input name="startsAt" type="datetime-local" required/></label>
   </LiveMockForm>:<p>{mockTime.format(row.starts_at)} - {mockTime.format(row.ends_at??row.starts_at)} IST</p>}
   {row.published_at!==null?<p>Results published.</p>:
    row.ends_at!==null&&row.ends_at<=now&&<LiveMockForm action="publish" id={row.id} label="Publish results"/>}
  </article>)}
 </section>;
}
