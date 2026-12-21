import Link from 'next/link';
import {optionalUser} from '@/lib/auth/server';
import {LoginRequired} from '@/components/auth/login-required';
import {listPublishedVideos} from '@/lib/resources/published-videos';
import {viewerHref} from '@/lib/resources/preview-navigation';
import {Icon} from '@/components/ui/icon';
export const dynamic='force-dynamic';
export default async function VideosPage(){
 const user=await optionalUser();
 if(!user)return <LoginRequired next="/resources/videos" title="Sign in to watch published videos"/>;
 const videos=await listPublishedVideos();
 return <main className="ca-video-catalogue"><Link href="/resources"><Icon name="arrow" size={16}/> Academic materials</Link><h1>Videos</h1>{videos.length?<div className="ca-video-catalogue-grid">{videos.map(video=><Link key={video.id} href={viewerHref('/resources/videos/'+encodeURIComponent(video.id)+'/view','/resources/videos')} className="ca-video-catalogue-card"><div className="ca-video-catalogue-thumb"><Icon name="image" size={30}/></div><strong>{video.title}</strong><span>{video.owner_label}</span></Link>)}</div>:<p>No published videos yet.</p>}</main>;
}
