import {optionalUser} from '@/lib/auth/server';
import {adminAuthorizationStatus,requireAdminCapability} from '@/lib/authorization/server';
import {publishLiveMock,registerLiveMock,scheduleLiveMock} from '@/lib/tests/centre-live-mocks';

const headers={'Cache-Control':'private, no-store'};
const json=(result:unknown,status=200)=>Response.json(result,{status,headers});
const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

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
  const actor=await requireAdminCapability('resources.configure');
  if(body.action==='schedule'){
   const input=body.startsAt;
   if(typeof input!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(input))return json({error:'Enter a start date and time in IST.'},400);
   const start=Date.parse(input+':00+05:30');
   if(!Number.isFinite(start)||start<=Date.now())return json({error:'Choose a future start time.'},400);
   return await scheduleLiveMock(body.id,start,actor.user.id)?json({ok:true}):
    json({error:'Use an unused published mock with only automatically scored MCQs.'},409);
  }
  if(body.action==='publish'){
   return await publishLiveMock(body.id)?json({ok:true}):json({error:'Results can be published once the mock ends.'},409);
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
