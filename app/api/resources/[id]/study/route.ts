import {NextResponse} from 'next/server';
import {optionalUser} from '@/lib/auth/server';
import {getPublishedVideo} from '@/lib/resources/published-videos';
import {loadPublishedVideoStudy,savePublishedVideoStudy} from '@/lib/resources/video-study-server';
import {validateWatchSnapshot} from '@/lib/resources/video-coverage';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store'};
function json(value:unknown,status=200){return NextResponse.json(value,{status,headers});}
type Context={params:Promise<{id:string}>};
async function access(request:Request,context:Context){
 const user=await optionalUser();if(!user)return {ok:false as const,error:json({error:'Sign in to save video progress.'},401)};
 const query=new URL(request.url).searchParams,{id}=await context.params,revision=query.get('revision');
 if(request.headers.get('X-CA-Study-Account')!==user.id)return {ok:false as const,error:json({error:'Account changed.'},403)};
 if(!/^[0-9a-f-]{36}$/i.test(id)||!revision||!/^[a-f0-9]{64}$/i.test(revision))return {ok:false as const,error:json({error:'Invalid video.'},400)};
 const published=await getPublishedVideo(id);
 if(!published||published.source_hash!==revision)return {ok:false as const,error:json({error:'Published video unavailable.'},404)};
 return {ok:true as const,user,id,revision};
}
export async function GET(request:Request,context:Context){
 const auth=await access(request,context);if(!auth.ok)return auth.error;
 return json({study:await loadPublishedVideoStudy(auth.user.id,auth.id,auth.revision)});
}
export async function POST(request:Request,context:Context){
 const auth=await access(request,context);if(!auth.ok)return auth.error;
 try{
  const reader=request.body?.getReader();if(!reader)return json({error:'Invalid progress.'},400);
  const decoder=new TextDecoder();let size=0,body='';
  for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>20000){await reader.cancel();return json({error:'Progress too large.'},413);}body+=decoder.decode(part.value,{stream:true});}
  body+=decoder.decode();const study=validateWatchSnapshot(JSON.parse(body));if(!study)return json({error:'Invalid progress.'},400);
  return json({study:await savePublishedVideoStudy(auth.user.id,auth.id,auth.revision,study)});
 }catch{return json({error:'Progress could not be saved. Retry later.'},409);}
}
