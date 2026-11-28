import {optionalUser} from '@/lib/auth/server';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {attemptView} from '@/lib/tests/centre-service';
import {generateCentreFeedback} from '@/lib/tests/centre-ai-provider';
import {parseAiEvaluation} from '@/lib/tests/centre-ai-result';

const headers={'Cache-Control':'private, no-store'};
const response=(value:unknown,status=200)=>Response.json(value,{status,headers});
const uuid=(value:unknown):value is string=>typeof value==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(value);

export async function POST(request:Request) {
 const origin=request.headers.get('origin');
 if(request.headers.get('x-ca-test-centre')!=='1'||request.headers.get('sec-fetch-site')==='cross-site'||
    (origin&&origin!==new URL(request.url).origin))return response({error:'Invalid request.'},403);
 const user=await optionalUser();
 if(!user)return response({error:'Sign in to continue.'},401);
 let input:{attemptId?:unknown;questionId?:unknown;consent?:unknown};
 try{input=await request.json();}catch{return response({error:'Invalid request.'},400);}
 if(!input||!uuid(input.attemptId)||!uuid(input.questionId)||input.consent!==true)
  return response({error:'Choose a question and confirm AI processing.'},400);
 const attempt=await attemptView(user.id,input.attemptId);
 const question=attempt?.questions.find(item=>item.id===input.questionId);
 if(!attempt||!question?.review||question.options)
  return response({error:'AI feedback is available for eligible submitted written answers.'},403);
 const parts=question.review.parts;
 const answers=parts.map(part=>attempt.answers[question.id+':'+part.label]??'');
 if(!answers.some(answer=>answer.trim()))return response({error:'This question has no submitted typed answer.'},400);

 const key=[attempt.id,user.id,question.id] as const;
 const prior=await db().prepare('SELECT result FROM centre_ai_evaluations WHERE attempt_id=? AND user_id=? AND question_id=?')
  .bind(...key).first<{result:string|null}>();
 if(prior?.result)return response(JSON.parse(prior.result));
 const now=Date.now(),id=crypto.randomUUID();
 const reserved=await db().prepare(`INSERT INTO centre_ai_evaluations(attempt_id,user_id,question_id,request_id,started_at)
  SELECT ?1,?2,?3,?4,?5 WHERE (SELECT COUNT(*) FROM centre_ai_evaluations WHERE user_id=?2 AND started_at>=?6)<20
  ON CONFLICT(attempt_id,question_id) DO UPDATE SET request_id=excluded.request_id,started_at=excluded.started_at
  WHERE centre_ai_evaluations.result IS NULL AND centre_ai_evaluations.started_at<?7
  RETURNING request_id`).bind(...key,id,now,now-86400000,now-120000).first();
 if(!reserved)return response({error:'Feedback is already processing or the daily limit has been reached. Try again later.'},429);
 try {
  const raw=await generateCentreFeedback({title:question.title,caseStudy:question.caseStudy,questions:question.parts,parts,answers});
  const result=parseAiEvaluation(raw,parts,question.marks*2,answers);
  if(!result)throw Error('Invalid AI feedback.');
  const saved=await db().prepare('UPDATE centre_ai_evaluations SET result=? WHERE attempt_id=? AND user_id=? AND question_id=? AND request_id=? RETURNING request_id')
   .bind(JSON.stringify(result),...key,id).first();
  if(!saved)return response({error:'This evaluation expired. Try again.'},409);
  return response(result);
 }catch{
  // Leave the short lease in place so repeated failures cannot hammer the model.
  return response({error:'AI feedback is unavailable for this answer. Try again in two minutes.'},503);
 }
}
