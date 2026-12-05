import {examinationResult, saveExamRubric, requestExamRevision} from '@/lib/tests/exam-results';
import {getStudentContext} from '@/lib/academic/student-context';
import {optionalUser} from '@/lib/auth/server';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {databaseClock} from '@/lib/tests/strict-session.mjs';
import {beginChapterRevision,beginTest,examinationClock,ownedAttempt,preparedMode,saveCentreSelfMarks,writeAttempt} from '@/lib/tests/centre-service';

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
 const inline=params.get('preview')==='1'&&(row.mime==='image/png'||row.mime==='image/jpeg'||row.mime==='application/pdf');
 return new Response(object.body,{headers:{...headers,'Content-Type':row.mime,'Content-Disposition':`${inline?'inline':'attachment'}; filename="answer-sheet.${mimeTypes[row.mime]}"`,'X-Content-Type-Options':'nosniff','Content-Security-Policy':'sandbox; default-src \'none\''}});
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
   if(!attempt.upload_only&&prepared&&prepared.mode!=='handwritten')throw Error('Invalid upload for this answering mode.');
   const questionId=form.get('questionId')||null;
   if(questionId!==null&&(!uuid(questionId)||!await db().prepare(`SELECT 1 FROM centre_tests t JOIN json_each(t.items) j
     WHERE t.id=? AND json_extract(j.value,'$.id')=?`).bind(attempt.test_id,questionId).first()))throw Error('Invalid answer-page question.');
   const first=new Uint8Array(await file.slice(0,8).arrayBuffer());
   const signature=file.type==='application/pdf'?[37,80,68,70,45]:file.type==='image/jpeg'?[255,216,255]:[137,80,78,71,13,10,26,10];
   if(!signature.every((value,index)=>value===first[index]))throw Error('The file contents do not match its type.');
   const fileId=crypto.randomUUID(),key=`centre-scripts/${user.id}/${fileId}`,bucket=getResourceR2Bucket();
   try {
    await bucket.put(key,file.stream(),{httpMetadata:{contentType:file.type}});
    const saved=await db().prepare(`INSERT INTO centre_scripts(id,attempt_id,user_id,mime,page_order,question_id) SELECT ?,id,user_id,?,
     COALESCE((SELECT MAX(s.page_order) FROM centre_scripts s WHERE s.attempt_id=centre_attempts.id),0)+1,?
     FROM centre_attempts WHERE id=? AND user_id=? AND deadline>${databaseClock} AND submitted_at IS NULL
     AND (SELECT COUNT(*) FROM centre_scripts WHERE attempt_id=? AND user_id=?)<5 RETURNING id`)
     .bind(fileId,file.type,questionId,id,user.id,id,user.id).first();
    if(!saved)throw Error('The attempt is closed or has five answer sheets.');
   }catch(error){
    const recorded=await db().prepare('SELECT id FROM centre_scripts WHERE id=? AND user_id=?').bind(fileId,user.id).first();
    if(!recorded){await bucket.delete(key);throw error;}
   }
   return json({id:fileId,mime:file.type,questionId});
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
  if(body.action==='order-scripts'){
   const order=body.order;
   if(!Array.isArray(order)||!order.length||order.length>5||!order.every(uuid)||new Set(order).size!==order.length)throw Error('Invalid page order.');
   const saved=await db().prepare(`UPDATE centre_scripts AS s SET page_order=(SELECT CAST(j.key AS INTEGER)+1 FROM json_each(?1) j WHERE j.value=s.id)
     WHERE s.attempt_id=?2 AND s.user_id=?3 AND s.id IN (SELECT value FROM json_each(?1))
     AND EXISTS(SELECT 1 FROM centre_attempts WHERE id=?2 AND user_id=?3 AND submitted_at IS NULL AND deadline>${databaseClock})
     AND (SELECT COUNT(*) FROM centre_scripts WHERE attempt_id=?2 AND user_id=?3)=json_array_length(?1)
     AND NOT EXISTS(SELECT 1 FROM json_each(?1) j WHERE NOT EXISTS(
       SELECT 1 FROM centre_scripts WHERE id=j.value AND attempt_id=?2 AND user_id=?3))
     RETURNING id`).bind(JSON.stringify(order),body.id,user.id).all();
   if(saved.results?.length!==order.length)throw Error('Invalid page order or attempt closed.');
   return json({ok:true});
  }
  if(body.action==='start')return json({id:await beginTest(user.id,body.id,body.mode==='practice'?'practice':'exam',body.acknowledged===true)});
  if(body.action==='self-mark'){
   if(!uuid(body.questionId))throw Error('Invalid question.');
   return json(await saveCentreSelfMarks(user.id,body.id,body.questionId,body.awards));
  }
  if(body.action==='exam-rubric'||body.action==='exam-revision'){
   if(!uuid(body.questionId))throw Error('Invalid question.');
   if(body.action==='exam-rubric')await saveExamRubric(user.id,body.id,body.questionId,body.criteria);
   else await requestExamRevision(user.id,body.id,body.questionId);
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
  const revision=await writeAttempt(user.id,body.id,input,body.action!=='save');
  if(body.action!=='save')await examinationResult(user.id,body.id).catch(error=>console.error('Deferred exam result materialization',error));
  return json({revision});
 }catch(error){
  const message=error instanceof Error?error.message:'';
  if(/^(Choose |This attempt |Time expired|The file |The attempt |Invalid |Test unavailable|Attempt unavailable|No published questions)/.test(message))return json({error:message},409);
  if(error instanceof SyntaxError)return json({error:'Invalid request.'},400);
  console.error('Test Centre write failed',error);
  return json({error:'Unable to save. Try again.'},500);
 }
}
