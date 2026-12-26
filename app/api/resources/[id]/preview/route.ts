import {isFileOwner} from '@/lib/resources/viewer-permissions';
import {LARGE_PREVIEW_UNAVAILABLE} from '@/lib/resources/source-inspection';
import {nativeCorsHeaders,nativeOptions} from '@/lib/auth/native-cors';
import {NextResponse} from 'next/server';
import {optionalUser} from '@/lib/auth/server';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {invokeResourceProcessing} from '@/lib/resources/processing-service';
import {authorizedPreview,recoverImagePreview,ownedRasterPreview} from '@/lib/resources/preview-access';
import {getFileVideoHls} from '@/lib/resources/file-hls';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {boundedBytes,inspectImage} from '@/lib/resources/inspection';
export const dynamic='force-dynamic';export const runtime='nodejs';
export const OPTIONS=(request:Request)=>nativeOptions(request);
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'Cross-Origin-Resource-Policy':'same-origin'};
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await optionalUser();if(!user)return NextResponse.json({error:'Authentication required.'},{status:401,headers});
 const {id}=await params;
 const query=new URL(request.url).searchParams;
 if(query.get('thumbnailOnly')==='1'){
  const revision=query.get('revision');
  if(!revision||!/^[a-f0-9]{64}$/.test(revision))return new Response(null,{status:404,headers});
  const allowed=await authorizedPreview(user.id,id);
  const inspection=allowed?.inspection;
  if(!allowed?.sourceMime.startsWith('image/')||inspection?.state!=='ready'||inspection.content_sha256!==revision||!inspection.thumbnail_key)return new Response(null,{status:404,headers});
  const object=await getResourceR2Bucket().get(inspection.thumbnail_key);
  if(!object)return new Response(null,{status:404,headers});
  if(object.size>512*1024){await object.body.cancel();return new Response(null,{status:404,headers});}
  return new Response(object.body,{headers:{...headers,'Content-Type':inspection.thumbnail_mime??'image/png','Content-Length':String(object.size)}});
 }
 const allowed=await recoverImagePreview(user.id,id,invokeResourceProcessing);if(!allowed)return NextResponse.json({error:'File not found.'},{status:404,headers});
 const inspection=allowed.inspection;const revision=new URL(request.url).searchParams.get('revision');if(revision&&revision!==inspection?.content_sha256)return new Response(null,{status:404,headers});if(new URL(request.url).searchParams.get('text')==='1'){const streaming=await getFileVideoHls(allowed).catch(()=>null);return NextResponse.json({stream:streaming?{generation:streaming.descriptor.generation,heights:streaming.descriptor.renditions.map(r=>r.height)}:undefined,canManage:isFileOwner(allowed.row.owner_user_id,user.id),revision:inspection?.content_sha256||undefined,mimeType:allowed.sourceMime,sourceBytes:allowed.sourceSize,state:inspection?.state??'unavailable',hasThumbnail:Boolean(inspection?.thumbnail_key),thumbnailQuality:inspection?.thumbnail_key?.endsWith('/image-768.png')?'high':'standard',sourceHash:allowed.row.owner_user_id===user.id?inspection?.content_sha256:undefined,downloadOnly:inspection?.last_error===LARGE_PREVIEW_UNAVAILABLE&&!((allowed.sourceMime==='application/pdf'&&allowed.sourceSize<=50*1024*1024)||['video/mp4','video/webm'].includes(allowed.sourceMime)),text:['ready','unsupported'].includes(inspection?.state??'')?inspection?.text_content??'':'',message:inspection?.state==='unsupported'?(inspection.last_error===LARGE_PREVIEW_UNAVAILABLE?LARGE_PREVIEW_UNAVAILABLE:'A visual preview is unavailable for this file.'):inspection?.state==='quarantined'?'This file did not pass inspection.':undefined},{headers});}
 if(!inspection||inspection.state!=='ready')return new Response(null,{status:404,headers});if(!inspection.thumbnail_key||new URL(request.url).searchParams.get('source')==='1'){const fallback=await ownedRasterPreview(user.id,allowed);return fallback?new Response(fallback.object.body,{headers:{...headers,'Content-Type':fallback.mime,'Content-Length':String(fallback.object.size)}}):new Response(null,{status:404,headers});}const object=await getResourceR2Bucket().get(inspection.thumbnail_key);if(!object)return new Response(null,{status:404,headers});return new Response(object.body,{headers:{...headers,'Content-Type':inspection.thumbnail_mime??'image/png','Content-Length':String(object.size)}});
}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await optionalUser();if(!user)return NextResponse.json({error:'Authentication required.'},{status:401,headers});const responseHeaders={...headers,...nativeCorsHeaders(request)};const {id}=await params;const allowed=await authorizedPreview(user.id,id);if(!allowed||allowed.row.owner_user_id!==user.id||!allowed.inspection||!['queued','processing','ready'].includes(allowed.inspection.state))return NextResponse.json({error:'File not found or preview unavailable.'},{status:404,headers});
 if(request.headers.get('X-Source-SHA256')!==allowed.inspection.content_sha256)return NextResponse.json({error:'Preview source changed.'},{status:409,headers});
 if(!['image/png','application/json'].includes(request.headers.get('Content-Type')??'')||!request.body)return NextResponse.json({error:'A PNG thumbnail is required.'},{status:400,headers});
 try{let bytes:Uint8Array;if(request.headers.get('Content-Type')==='application/json'){const payload=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,250000))) as {base64?:string};if(typeof payload.base64!=='string'||!/^[A-Za-z0-9+/]*={0,2}$/.test(payload.base64))throw Error('Invalid thumbnail encoding.');bytes=Uint8Array.from(atob(payload.base64),c=>c.charCodeAt(0));if(bytes.length>180000)throw Error('Thumbnail exceeds its byte limit.');}else bytes=await boundedBytes(request.body,180000);const size=inspectImage(bytes,'png');if(size.width>768||size.height>768)throw Error('Thumbnail dimensions exceed the limit.');
  const key=`derivatives/${user.id}/${allowed.sourceId}/${allowed.inspection.content_sha256}/image-768.png`;await getResourceR2Bucket().put(key,bytes,{httpMetadata:{contentType:'image/png'},customMetadata:{owner:user.id}});
  await getHotD1Database().prepare("UPDATE resource_inspections SET thumbnail_key=?1,thumbnail_mime='image/png',thumbnail_bytes=?2,updated_at=CURRENT_TIMESTAMP WHERE resource_id=?3 AND content_sha256=?4 AND state IN ('queued','processing','ready')").bind(key,bytes.length,allowed.sourceId,allowed.inspection.content_sha256).run();return NextResponse.json({saved:true},{headers:responseHeaders});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:'Thumbnail failed.'},{status:400,headers});}
}
