import {expertCreditBalance,ownedExpertReview} from '@/lib/tests/centre-expert-review';
import {ExpertReviewForm} from './expert-review-form';
import styles from '@/components/questions/question-bank.module.css';

export async function ExpertReviewSummary({userId,attemptId,hasScripts,questions}:{userId:string;attemptId:string;hasScripts:boolean;questions:{id:string;title:string;marks:number}[]}){
 const [balance,review]=await Promise.all([expertCreditBalance(userId),ownedExpertReview(userId,attemptId)]);
 const scores=review?.marks?JSON.parse(review.marks) as Record<string,number>:null;
 return <section className={styles.card}>
  <h2>Expert paper checking</h2>
  <p>{balance} evaluation {balance===1?'credit':'credits'} available</p>
  {!review&&(!hasScripts?<p>Attach your answer sheet before submitting a test to request checking.</p>:
   balance<1?<p>One evaluation credit is required.</p>:
   <ExpertReviewForm action="request" id={attemptId} label="Use 1 credit to request checking"/>)}
  {review&&<>
   <p role="status">{({queued:'Waiting for a reviewer',checking:'Checking in progress',delivered:'Checked paper ready',followup:'Follow-up pending'})[review.state]}</p>
   {scores&&<ul>{questions.map(q=><li key={q.id}>{q.title} · {scores[q.id]===undefined?'Pending':scores[q.id]/2} / {q.marks}</li>)}</ul>}
   {review.feedback&&<p style={{whiteSpace:'pre-wrap'}}>{review.feedback}</p>}
   {review.checked_file&&<a href={`/api/tests/expert-review?attempt=${attemptId}`}>Download checked PDF</a>}
   {review.followup&&<p>Your follow-up · {review.followup}</p>}
   {review.reply&&<p>Reviewer response · {review.reply}</p>}
   {review.state==='delivered'&&!review.followup&&<ExpertReviewForm action="followup" id={attemptId} label="Send clarification or recheck request">
    <label>What should the reviewer look at?<textarea name="message" maxLength={4000} required/></label>
   </ExpertReviewForm>}
  </>}
 </section>;
}
