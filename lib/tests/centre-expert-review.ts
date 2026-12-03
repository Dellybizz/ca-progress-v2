import 'server-only';

import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';

type ReviewState = 'queued' | 'checking' | 'delivered' | 'followup';
type ExpertReview = {
 id: string;
 attempt_id: string;
 user_id: string;
 state: ReviewState;
 reviewer_id: string | null;
 marks: string | null;
 feedback: string | null;
 delivered_at: number | null;
 checked_file: string | null;
 followup: string | null;
 reply: string | null;
};

export async function expertCreditBalance(userId: string) {
 const row = await db().prepare(`SELECT
  COALESCE((SELECT SUM(credits) FROM centre_expert_grants WHERE user_id=?1),0)
  -(SELECT COUNT(*) FROM centre_expert_reviews WHERE user_id=?1) AS balance`)
  .bind(userId).first<{balance:number}>();
 return row?.balance ?? 0;
}

export async function grantExpertCredits(userId: string, credits: number, actorId: string, grantId: string) {
 if (!Number.isSafeInteger(credits) || credits < 1 || credits > 100) throw Error('Enter between 1 and 100 credits.');
 const result = await db().prepare(`INSERT INTO centre_expert_grants(id,user_id,credits,issued_by,issued_at)
  SELECT ?1,user_id,?2,?3,?4 FROM app_users WHERE user_id=?5
  ON CONFLICT(id) DO NOTHING RETURNING id`)
  .bind(grantId,credits,actorId,Date.now(),userId).first();
 if (!result) throw Error('The student does not exist or this grant was already issued.');
}

export function ownedExpertReview(userId: string, attemptId: string) {
 return db().prepare('SELECT * FROM centre_expert_reviews WHERE user_id=? AND attempt_id=?')
  .bind(userId,attemptId).first<ExpertReview>();
}

export async function requestExpertReview(userId: string, attemptId: string) {
 // The balance check and reservation are part of one atomic database write.
 const row = await db().prepare(`INSERT INTO centre_expert_reviews(id,attempt_id,user_id,state,requested_at)
  SELECT ?1,a.id,a.user_id,'queued',?2 FROM centre_attempts a
  WHERE a.id=?3 AND a.user_id=?4 AND a.submitted_at IS NOT NULL
  AND EXISTS (SELECT 1 FROM centre_scripts s WHERE s.attempt_id=a.id AND s.user_id=a.user_id)
  AND COALESCE((SELECT SUM(credits) FROM centre_expert_grants WHERE user_id=a.user_id),0)
      > (SELECT COUNT(*) FROM centre_expert_reviews WHERE user_id=a.user_id)
  ON CONFLICT(attempt_id) DO NOTHING RETURNING id`)
  .bind(crypto.randomUUID(),Date.now(),attemptId,userId).first<{id:string}>();
 return row ?? ownedExpertReview(userId,attemptId);
}

export async function expertQueue(reviewerId: string) {
 const entries = await db().prepare(`SELECT r.id,r.state,t.title,r.requested_at
  FROM centre_expert_reviews r
  JOIN centre_attempts a ON a.id=r.attempt_id
  JOIN centre_tests t ON t.id=a.test_id
  WHERE r.state='queued' OR (r.reviewer_id=? AND r.state IN ('checking','followup','delivered'))
  ORDER BY (r.state='delivered'),r.requested_at DESC LIMIT 100`).bind(reviewerId)
  .all<{id:string;state:ReviewState;title:string;requested_at:number}>();
 return entries.results ?? [];
}

export function assignedExpertReview(reviewerId: string, reviewId: string) {
 return db().prepare('SELECT * FROM centre_expert_reviews WHERE reviewer_id=? AND id=?')
  .bind(reviewerId,reviewId).first<ExpertReview>();
}

export async function claimExpertReview(reviewerId: string, reviewId: string) {
 return db().prepare(`UPDATE centre_expert_reviews SET reviewer_id=?,state='checking'
  WHERE id=? AND state='queued' AND user_id<>? RETURNING id`)
  .bind(reviewerId,reviewId,reviewerId).first<{id:string}>();
}

export async function deliverExpertReview(reviewerId: string, reviewId: string, marks: Record<string,number>, feedback: string, file: string, revise=false) {
 return db().prepare(`UPDATE centre_expert_reviews SET state='delivered',marks=?,feedback=?,checked_file=?,delivered_at=?
  WHERE id=? AND reviewer_id=? AND state=? RETURNING id`)
  .bind(JSON.stringify(marks),feedback,file,Date.now(),reviewId,reviewerId,revise?'delivered':'checking').first<{id:string}>();
}

export async function requestExpertFollowup(userId: string, attemptId: string, message: string) {
 return db().prepare(`UPDATE centre_expert_reviews SET state='followup',followup=?
  WHERE attempt_id=? AND user_id=? AND state='delivered' AND followup IS NULL RETURNING id`)
  .bind(message,attemptId,userId).first<{id:string}>();
}

export async function replyExpertFollowup(reviewerId: string, reviewId: string, message: string) {
 return db().prepare(`UPDATE centre_expert_reviews SET state='delivered',reply=?
  WHERE id=? AND reviewer_id=? AND state='followup' RETURNING id`)
  .bind(message,reviewId,reviewerId).first<{id:string}>();
}
