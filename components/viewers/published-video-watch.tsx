'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {VideoQuality} from '@/lib/resources/video-adaptive';
import {UniversalVideoViewer} from './universal-video-viewer';
import {ViewerCloseLink} from '@/components/resources/viewer-close-link';
import {viewerHref} from '@/lib/resources/preview-navigation';
import {Icon} from '@/components/ui/icon';
import {readVideoStudy as read,writeVideoStudy as write,emptyVideoStudy as empty,type VideoStudy as Study,VIDEO_STUDY_EVENT} from '@/lib/resources/video-study';
import {EMPTY_VIDEO_LESSON,type VideoLesson} from '@/lib/resources/video-lesson';
import {VideoLessonTools} from './video-lesson-tools';
import {watchSeconds} from '@/lib/resources/video-coverage';
function timestamp(n:number){const t=Math.floor(n),s=String(t%60).padStart(2,'0'),m=Math.floor(t/60)%60;return t>=3600?Math.floor(t/3600)+':'+String(m).padStart(2,'0')+':'+s:m+':'+s;}
export function PublishedVideoWatch({id,revision,userId,title,description,author,source,adaptiveSource,adaptiveHeights,poster,related=[],lesson=EMPTY_VIDEO_LESSON,sequence=[]}:{id:string;revision:string;userId:string;title:string;description:string|null;author:string;source:string;adaptiveSource?:string;adaptiveHeights?:number[];poster?:string;related?:{id:string;title:string;author:string}[];lesson?:VideoLesson;sequence?:{id:string;title:string;sequence_order:number}[]}){
 const key='ca:published-video:'+JSON.stringify([userId,id,revision]);
 const [quality,setQuality]=useState<VideoQuality|null>(null);
 const [theater,setTheater]=useState(false),[study,setStudy]=useState<Study>(empty),[available,setAvailable]=useState(false);
 const media=useRef<HTMLVideoElement|null>(null),cleanup=useRef<(()=>void)|null>(null);
 useEffect(()=>{const refresh=()=>setStudy(read(key));const frame=requestAnimationFrame(refresh);const changed=(event:Event)=>{if((event as CustomEvent).detail===key)refresh();};window.addEventListener(VIDEO_STUDY_EVENT,changed);return ()=>{cancelAnimationFrame(frame);window.removeEventListener(VIDEO_STUDY_EVENT,changed);};},[key]);
 const onMedia=useCallback((video:HTMLVideoElement|null)=>{
  cleanup.current?.();cleanup.current=null;media.current=video;setAvailable(Boolean(video&&video.readyState>=1));
  if(!video)return;
  // Tracks live on the persistent media element, so they survive minimization.
  const existing=Array.from(video.querySelectorAll<HTMLTrackElement>('track[data-ca-published-caption]'));
  for(const track of existing)if(!lesson.tracks.some(t=>t.language===track.srclang))track.remove();
  for(const caption of lesson.tracks){
   const src='/api/resources/'+encodeURIComponent(id)+'/captions?revision='+encodeURIComponent(revision)+'&language='+encodeURIComponent(caption.language);
   const prior=existing.find(t=>t.srclang===caption.language);if(prior){prior.label=caption.label;continue;}
   const track=document.createElement('track');track.kind='captions';track.srclang=caption.language;track.label=caption.label;track.src=src;track.dataset.caPublishedCaption='';video.append(track);
  }
  const markReady=()=>setAvailable(true);
  video.addEventListener('loadedmetadata',markReady);
  cleanup.current=()=>video.removeEventListener('loadedmetadata',markReady);
 },[id,revision,lesson.tracks]);
 function update(next:Study){write(key,next);setStudy(next);}
 function saveMoment(){const video=media.current;if(!video||video.readyState<1)return;const n=Math.floor(video.currentTime),previous=read(key);if(!previous.markers.includes(n))update({...previous,markers:[...previous.markers,n].sort((a,b)=>a-b).slice(0,100)});}
 function jump(n:number){const video=media.current;if(video&&video.readyState>=1&&Number.isFinite(video.duration))video.currentTime=Math.min(n,video.duration);}
 const sequenceIndex=sequence.findIndex(item=>item.id===id);
 const watched=study.snapshot?Math.min(100,Math.floor(watchSeconds(study.snapshot.ranges)/study.snapshot.duration*100)):0;
 return <main className={'ca-watch-page'+(theater?' ca-watch-page--theater':'')}>
  <div className="ca-watch-main">
   <div className="ca-watch-player"><UniversalVideoViewer mode="published" source={source} adaptiveSource={adaptiveSource} adaptiveHeights={adaptiveHeights} poster={poster} onQuality={setQuality} title={title} resourceKey={id+':'+revision} exitHref="/resources/videos" resumeKey={key} onMedia={onMedia}/></div>
   <div className="ca-watch-title"><div><h1>{title}</h1><p>{author}</p></div><ViewerCloseLink fallback="/resources/videos" label="Close video"/></div>
   <div className="ca-watch-actions">{quality&&quality.levels.length>1&&<label>Quality <select aria-label="Video quality" value={quality.selected} disabled={quality.pending} onChange={event=>quality.choose(Number(event.target.value))}><option value={-1}>Auto{quality.active>=0&&quality.levels[quality.active]?' ('+quality.levels[quality.active].height+'p)':''}</option>{quality.levels.map(level=><option key={level.index} value={level.index}>{level.height}p</option>)}</select></label>}<button type="button" onClick={()=>setTheater(value=>!value)} aria-pressed={theater}><Icon name="expand" size={17}/>{theater?'Normal view':'Theatre view'}</button><button type="button" disabled={!available} onClick={saveMoment}><Icon name="plus" size={17}/>Save timestamp</button><button type="button" aria-pressed={study.completed} onClick={()=>{const previous=read(key);update({...previous,completed:!previous.completed});}}><Icon name="check" size={17}/>{study.completed?'Completed':'Mark complete'}</button></div>
   {description&&<div className="ca-watch-description">{description}</div>}
   <VideoLessonTools lesson={lesson} available={available} jump={jump}/>
  </div>
  <aside className="ca-watch-study" aria-label="Study tools">{sequenceIndex>=0&&<section className="ca-watch-sequence"><h2>Chapter lessons</h2><div className="ca-watch-sequence-navigation">{sequenceIndex>0&&<Link href={viewerHref('/resources/videos/'+encodeURIComponent(sequence[sequenceIndex-1].id)+'/view','/resources/videos')}>Previous</Link>}{sequenceIndex+1<sequence.length&&<Link href={viewerHref('/resources/videos/'+encodeURIComponent(sequence[sequenceIndex+1].id)+'/view','/resources/videos')}>Next lesson</Link>}</div><ol>{sequence.map(item=><li key={item.id}><Link aria-current={item.id===id?'page':undefined} href={viewerHref('/resources/videos/'+encodeURIComponent(item.id)+'/view','/resources/videos')}><span>{item.sequence_order}</span>{item.title}</Link></li>)}</ol></section>}<section className="ca-watch-coverage"><h2>Lecture progress</h2><div className="ca-watch-coverage-label"><strong>{watched}% watched</strong><span>{study.snapshot?timestamp(watchSeconds(study.snapshot.ranges))+" / "+timestamp(study.snapshot.duration):"Not started"}</span></div><progress max={100} value={watched} aria-label="Watched portion"/><small>Rewatching and skipping do not increase unique coverage.</small></section><h2>Saved timestamps</h2>{study.markers.length?<ul>{study.markers.map(n=><li key={n}><button type="button" disabled={!available} onClick={()=>jump(n)}><Icon name="clock" size={16}/>{timestamp(n)}</button><button type="button" aria-label={'Remove '+timestamp(n)} onClick={()=>{const previous=read(key);update({...previous,markers:previous.markers.filter(x=>x!==n)});}}><Icon name="close" size={16}/></button></li>)}</ul>:<p>Save a timestamp to revisit an important part of the lesson.</p>}<small>Saved on this device</small>{related.length>0&&<section className="ca-watch-related"><h2>Related lessons</h2>{related.map(item=><Link key={item.id} href={viewerHref('/resources/videos/'+encodeURIComponent(item.id)+'/view','/resources/videos')}><span className="ca-watch-related-cover" aria-hidden="true"><span className="ca-video-cover-play"/></span><span><strong>{item.title}</strong><small>{item.author}</small></span></Link>)}</section>}</aside>
 </main>;
}

