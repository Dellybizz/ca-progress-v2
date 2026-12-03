import Link from 'next/link';
import {hasAdminCapability} from '@/lib/authorization/capabilities.mjs';
import {requireAdminPageCapability} from '@/lib/authorization/server';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {assignedExpertReview,expertQueue} from '@/lib/tests/centre-expert-review';
import {expertReviewQuestions} from '@/lib/tests/centre-service';
import {ExpertReviewForm} from '@/components/tests/expert-review-form';
import {StructuredBlocks} from '@/components/questions/structured-question';
import {QuestionBlocks} from '@/components/questions/blocks';
import styles from '@/components/questions/question-bank.module.css';

export const dynamic='force-dynamic';
export default async function ExpertReviewQueue({searchParams}:{searchParams:Promise<{review?:string}>}){
 const actor=await requireAdminPageCapability('tests.expert_review');
 const selected=(await searchParams).review;
 const review=typeof selected==='string'?await assignedExpertReview(actor.user.id,selected):null;
 const queue=await expertQueue(actor.user.id);
 const checking=review?.state==='checking'||review?.state==='delivered';
 const questions=checking&&review?await expertReviewQuestions(review.attempt_id):[];
 const scripts=checking&&review?await db().prepare('SELECT id FROM centre_scripts WHERE attempt_id=? AND user_id=?')
  .bind(review.attempt_id,review.user_id).all<{id:string}>():null;

 return <main className={styles.bank}>
  <Link href="/admin/resources/tests">Test Builder</Link>
  <h1>Expert paper checking</h1>
  {hasAdminCapability(actor.role,'billing.manage')&&<section className={styles.card}>
   <h2>Issue evaluation credits</h2>
   <ExpertReviewForm action="grant" label="Issue credits">
    <label>Student user ID <input name="student" maxLength={240} required/></label>
    <label>Credits <input type="number" name="credits" min={1} max={100} required/></label>
   </ExpertReviewForm>
  </section>}
  <section className={styles.card}><h2>Release a manually held result</h2>
   <ExpertReviewForm action="release-result" label="Release result">
    <label>Examination attempt ID <input name="attempt" required maxLength={36}/></label>
   </ExpertReviewForm>
  </section>
  <section className={styles.card}>
   <h2>Review queue</h2>
   {!queue.length&&<p>No papers waiting for review.</p>}
   {queue.map(item=><article className={styles.card} key={item.id}>
    <h3>{item.title}</h3>
    {item.state==='queued'?<ExpertReviewForm action="claim" id={item.id} label="Claim paper"/>:
     <Link href={`?review=${item.id}`}>{item.state==='followup'?'Open follow-up':'Open assigned paper'}</Link>}
   </article>)}
  </section>
  {checking&&review&&<section className={styles.card}>
   <h2>Check assigned paper</h2>
   <ul>{scripts?.results?.map((script,index)=><li key={script.id}><a href={`/api/tests/expert-review?review=${review.id}&script=${script.id}`}>Download answer sheet {index+1}</a></li>)}</ul>
   <ExpertReviewForm action={review.state==="delivered"?"revise-result":"deliver"} id={review.id} label={review.state==="delivered"?"Publish re-evaluation":"Deliver checked paper"}>
    {questions.map(q=><section className={styles.card} key={q.id}><h3>{q.title}</h3>
     {q.parts.map(part=><details key={part.label}><summary>{part.label}{part.choice&&` · ${part.choice}`}</summary>
      <QuestionBlocks blocks={part.solution}/>
      <ul>{part.rubric.map((step,index)=><li key={index}>{step.criterion} · {step.marks} marks</li>)}</ul>
     </details>)}
     {q.verified&&<details><summary>Verified pinned solution and rubric</summary>
      <StructuredBlocks blocks={q.verified.blocks}/>
      <ul>{q.verified.rubric.map(item=><li key={item.partKey+':'+item.ordinal}>{item.criterion} · {item.marksHalf/2} marks</li>)}</ul>
     </details>}
     <label>Marks awarded out of {q.marksHalf/2}<input name={`mark:${q.id}`} type="number" min={0} max={q.marksHalf/2} step={0.5} required/></label>
    </section>)}
    <label>Feedback<textarea name="message" maxLength={4000} required/></label>
    <label>Annotated PDF<input type="file" name="file" accept="application/pdf" required/></label>
   </ExpertReviewForm>
  </section>}
  {review?.state==='followup'&&<section className={styles.card}><h2>Student follow-up</h2><p>{review.followup}</p>
   <ExpertReviewForm action="reply" id={review.id} label="Send reply">
    <label>Reply<textarea name="message" maxLength={4000} required/></label>
   </ExpertReviewForm>
  </section>}
 </main>;
}
