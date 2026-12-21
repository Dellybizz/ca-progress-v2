import {optionalUser} from '@/lib/auth/server';
import {getPublishedVideo,getPublishedVideoLesson} from '@/lib/resources/published-videos';
import {makeCaptionFile} from '@/lib/resources/video-lesson';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin'};
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await optionalUser();if(!user)return new Response(null,{status:401,headers});
 const {id}=await params,query=new URL(request.url).searchParams;
 const video=await getPublishedVideo(id);
 if(!video||query.get('revision')!==video.source_hash)return new Response(null,{status:404,headers});
 const lesson=await getPublishedVideoLesson(video),track=lesson.tracks.find(t=>t.language===query.get('language'));
 if(!track)return new Response(null,{status:404,headers});
 return new Response(makeCaptionFile(track.cues),{headers:{...headers,'Content-Type':'text/vtt; charset=utf-8'}});
}
