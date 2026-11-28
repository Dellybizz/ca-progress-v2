import {adminAuthorizationStatus,requireAdminCapability} from '@/lib/authorization/server';
import {publishTest} from '@/lib/tests/centre-service';

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(request.headers.get('x-ca-test-editor')!=='1'||request.headers.get('sec-fetch-site')==='cross-site'||origin&&origin!==new URL(request.url).origin)return Response.json({error:'Invalid request.'},{status:403});
 try{
  const actor=await requireAdminCapability('resources.configure');
  if(Number(request.headers.get('content-length'))>200000)return Response.json({error:'Test is too large.'},{status:413});
  await publishTest(await request.formData(),actor.user.id);
  return Response.json({ok:true});
 }catch(error){
  const status=adminAuthorizationStatus(error),message=error instanceof Error?error.message:'';
  if(status)return Response.json({error:'Access denied.'},{status});
  if(/^(Check |Select |Invalid |All questions|Enter )/.test(message))return Response.json({error:message},{status:400});
  console.error('Test publishing failed',error);
  return Response.json({error:'Unable to publish the test.'},{status:500});
 }
}
