import {NextResponse} from 'next/server';
import {requireAdminCapability,adminAuthorizationStatus} from '@/lib/authorization/server';
import {recordAdminAuditEvent,adminTraceId} from '@/lib/admin/audit';
import {publishVideo,withdrawVideo} from '@/lib/resources/published-videos';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function POST(request:Request){
 let actor;
 try{actor=await requireAdminCapability('resources.configure');}catch(error){return NextResponse.json({error:'Publication permission required.'},{status:adminAuthorizationStatus(error)??403,headers});}
 try{
  const body=await request.json(),id=typeof body.id==='string'?body.id.trim():'',rights=typeof body.rights==='string'?body.rights.trim().slice(0,1000):'';
  if(!/^[0-9a-f-]{36}$/i.test(id)||!['publish','withdraw'].includes(body.action)||body.action==='publish'&&!rights)return NextResponse.json({error:'Enter an upload ID and publication-rights reference.'},{status:400,headers});
  const hash=body.action==='publish'?await publishVideo(id,actor.user.id,rights):await withdrawVideo(id);
  await recordAdminAuditEvent({actorUserId:actor.user.id,actorRole:actor.role,capability:'resources.configure',action:'videos.'+body.action,targetType:'uploaded_resource',targetId:id,reason:rights||null,newValue:{revision:hash??null,state:body.action},traceId:adminTraceId(request),reversible:true});
  return NextResponse.json({ok:true},{headers});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Video publication failed.'},{status:400,headers});}
}
