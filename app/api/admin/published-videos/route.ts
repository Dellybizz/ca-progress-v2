import {NextResponse} from 'next/server';
import {requireAdminCapability,adminAuthorizationStatus} from '@/lib/authorization/server';
import {recordAdminAuditEvent,adminTraceId} from '@/lib/admin/audit';
import {editableLesson,validateVideoLesson} from '@/lib/resources/video-lesson';
import {getPublishedVideo,getPublishedVideoLesson,savePublishedVideoLesson,publishVideo,withdrawVideo} from '@/lib/resources/published-videos';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
export async function GET(request:Request){
 try{await requireAdminCapability('resources.configure');}catch(error){return NextResponse.json({error:'Publication permission required.'},{status:adminAuthorizationStatus(error)??403,headers});}
 const id=new URL(request.url).searchParams.get('id')??'',video=/^[0-9a-f-]{36}$/i.test(id)?await getPublishedVideo(id):null;
 if(!video)return NextResponse.json({error:'Publish the verified video before editing lesson details.'},{status:404,headers});
 return NextResponse.json({revision:video.source_hash,chapterAssigned:Boolean(video.chapter_id),details:editableLesson(await getPublishedVideoLesson(video))},{headers});
}
export async function POST(request:Request){
 let actor;
 try{actor=await requireAdminCapability('resources.configure');}catch(error){return NextResponse.json({error:'Publication permission required.'},{status:adminAuthorizationStatus(error)??403,headers});}
 try{
  const raw=await request.text();if(new TextEncoder().encode(raw).byteLength>145000)return NextResponse.json({error:'Lesson request too large.'},{status:413,headers});
  const body=JSON.parse(raw),id=typeof body.id==='string'?body.id.trim():'',rights=typeof body.rights==='string'?body.rights.trim().slice(0,1000):'';
  if(body.action==='lesson'){
   if(!/^[0-9a-f-]{36}$/i.test(id)||typeof body.revision!=='string'||!/^[a-f0-9]{64}$/i.test(body.revision))throw Error('Invalid video revision.');
   const details=validateVideoLesson(body.details),hash=await savePublishedVideoLesson(id,body.revision,actor.user.id,details);
   await recordAdminAuditEvent({actorUserId:actor.user.id,actorRole:actor.role,capability:'resources.configure',action:'videos.lesson',targetType:'uploaded_resource',targetId:id,reason:'Staff-authored lesson metadata',newValue:{revision:hash,chapters:details.chapters.length,captionLanguages:details.tracks.map(t=>t.language),sequence:details.sequence},traceId:adminTraceId(request),reversible:true});
   return NextResponse.json({ok:true},{headers});
  }
  if(!/^[0-9a-f-]{36}$/i.test(id)||!['publish','withdraw'].includes(body.action)||body.action==='publish'&&!rights)return NextResponse.json({error:'Enter an upload ID and publication-rights reference.'},{status:400,headers});
  const hash=body.action==='publish'?await publishVideo(id,actor.user.id,rights):await withdrawVideo(id);
  await recordAdminAuditEvent({actorUserId:actor.user.id,actorRole:actor.role,capability:'resources.configure',action:'videos.'+body.action,targetType:'uploaded_resource',targetId:id,reason:rights||null,newValue:{revision:hash??null,state:body.action},traceId:adminTraceId(request),reversible:true});
  return NextResponse.json({ok:true},{headers});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Video publication failed.'},{status:400,headers});}
}
