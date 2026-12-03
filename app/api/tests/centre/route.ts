import {getStudentContext} from '@/lib/academic/student-context';
import {optionalUser} from '@/lib/auth/server';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {databaseClock} from '@/lib/tests/strict-session.mjs';
import {beginChapterRevision,beginTest,examinationClock,ownedAttempt,preparedMode,saveCentreSelfMarks,savePreparedSelfMark,writeAttempt} from '@/lib/tests/centre-service';

const headers={'Cache-Control':'private, no-store'};
const json=(body:unknown,status=200)=>Response.json(body,{status,headers});
const uuid=(value:unknown)=>typeof value==='string'&&/^[a-f0-9-]{36}$/i.test(value);
const mimeTypes={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'} as const;

export async function GET(request:Request){
 const user=await optionalUser();
 if(!user)return json({error:'Sign in to view your answer sheet.'},401);
 const params=new URL(request.url).searchParams;
 const session=params.get('session');
 if(session!==null){
  const clock=uuid(session)?await examinationClock(user.id,session):null;
  return clock?json(clock):json({error:'Attempt unavailable.'},404);
 }
 const id=params.get('file');
 if(!uuid(id))return json({error:'File unavailable.'},404);
 const row=await db().prepare('SELECT mime FROM centre_scripts WHERE id=? AND user_id=?').bind(id,user.id).first<{mime:keyof typeof mimeTypes}>();
 if(!row)return json({error:'File unavailable.'},404);
 const object=await getResourceR2Bucket().get(`centre-scripts/${user.id}/${id}`);
 if(!object)return json({error:'File unavailable.'},404);
 return new Response(object.body,{headers:{...headers,'Content-Type':row.mime,'Content-Disposition':`attachment; filename="answer-sheet.${mimeTypes[row.mime]}"`,'X-Content-Type-Options':'nosniff'}});
}

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(request.headers.get('x-ca-test-centre')!=='1'||request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==new URL(request.url).origin)return json({error:'Invalid request.'},403);
 const user=await optionalUser();
 if(!user)return json({error:'Sign in to take a test.'},401);
 try{
  if(Number(request.headers.get('content-length'))>9*1024*1024)return json({error:'The file is too large.'},413);
  if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
   const form=await request.formData(), id=form.get('id'), file=form.get('file');
   if(!uuid(id)||typeof id!=='string'||!(file instanceof File)||file.size===0||file.size>8*1024*1024||!Object.hasOwn(mimeTypes,file.type))throw Error('Choose a PDF, JPEG or PNG up to 8 MB.');
   const attempt=await ownedAttempt(user.id,id);
   if(!attempt||attempt.submitted_at!==null||attempt.deadline<=Date.now())throw Error('This attempt is closed.');
   const prepared=await preparedMode(attempt.test_id);
   if(prepared&&prepared.mode!=='handwritten')throw Error('Invalid upload for this answering mode.');
   const first=new Uint8Array(await file.slice(0,8).arrayBuffer());
   const signature=file.type==='application/pdf'?[37,80,68,70,45]:file.type==='image/jpeg'?[255,216,255]:[137,80,78,71,13,10,26,10];
   if(!signature.every((value,index)=>value===first[index]))throw Error('The file contents do not match its type.');
   const fileId=crypto.randomUUID(),key=`centre-scripts/${user.id}/${fileId}`,bucket=getResourceR2Bucket();
   try {
    await bucket.put(key,file.stream(),{httpMetadata:{contentType:file.type}});
    const saved=await db().prepare(`INSERT INTO centre_scripts(id,attempt_id,user_id,mime) SELECT ?,id,user_id,?
     FROM centre_attempts WHERE id=? AND user_id=? AND deadline>${databaseClock} AND submitted_at IS NULL
     AND (SELECT COUNT(*) FROM centre_scripts WHERE attempt_id=? AND user_id=?)<5 RETURNING id`)
     .bind(fileId,file.type,id,user.id,id,user.id).first();
    if(!saved)throw Error('The attempt is closed or has five answer sheets.');
   }catch(error){
    const recorded=await db().prepare('SELECT id FROM centre_scripts WHERE id=? AND user_id=?').bind(fileId,user.id).first();
    if(!recorded){await bucket.delete(key);throw error;}
   }
   return json({id:fileId,mime:file.type});
  }
  const raw=await request.text();
  if(raw.length>800000)return json({error:'Answers are too large.'},413);
  const body=JSON.parse(raw);
  if(body?.action==='revision-test'){
   const {level,subject,chapter,scheme,questionId,revision}=body;
   if([level,subject,chapter,scheme].some(value=>typeof value!=='string'||!value.trim()||value.length>200)||
     (questionId!==undefined&&(!uuid(questionId)||!Number.isSafeInteger(revision))))throw Error('Invalid revision selection.');
   const context=await getStudentContext();
   if(context.selection?.level!==level)throw Error('Invalid revision level for your study context.');
   return json({id:await beginChapterRevision(user.id,level,subject,chapter,scheme,questionId,revision)});
  }
  if(!uuid(body.id))throw Error('Invalid test or attempt.');
  if(body.action==='start')return json({id:await beginTest(user.id,body.id,body.mode==='practice'?'practice':'exam',body.acknowledged===true)});
  if(body.action==='self-mark'){
   if(!uuid(body.questionId))throw Error('Invalid question.');
   return json(await saveCentreSelfMarks(user.id,body.id,body.questionId,body.awards));
  }
  if(body.action==='prepared-self-mark'){
   if(!uuid(body.questionId))throw Error('Invalid question.');
   await savePreparedSelfMark(user.id,body.id,body.questionId,body.marksHalf);
   return json({saved:true});
  }
  if(body.action==='lock-question'){
   if(!uuid(body.questionId))throw Error('Invalid question.');
   return json({revision:await writeAttempt(user.id,body.id,{answers:body.answers,revision:body.revision},false,body.questionId)});
  }
  if(!['save','submit','expire'].includes(body.action))throw Error('Invalid action.');
  if(body.action==='expire'){
   const attempt=await ownedAttempt(user.id,body.id);
   if(!attempt||attempt.deadline>Date.now())throw Error('This attempt has time remaining.');
  }
  const input=body.action==='expire'?undefined:{answers:body.answers,revision:body.revision};
  return json({revision:await writeAttempt(user.id,body.id,input,body.action!=='save')});
 }catch(error){
  const message=error instanceof Error?error.message:'';
  if(/^(Choose |This attempt |Time expired|The file |The attempt |Invalid |Test unavailable|Attempt unavailable|No published questions)/.test(message))return json({error:message},409);
  if(error instanceof SyntaxError)return json({error:'Invalid request.'},400);
  console.error('Test Centre write failed',error);
  return json({error:'Unable to save. Try again.'},500);
 }
}
