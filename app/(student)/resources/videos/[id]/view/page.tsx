import {notFound} from 'next/navigation';
import {optionalUser} from '@/lib/auth/server';
import {LoginRequired} from '@/components/auth/login-required';
import {getVideoHls} from '@/lib/resources/video-hls';
import {getPublishedVideo,listRelatedPublishedVideos,getPublishedVideoLesson,listPublishedChapterSequence} from '@/lib/resources/published-videos';
import {PublishedVideoWatch} from '@/components/viewers/published-video-watch';
export const dynamic='force-dynamic';
export default async function WatchPage({params}:{params:Promise<{id:string}>}){
 const {id}=await params,user=await optionalUser();
 if(!user)return <LoginRequired next={'/resources/videos/'+encodeURIComponent(id)+'/view'} title="Sign in to watch this video"/>;
 const video=await getPublishedVideo(id);if(!video)notFound();
 const [related,lesson]=await Promise.all([listRelatedPublishedVideos(video),getPublishedVideoLesson(video)]);
 const sequence=await listPublishedChapterSequence(video,lesson);
 const source='/api/resources/'+encodeURIComponent(id)+'/access?preview=1&publication=1&revision='+encodeURIComponent(video.source_hash);
 const hls=await getVideoHls(video).catch(()=>null);
 const root=hls?'/api/resources/'+encodeURIComponent(id)+'/hls/'+encodeURIComponent(video.source_hash)+'/'+hls.generation+'/':undefined;
 return <PublishedVideoWatch key={user.id+':'+id+':'+video.source_hash} id={id} revision={video.source_hash} userId={user.id} title={video.title} author={video.owner_label} description={video.description} source={source} adaptiveSource={root?root+'master.m3u8':undefined} adaptiveHeights={hls?.renditions.map(r=>r.height)} poster={root?root+'poster.jpg':undefined} related={related} lesson={lesson} sequence={sequence}/>;
}

