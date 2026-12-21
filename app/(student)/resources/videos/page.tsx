import Link from 'next/link';
import {optionalUser} from '@/lib/auth/server';
import {LoginRequired} from '@/components/auth/login-required';
import {listPublishedVideos,listContinueWatching} from '@/lib/resources/published-videos';
import {viewerHref} from '@/lib/resources/preview-navigation';
import {videoCatalogueHref} from '@/lib/resources/video-catalogue';
import {Icon} from '@/components/ui/icon';
import {VideoCatalogueSearch} from '@/components/resources/video-catalogue-search';
export const dynamic='force-dynamic';
type Params={q?:string|string[];after?:string|string[]};
export default async function VideosPage({searchParams}:{searchParams:Promise<Params>}){
 const user=await optionalUser();
 if(!user)return <LoginRequired next="/resources/videos" title="Sign in to watch published videos"/>;
 const params=await searchParams;
 const {videos,q,after,next}=await listPublishedVideos(params.q,params.after);
 const continuing=!q&&!after?await listContinueWatching(user.id):[];
 const origin=videoCatalogueHref(q,after?after.published_at+'|'+after.id:undefined);
 return <main className="ca-video-catalogue">
  <Link href="/resources"><Icon name="arrow" size={16}/> Academic materials</Link>
  <header className="ca-video-catalogue-header"><h1>Videos</h1><VideoCatalogueSearch key={q} initialQuery={q}/></header>
  {continuing.length>0&&<section className="ca-video-continue"><h2>Continue watching</h2><div className="ca-video-catalogue-grid">{continuing.map(video=><Link key={video.id} href={viewerHref('/resources/videos/'+encodeURIComponent(video.id)+'/view',origin)} className="ca-video-catalogue-card"><div className="ca-video-catalogue-thumb" aria-hidden="true"><span className="ca-video-cover-play"/></div><strong>{video.title}</strong><span>{Math.min(100,Math.floor(video.watched_seconds/video.duration_seconds*100))}% watched</span><progress value={Math.min(video.duration_seconds,video.watched_seconds)} max={video.duration_seconds} aria-label="Watched portion"/></Link>)}</div></section>}
  <div className="ca-video-catalogue-heading"><h2>{q?'Search results':'Latest videos'}</h2>{q?<Link href="/resources/videos">Clear search</Link>:null}</div>
  {videos.length?<div className="ca-video-catalogue-grid">{videos.map(video=><Link key={video.id} href={viewerHref('/resources/videos/'+encodeURIComponent(video.id)+'/view',origin)} className="ca-video-catalogue-card"><div className="ca-video-catalogue-thumb" aria-hidden="true"><span className="ca-video-cover-play"/></div><strong>{video.title}</strong><span>{video.owner_label}</span>{video.description&&<p>{video.description}</p>}</Link>)}</div>:<div className="ca-video-catalogue-empty"><Icon name="search" size={24}/><p>{q?'No videos match your search.':after?'No more published videos.':'No published videos yet.'}</p>{(q||after)&&<Link href="/resources/videos">Browse all videos</Link>}</div>}
  {(after||next)&&<nav className="ca-video-catalogue-pagination" aria-label="Video catalogue pages">{after&&<Link href={videoCatalogueHref(q)}>First page</Link>}{next&&<Link href={videoCatalogueHref(q,next)}>More videos <Icon name="chevron" size={16}/></Link>}</nav>}
 </main>;
}
