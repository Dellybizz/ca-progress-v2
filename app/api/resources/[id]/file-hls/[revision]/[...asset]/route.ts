import {optionalUser} from '@/lib/auth/server';
import {authorizedPreview} from '@/lib/resources/preview-access';
import {getFileVideoHls} from '@/lib/resources/file-hls';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {allowedHlsAsset,hlsPrefix,validHlsIdentity} from '@/lib/resources/video-hls';
import {touchStorageFile} from '@/lib/billing/storage-cleanup.mjs';
import {getD1RuntimeDatabase} from '@/lib/data/d1/client';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const missing=()=>new Response(null,{status:404,headers});
export async function GET(_request:Request,{params}:{params:Promise<{id:string;revision:string;asset:string[]}>}){
 const user=await optionalUser();if(!user)return new Response(null,{status:401,headers});
 const {id,revision,asset}=await params;
 if(!validHlsIdentity(id,revision))return missing();
 // authorizedPreview rechecks ownership/shared approval, trash, active version,
 // source inspection and its current R2 ETag instead of trusting a prior URL.
 const allowed=await authorizedPreview(user.id,id);
 if(!allowed||allowed.inspection?.content_sha256!==revision)return missing();
 const stream=await getFileVideoHls(allowed);
 if(!stream||stream.revision!==revision||asset[0]!==stream.descriptor.generation||!allowedHlsAsset(asset.slice(1),stream.descriptor))return missing();
 const db=getD1RuntimeDatabase();
 if(!await touchStorageFile(db,'resource',id,user.id))return missing();
 if(stream.sourceId!==id&&!await touchStorageFile(db,'resource',stream.sourceId,user.id))return missing();
 const object=await getResourceR2Bucket().get(hlsPrefix(stream.sourceId,revision)+'/'+asset.join('/'));
 if(!object)return missing();
 const type=asset.at(-1)?.endsWith('.m3u8')?'application/vnd.apple.mpegurl':asset.at(-1)==='poster.jpg'?'image/jpeg':'video/mp2t';
 return new Response(object.body,{headers:{...headers,'Content-Type':type,'Content-Length':String(object.size)}});
}
