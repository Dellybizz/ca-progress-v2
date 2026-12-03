import {examinationResult,publishManualExamResult} from '@/lib/tests/exam-results';
import {optionalUser} from '@/lib/auth/server';
import {adminAuthorizationStatus,requireAdminCapability} from '@/lib/authorization/server';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {canReadStudentSolutions} from '@/lib/questions/service';
import {expertReviewQuestions,ownedAttempt,preparedMode} from '@/lib/tests/centre-service';
import {
 assignedExpertReview,claimExpertReview,deliverExpertReview,grantExpertCredits,
 ownedExpertReview,replyExpertFollowup,requestExpertFollowup,requestExpertReview,
} from '@/lib/tests/centre-expert-review';

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const text=(form:FormData,key:string)=>String(form.get(key)??'').trim().slice(0,4000);

export async function GET(request:Request){
 const user=await optionalUser();
 if(!user)return json({error:'Sign in to download the paper.'},401);
 const params=new URL(request.url).searchParams;
 const attempt=params.get('attempt'),reviewId=params.get('review'),script=params.get('script');
 let key:string|null=null;
 let mime='application/pdf';
 if(uuid(attempt)){
  if(!await canReadStudentSolutions(user.id))return json({error:'Review files are restricted during an active examination.'},403);
  const exam=await examinationResult(user.id,attempt,{persist:false});
  if(exam&&!exam.mayReview)return json({error:'Review files are awaiting release.'},403);
  const review=await ownedExpertReview(user.id,attempt);
  key=review?.checked_file??null;
 }else if(uuid(reviewId)&&uuid(script)){
  try{await requireAdminCapability('tests.expert_review');}
  catch(error){if(!adminAuthorizationStatus(error))throw error;return json({error:'Access denied.'},403);}
  const review=await assignedExpertReview(user.id,reviewId);
  if(review){
   const row=await db().prepare('SELECT mime FROM centre_scripts WHERE id=? AND attempt_id=? AND user_id=?')
    .bind(script,review.attempt_id,review.user_id).first<{mime:string}>();
   if(row){key=`centre-scripts/${review.user_id}/${script}`;mime=row.mime;}
  }
 }
 if(!key)return json({error:'Paper unavailable.'},404);
 const object=await getResourceR2Bucket().get(key);
 if(!object)return json({error:'Paper unavailable.'},404);
 return new Response(object.body,{headers:{...headers,'Content-Type':mime,'Content-Disposition':'attachment'}});
}

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(request.headers.get('x-ca-expert-review')!=='1'||request.headers.get('sec-fetch-site')==='cross-site'||
   (origin&&origin!==new URL(request.url).origin))return json({error:'Invalid request.'},403);
 const user=await optionalUser();
 if(!user)return json({error:'Sign in to continue.'},401);
 if(Number(request.headers.get('content-length'))>9*1024*1024)return json({error:'Upload a PDF up to 8 MB.'},413);
 try{
  const form=await request.formData(),action=form.get('action'),id=form.get('id');
  if(!uuid(id))return json({error:'Invalid submission reference.'},400);
  if(action==='request'){
   const attempt=await ownedAttempt(user.id,id);
   if(attempt&&await preparedMode(attempt.test_id)) {
    const exam=await examinationResult(user.id,id,{persist:false});
    if(!exam?.gates.results||!exam.lines.some(line=>!line.objective))return json({error:'Expert grading is unavailable for this prepared paper.'},409);
   }
   const result=await requestExpertReview(user.id,id);
   return result?json({ok:true}):json({error:'A submitted attempt, a private answer sheet and one credit are required.'},409);
  }
  if(action==='followup'){
   const message=text(form,'message');
   if(!message)return json({error:'Enter a clarification or recheck request.'},400);
   return await requestExpertFollowup(user.id,id,message)?json({ok:true}):json({error:'This review is unavailable for follow-up.'},409);
  }
  const actor=await requireAdminCapability('tests.expert_review');
  if(action==='release-result')return await publishManualExamResult(id,actor.user.id)?json({ok:true}):json({error:'This result cannot be released.'},409);
  if(action==='grant'){
   await requireAdminCapability('billing.manage');
   const student=form.get('student');
   const credits=Number(form.get('credits'));
   if(typeof student!=='string'||!student.trim()||student.length>240||!Number.isSafeInteger(credits)||credits<1||credits>100)
    return json({error:'Enter a student user ID and 1 to 100 credits.'},400);
   await grantExpertCredits(student.trim(),credits,actor.user.id,id);
   return json({ok:true});
  }
  if(action==='claim')return await claimExpertReview(actor.user.id,id)?json({ok:true}):json({error:'This paper cannot be claimed.'},409);
  if(action==='reply'){
   const message=text(form,'message');
   if(!message)return json({error:'Enter a reply.'},400);
   return await replyExpertFollowup(actor.user.id,id,message)?json({ok:true}):json({error:'Follow-up unavailable.'},409);
  }
  if(action!=='deliver'&&action!=='revise-result')return json({error:'Invalid action.'},400);
  const review=await assignedExpertReview(actor.user.id,id);
  if(!review||review.state!==(action==='revise-result'?'delivered':'checking'))return json({error:'This paper is unavailable for delivery.'},409);
  const exam=await examinationResult(review.user_id,review.attempt_id);
  const questions=await expertReviewQuestions(review.attempt_id);
  if(!questions.length)return json({error:'The test questions are unavailable.'},409);
  const marks:Record<string,number>={};
  for(const question of questions){
   const raw=form.get('mark:'+question.id);
   const half=Number(raw)*2;
   if(typeof raw!=='string'||!raw.trim()||!Number.isSafeInteger(half)||half<0||half>question.marksHalf)
    return json({error:'Enter a valid whole or half mark for every question.'},400);
   marks[question.id]=half;
  }
  const feedback=text(form,'message'),file=form.get('file');
  if(!feedback||!(file instanceof File)||file.type!=='application/pdf'||file.size>8*1024*1024||
    await file.slice(0,5).text()!=='%PDF-')return json({error:'Enter feedback and attach a checked PDF up to 8 MB.'},400);
  const key=`centre-checked/${review.user_id}/${crypto.randomUUID()}.pdf`;
  const bucket=getResourceR2Bucket();
  await bucket.put(key,file.stream(),{httpMetadata:{contentType:'application/pdf'}});
  try{
   if(!await deliverExpertReview(actor.user.id,id,marks,feedback,key,action==='revise-result')){
    await bucket.delete(key);
    return json({error:'This review was already updated.'},409);
   }
  }catch(error){
   const latest=await assignedExpertReview(actor.user.id,id);
   if(latest?.checked_file!==key){await bucket.delete(key);throw error;}
  }
  if(exam)await examinationResult(review.user_id,review.attempt_id);
  return json({ok:true});
 }catch(error){
  const status=adminAuthorizationStatus(error);
  if(status)return json({error:'Access denied.'},status);
  if(error instanceof Error&&error.message.startsWith('The student does not exist'))return json({error:error.message},409);
  console.error('Expert review write failed',error);
  return json({error:'Unable to save. Try again.'},500);
 }
}
