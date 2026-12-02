import {optionalUser} from '@/lib/auth/server';
import {isCurrentGuestTestUser} from '@/lib/auth/cloudflare';
import {getStudentContext} from '@/lib/academic/student-context';
import {getPlanFeatureAccessForUser} from '@/lib/billing/feature-access';
import {getD1RuntimeDatabase} from '@/lib/data/d1/client';
import {getCuratedResource} from '@/lib/resources/curated-service';
import {askPdf,readPdfEvidence} from '@/lib/resources/resource-ai';
import {canReadStudentSolutions} from '@/lib/questions/service';
import {boundedBytes} from '@/lib/resources/inspection';

const reply=(data:unknown,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private, no-store'}});

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(request.headers.get('x-ca-resource-ai')!=='1'||request.headers.get('sec-fetch-site')==='cross-site'||
    (origin&&origin!==new URL(request.url).origin))return reply({error:'Invalid request.'},403);
 const user=await optionalUser();
 if(!user||await isCurrentGuestTestUser(user.id))return reply({error:'Sign in to use Ask this PDF.'},401);
 const access=await getPlanFeatureAccessForUser(user.id,'advanced_preparation');
 if(!access.allowed)return reply({error:access.upgradeMessage},403);
 let input:{id?:unknown;kind?:unknown;question?:unknown;page?:unknown};
 try{
  if(!request.body)return reply({error:'Enter a question.'},400);
  input=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,4096)));
 }catch{return reply({error:'Invalid question request.'},400);}
 if(!input||typeof input.id!=='string'||!/^[a-f0-9-]{36}$/i.test(input.id)||
    (input.kind!=='paper'&&input.kind!=='answer')||typeof input.page!=='number'||!Number.isInteger(input.page)||input.page<1||input.page>300||
    typeof input.question!=='string'||!input.question.trim()||input.question.length>500)return reply({error:'Choose a PDF page and enter a question of up to 500 characters.'},400);
 const resource=await getCuratedResource(input.id);
 const key=input.kind==='paper'?resource?.paper_key:resource?.answer_key;
 if(!resource||!key)return reply({error:'Published PDF unavailable.'},404);
 try{
  if(!await canReadStudentSolutions(user.id))return reply({error:'Ask this PDF is unavailable during an open strict test.'},403);
  const day=new Date().toISOString().slice(0,10);
  const usage=await getD1RuntimeDatabase().prepare(`INSERT INTO resource_ai_daily_usage(user_id,day,requests)
   VALUES(?,?,1) ON CONFLICT(user_id,day) DO UPDATE SET requests=requests+1
   WHERE requests<10 RETURNING requests`).bind(user.id,day).first();
  if(!usage)return reply({error:'Daily limit reached. Try again after 05:30 IST.'},429);
  const excerpts=await readPdfEvidence(key,input.page);
  if(!excerpts.length)return reply({error:'No readable text on these pages, or this PDF exceeds the pilot size limit.'},422);
  const context=await getStudentContext();
  const result=await askPdf(input.question.trim(),excerpts,{title:resource.title,scheme:resource.scheme,
   applicability:resource.applicability,attempt:context.selection?.attemptKey??null});
  if(!result)return reply({error:'There isn’t enough supporting text in these pages to answer.'},422);
  const current=await getCuratedResource(resource.id);
  if(key!==(input.kind==='paper'?current?.paper_key:current?.answer_key))return reply({error:'This PDF changed. Reopen it and try again.'},409);
  if(!await canReadStudentSolutions(user.id))return reply({error:'Ask this PDF is unavailable during an open strict test.'},403);
  return reply({...result,document:resource.title});
 }catch{return reply({error:'Ask this PDF is temporarily unavailable. Try again later.'},503);}
}
