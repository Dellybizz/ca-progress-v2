import Link from 'next/link';
import Image from 'next/image';
import type {Metadata} from 'next';
import {optionalUser} from '@/lib/auth/server';
import {LoginRequired} from '@/components/auth/login-required';
import {listPublishedVideoLibrary,listVideoLibraryFacets,listVideoLibrarySubjects,listPublishedVideoPlaylists,type VideoLibraryCard,type VideoPlaylist} from '@/lib/resources/published-videos';
import {viewerHref} from '@/lib/resources/preview-navigation';
import {videoCatalogueHref,normalizeVideoLibraryFilters,normalizeVideoSearch,type VideoLibraryFilters} from '@/lib/resources/video-catalogue';
import {Icon} from '@/components/ui/icon';
import {VideoCatalogueSearch} from '@/components/resources/video-catalogue-search';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Video library | CA Progress'};
type Params=Record<string,string|string[]|undefined>;
const modes=[['browse','Browse'],['continue','Continue watching'],['playlists','Chapter playlists'],['history','Watch history']] as const;
const time=(n:number)=>{const s=Math.floor(n%60),m=Math.floor(n/60)%60,h=Math.floor(n/3600);return h?h+':'+String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'):m+':'+String(s).padStart(2,'0');};
function Cover({video}:{video:VideoLibraryCard}){
 const subject=video.subject_title??'CA Progress';
 const theme=['sage','blue','sand','violet'][Array.from(video.subject_id??'cp').reduce((sum,char)=>sum+char.charCodeAt(0),0)%4];
 const percent=video.duration_seconds&&video.watched_seconds?Math.min(100,Math.floor(video.watched_seconds/video.duration_seconds*100)):0;
 return <div className={'ca-video-library-cover theme-'+theme}>
  <div className="ca-video-cover-art"><Icon name="book" size={54}/><span>{subject}</span></div>
  {video.has_thumbnail===1&&<Image src={'/api/resources/'+encodeURIComponent(video.id)+'/preview?revision='+encodeURIComponent(video.source_hash)} alt="" unoptimized fill sizes="(max-width: 680px) 100vw, (max-width: 1020px) 50vw, 320px"/>}
  <span className="ca-video-cover-play" aria-hidden="true"/>
  {video.duration_seconds&&video.duration_seconds>0&&<span className="ca-video-duration">{time(video.duration_seconds)}</span>}
  {percent>0&&<div className="ca-video-card-progress" role="progressbar" aria-label="Watched portion" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{width:percent+'%'}}/></div>}
 </div>;
}
function VideoCard({video,origin}:{video:VideoLibraryCard;origin:string}){
 const percent=video.duration_seconds&&video.watched_seconds?Math.min(100,Math.floor(video.watched_seconds/video.duration_seconds*100)):0;
 return <Link prefetch={false} className="ca-video-library-card" href={viewerHref('/resources/videos/'+encodeURIComponent(video.id)+'/view',origin)}>
  <Cover video={video}/>
  <div className="ca-video-card-info"><div className="ca-video-creator-avatar" aria-hidden="true">{(video.owner_label||'CA').trim().slice(0,2).toUpperCase()}</div><div className="ca-video-card-text">
  <h3>{video.title}</h3><p>{video.owner_label}</p>
  <p className="ca-video-card-subject">{[video.level_title,video.subject_title,video.chapter_title].filter(Boolean).join(' · ')||'General'}</p>
  {(percent>0||video.chapter_count>0||video.has_captions>0)&&<div className="ca-video-card-meta">{percent>0&&<span>{percent}% watched</span>}{video.chapter_count>0&&<span>{video.chapter_count} chapters</span>}{video.has_captions>0&&<span aria-label="Subtitles available">CC</span>}</div>}
  </div></div>
 </Link>;
}
function PlaylistCard({playlist,origin}:{playlist:VideoPlaylist;origin:string}){return <Link prefetch={false} href={viewerHref('/resources/videos/'+encodeURIComponent(playlist.id)+'/view',origin)} className="ca-video-library-card ca-video-playlist-card"><div className="ca-video-playlist-cover"><Icon name="layers" size={42}/><span>{playlist.video_count} {playlist.video_count===1?'lecture':'lectures'}</span><span className="ca-video-cover-play"/></div><div className="ca-video-card-text"><h3>{playlist.title}</h3><p>{[playlist.level_title,playlist.subject_title].filter(Boolean).join(' · ')}</p><span>Start playlist</span></div></Link>;}
const emptyLabels={browse:'No videos match these filters.',continue:'You have no unfinished lectures.',history:'Your watched lectures will appear here.',playlists:'No chapter playlists are available for these filters.'};
export default async function VideosPage({searchParams}:{searchParams:Promise<Params>}){
 const user=await optionalUser();
 if(!user)return <LoginRequired next="/resources/videos" title="Sign in to watch published videos"/>;
 const params=await searchParams,filters=normalizeVideoLibraryFilters(params),q=normalizeVideoSearch(params.q);
 const [facets,subjects,listing,playlists]=await Promise.all([listVideoLibraryFacets(),listVideoLibrarySubjects(),filters.mode!=='playlists'?listPublishedVideoLibrary(user.id,filters,q,params.after):Promise.resolve(null),filters.mode==='playlists'?listPublishedVideoPlaylists(filters,q):Promise.resolve([])]);
 const origin=videoCatalogueHref(q,listing?.after?listing.after.published_at+'|'+listing.after.id:undefined,filters);
 const plainBrowse=filters.mode==='browse'&&!q&&!filters.course&&!filters.subject&&!filters.chapter&&!listing?.after;
 const continuing=plainBrowse?(await listPublishedVideoLibrary(user.id,{...filters,mode:'continue'},'',undefined)).videos.slice(0,3):[];
 const selected=modes.find(([mode])=>mode===filters.mode)?.[1]??'Browse';
 const rows=listing?.videos??[];
 return <main className="ca-video-catalogue ca-video-library">
  <header className="ca-video-library-header"><div><h1>Video library</h1><p>Lectures and chapter-wise learning</p></div><Link href="/resources" className="ca-video-materials-link"><Icon name="book" size={17}/> Academic materials <Icon name="chevron" size={15}/></Link></header>
  <nav className="ca-video-library-tabs" aria-label="Video library">{modes.map(([mode,label])=><Link key={mode} aria-current={filters.mode===mode?'page':undefined} href={videoCatalogueHref(q,undefined,{...filters,mode})}>{label}</Link>)}</nav>
  <VideoCatalogueSearch key={origin} initialQuery={q} filters={filters} facets={facets} subjects={subjects}/>
  {continuing.length>0&&<section className="ca-video-library-shelf"><div className="ca-video-catalogue-heading"><h2>Continue watching</h2><Link href={videoCatalogueHref('',undefined,{...filters,mode:'continue'})}>View all <Icon name="chevron" size={14}/></Link></div><div className="ca-video-library-grid">{continuing.map(video=><VideoCard key={video.id} video={video} origin={origin}/>)}</div></section>}
  <section className="ca-video-library-shelf" aria-label={selected}><div className="ca-video-catalogue-heading"><h2>{q?'Search results':filters.mode==='browse'?'Latest videos':selected}</h2>{(rows.length>0||playlists.length>0)&&<small>{filters.mode==='playlists'?playlists.length+' playlists':rows.length+' videos'+(listing?.next?' on this page':'')}</small>}</div>
  {filters.mode==='playlists'&&playlists.length>0?<div className="ca-video-library-grid">{playlists.map(playlist=><PlaylistCard playlist={playlist} key={playlist.chapter_id+':'+playlist.subject_id} origin={origin}/>)}</div>:rows.length>0?<div className="ca-video-library-grid">{rows.map(video=><VideoCard video={video} origin={origin} key={video.id}/>)}</div>:<div className="ca-video-library-empty"><div><Icon name={filters.mode==='playlists'?'layers':filters.mode==='history'||filters.mode==='continue'?'clock':'search'} size={28}/></div><strong>{plainBrowse?'No lectures published yet':emptyLabels[filters.mode]}</strong><p>{plainBrowse?'Published lectures will appear here.':filters.mode==='playlists'?'Chapter playlists appear when lessons are assigned and ordered.':'Try browsing all published videos.'}</p>{!plainBrowse&&<Link href="/resources/videos">Browse all videos</Link>}</div>}
  {listing&&(listing.after||listing.next)&&<nav className="ca-video-catalogue-pagination" aria-label="Video catalogue pages">{listing.after&&<Link href={videoCatalogueHref(q,undefined,filters)}>First page</Link>}{listing.next&&<Link href={videoCatalogueHref(q,listing.next,filters)}>More videos <Icon name="chevron" size={16}/></Link>}</nav>}
  </section>
 </main>;
}
