import {optionalUser} from '@/lib/auth/server';
import {getPublishedVideo} from '@/lib/resources/published-videos';
import {getResourceR2Bucket} from '@/lib/resources/r2';
import {allowedHlsAsset,getVideoHls,hlsPrefix,validHlsIdentity} from '@/lib/resources/video-hls';
export const dynamic='force-dynamic';
export const runtime='nodejs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
const missing=()=>new Response(null,{status:404,headers});
export async function GET(_request:Request,{params}:{params:Promise<{id:string;revision:string;asset:string[]}>}){
 if(!await optionalUser())return new Response(null,{status:401,headers});
 const {id,revision,asset}=await params;
 if(!validHlsIdentity(id,revision))return missing();
 const video=await getPublishedVideo(id);
 if(!video||video.source_hash!==revision)return missing();
 const bucket=getResourceR2Bucket(),source=await bucket.head?.(video.source_key);
 if(!source||source.httpEtag!==video.source_etag)return missing();
 const d=await getVideoHls(video);
 if(!d||asset[0]!==d.generation||!allowedHlsAsset(asset.slice(1),d))return missing();
 const object=await bucket.get(hlsPrefix(id,revision)+'/'+asset.join('/'));
 if(!object)return missing();
 const type=asset.at(-1)?.endsWith('.m3u8')?'application/vnd.apple.mpegurl':asset.at(-1)==='poster.jpg'?'image/jpeg':'video/mp2t';
 return new Response(object.body,{headers:{...headers,'Content-Type':type,'Content-Length':String(object.size)}});
}
