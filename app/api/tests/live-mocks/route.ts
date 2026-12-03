import {optionalUser} from '@/lib/auth/server';
import {adminAuthorizationStatus,requireAdminCapability} from '@/lib/authorization/server';
import {cancelLiveMock,liveMockPrivacy,publishLiveMock,registerLiveMock,reviewLiveMock,scheduleLiveMock} from '@/lib/tests/centre-live-mocks';

const headers={'Cache-Control':'private, no-store'};
const json=(result:unknown,status=200)=>Response.json(result,{status,headers});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
function ist(value:unknown){
 if(typeof value!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value))return NaN;
 const local=Date.parse(value+':00Z');
 return Number.isFinite(local)&&new Date(local).toISOString().slice(0,16)===value?local-330*60000:NaN;
}

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(request.headers.get('x-ca-test-centre')!=='1'||request.headers.get('sec-fetch-site')==='cross-site'||
    (origin&&origin!==new URL(request.url).origin))return json({error:'Invalid request.'},403);
 const user=await optionalUser();
 if(!user)return json({error:'Sign in to continue.'},401);
 try{
  const body=await request.json();
  if(typeof body?.id!=='string'||!uuid.test(body.id))return json({error:'Choose a mock.'},400);
  if(body.action==='register'){
   return await registerLiveMock(body.id,user.id)?json({ok:true}):json({error:'Registration is closed or you are already registered.'},409);
  }
  if(body.action==='privacy'&&typeof body.visible==='boolean')return await liveMockPrivacy(body.id,user.id,body.visible)?json({ok:true}):json({error:'Register first.'},409);
  const actor=await requireAdminCapability('resources.configure');
  if(body.action==='schedule'){
   const start=ist(body.startsAt);
   if(!Number.isFinite(start)||start<=Date.now())return json({error:'Choose a future start time.'},400);
   const end=body.endsAt?ist(body.endsAt):undefined,release=body.releaseAt?ist(body.releaseAt):undefined;
   const late=body.late===''||body.late==null?0:Number(body.late);
   const series=typeof body.series==='string'?body.series.trim():undefined;
   if(end!==undefined&&(!Number.isFinite(end)||end<=start)||release!==undefined&&(!Number.isFinite(release)||release<(end??start))
    ||!Number.isInteger(late)||late<0||late>300||(series?.length??0)>80)return json({error:'Check the IST window, release and late-entry limit.'},400);
   return await scheduleLiveMock(body.id,start,actor.user.id,{end,late,release,series})?json({ok:true}):
    json({error:'Use an unused published mock with only automatically scored MCQs.'},409);
  }
  if(body.action==='publish'){
   return await publishLiveMock(body.id)?json({ok:true}):json({error:'Results can be published once the mock ends.'},409);
  }
  if(body.action==='cancel')return await cancelLiveMock(body.id)?json({ok:true}):json({error:'Only upcoming events can be cancelled.'},409);
  if(body.action==='review'){
   const score=body.score===''||body.score==null?null:Number(body.score)*2;
   if(typeof body.alias!=='string'||!body.alias.trim()||body.alias.length>30||!['eligible','excluded'].includes(body.decision)
    ||typeof body.reason!=='string'||!body.reason.trim()||body.reason.length>300||score!==null&&(!Number.isInteger(score)||score<0))
    return json({error:'Supply an entry code, valid decision and review reason.'},400);
   return await reviewLiveMock(body.id,body.alias.trim(),actor.user.id,body.decision,score,body.reason.trim())?json({ok:true}):json({error:'No submitted score matched this review.'},409);
  }
  return json({error:'Invalid action.'},400);
 }catch(error){
  const status=adminAuthorizationStatus(error);
  if(status)return json({error:'Access denied.'},status);
  if(error instanceof SyntaxError)return json({error:'Invalid request.'},400);
  console.error('Live mock operation failed',error);
  return json({error:'Unable to update the mock.'},500);
 }
}
