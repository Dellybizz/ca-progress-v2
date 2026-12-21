'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import type {VideoQuality} from '@/lib/resources/video-adaptive';
import {UniversalVideoViewer} from './universal-video-viewer';
import {ViewerCloseLink} from '@/components/resources/viewer-close-link';
import {Icon} from '@/components/ui/icon';
import {readVideoStudy as read,writeVideoStudy as write,emptyVideoStudy as empty,type VideoStudy as Study} from '@/lib/resources/video-study';
function timestamp(n:number){const t=Math.floor(n),s=String(t%60).padStart(2,'0'),m=Math.floor(t/60)%60;return t>=3600?Math.floor(t/3600)+':'+String(m).padStart(2,'0')+':'+s:m+':'+s;}
export function PublishedVideoWatch({id,revision,userId,title,description,author,source,adaptiveSource,poster}:{id:string;revision:string;userId:string;title:string;description:string|null;author:string;source:string;adaptiveSource?:string;poster?:string}){
 const key='ca:published-video:'+JSON.stringify([userId,id,revision]);
 const [quality,setQuality]=useState<VideoQuality|null>(null);
 const [theater,setTheater]=useState(false),[study,setStudy]=useState<Study>(empty),[available,setAvailable]=useState(false);
 const media=useRef<HTMLVideoElement|null>(null),cleanup=useRef<(()=>void)|null>(null);
 useEffect(()=>{const frame=requestAnimationFrame(()=>setStudy(read(key)));return ()=>cancelAnimationFrame(frame);},[key]);
 const onMedia=useCallback((video:HTMLVideoElement|null)=>{
  cleanup.current?.();cleanup.current=null;media.current=video;setAvailable(Boolean(video&&video.readyState>=1));
  if(!video)return;
  const markReady=()=>setAvailable(true);
  video.addEventListener('loadedmetadata',markReady);
  cleanup.current=()=>video.removeEventListener('loadedmetadata',markReady);
 },[]);
 function update(next:Study){write(key,next);setStudy(next);}
 function saveMoment(){const video=media.current;if(!video||video.readyState<1)return;const n=Math.floor(video.currentTime),previous=read(key);if(!previous.markers.includes(n))update({...previous,markers:[...previous.markers,n].sort((a,b)=>a-b).slice(0,100)});}
 function jump(n:number){const video=media.current;if(video&&video.readyState>=1&&Number.isFinite(video.duration))video.currentTime=Math.min(n,video.duration);}
 return <main className={'ca-watch-page'+(theater?' ca-watch-page--theater':'')}>
  <div className="ca-watch-main">
   <div className="ca-watch-player"><UniversalVideoViewer mode="published" source={source} adaptiveSource={adaptiveSource} poster={poster} onQuality={setQuality} title={title} resourceKey={id+':'+revision} exitHref="/resources/videos" resumeKey={key} onMedia={onMedia}/></div>
   <div className="ca-watch-title"><div><h1>{title}</h1><p>{author}</p></div><ViewerCloseLink fallback="/resources/videos" label="Close video"/></div>
   <div className="ca-watch-actions">{quality&&quality.levels.length>1&&<label>Quality <select aria-label="Video quality" value={quality.selected} onChange={event=>quality.choose(Number(event.target.value))}><option value={-1}>Auto{quality.active>=0&&quality.levels[quality.active]?' ('+quality.levels[quality.active].height+'p)':''}</option>{quality.levels.map(level=><option key={level.index} value={level.index}>{level.height}p</option>)}</select></label>}<button type="button" onClick={()=>setTheater(value=>!value)} aria-pressed={theater}><Icon name="expand" size={17}/>{theater?'Normal view':'Theatre view'}</button><button type="button" disabled={!available} onClick={saveMoment}><Icon name="plus" size={17}/>Save timestamp</button><button type="button" aria-pressed={study.completed} onClick={()=>{const previous=read(key);update({...previous,completed:!previous.completed});}}><Icon name="check" size={17}/>{study.completed?'Completed':'Mark complete'}</button></div>
   {description&&<div className="ca-watch-description">{description}</div>}
  </div>
  <aside className="ca-watch-study" aria-label="Study tools"><h2>Saved timestamps</h2>{study.markers.length?<ul>{study.markers.map(n=><li key={n}><button type="button" disabled={!available} onClick={()=>jump(n)}><Icon name="clock" size={16}/>{timestamp(n)}</button><button type="button" aria-label={'Remove '+timestamp(n)} onClick={()=>{const previous=read(key);update({...previous,markers:previous.markers.filter(x=>x!==n)});}}><Icon name="close" size={16}/></button></li>)}</ul>:<p>Save a timestamp to revisit an important part of the lesson.</p>}<small>Saved on this device</small></aside>
 </main>;
}
