"use client";
/* eslint-disable @next/next/no-img-element */
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {captureZoomAnchor,restoreZoomAnchor,type ZoomAnchor} from './zoom-anchor';
import {Icon} from '@/components/ui/icon';
import {mediaKind} from '@/lib/resources/media-kind';
import {PdfPreview} from './pdf-preview';
export function MediaSurface({source,mimeType,title,canManage=false}:{source:string;mimeType:string;title:string;canManage?:boolean}){return <Media key={source} source={source} mimeType={mimeType} title={title} canManage={canManage}/>;}
function Media({source,mimeType,title,canManage=false}:{source:string;mimeType:string;title:string;canManage?:boolean}){
 const video=useRef<HTMLVideoElement>(null);
 useEffect(()=>{const mountedVideo=video.current;const pause=()=>{const element=video.current;if(element&&(document.visibilityState!=='visible'||element.closest('.native-tab-view[hidden]')))element.pause();};document.addEventListener('visibilitychange',pause);window.addEventListener('ca-tab-visible',pause);return()=>{document.removeEventListener('visibilitychange',pause);window.removeEventListener('ca-tab-visible',pause);mountedVideo?.pause();};},[]);
 const kind=mediaKind(mimeType),[loaded,setLoaded]=useState(false),[error,setError]=useState(''),[zoom,setZoom]=useState(1),[fitPhoto,setFitPhoto]=useState(true);
 const photo=useRef<HTMLDivElement>(null);
 const zoomAnchor=useRef<ZoomAnchor|null>(null);
 useLayoutEffect(()=>{
  const anchor=zoomAnchor.current;zoomAnchor.current=null;
  if(anchor&&photo.current)restoreZoomAnchor(photo.current,anchor);
 },[zoom,fitPhoto]);
 useEffect(()=>{
  const target=photo.current;if(!target)return;
  function pinch(event:WheelEvent){
   if(!event.ctrlKey||!event.cancelable||!event.deltaY)return;
   event.preventDefault();
   zoomAnchor.current=captureZoomAnchor(target!.querySelector('img'),event.clientX,event.clientY);
   setFitPhoto(false);
   const units=event.deltaMode===1?16:event.deltaMode===2?target!.clientHeight:1;
   setZoom(value=>Math.max(.5,Math.min(4,value*Math.exp(-Math.max(-100,Math.min(100,event.deltaY*units))*.01))));
  }
  target.addEventListener('wheel',pinch,{passive:false});
  return()=>target.removeEventListener('wheel',pinch);
 },[kind]);
 if(kind==='pdf')return <PdfPreview source={source} canManage={canManage} title={title}/>;
 return <div>{error?<p role="alert">{error}{canManage?' Download the original to open it in another app.':''}</p>:null}{!loaded&&!error?<p role="status">{kind==='video'?'Loading video…':'Loading photo…'}</p>:null}
 {kind==='image'?<><nav className="ca-photo-controls" aria-label="Photo zoom"><button type="button" onClick={()=>{setFitPhoto(false);setZoom(value=>Math.max(0.5,value-0.25));}} aria-label="Zoom out" title="Zoom out" disabled={zoom<=0.5}>−</button><span>{Math.round(zoom*100)}%</span><button type="button" onClick={()=>{setFitPhoto(false);setZoom(value=>Math.min(4,value+0.25));}} aria-label="Zoom in" title="Zoom in" disabled={zoom>=4}><Icon name="plus" size={16}/></button><button type="button" onClick={()=>{setFitPhoto(true);setZoom(1);}}>Fit photo</button></nav><div ref={photo} style={{overflow:'auto',maxHeight:'75dvh'}}><img src={source} alt={title} onLoad={()=>setLoaded(true)} onError={()=>setError('This photo could not be decoded.')} style={{display:error?'none':'block',width:fitPhoto?'auto':`${zoom*100}%`,maxWidth:fitPhoto?'100%':'none',maxHeight:fitPhoto?'65dvh':undefined,height:'auto',objectFit:'contain',margin:'auto'}}/></div></>:null}
 {kind==='video'?<video ref={video} src={source} aria-label={title} controls controlsList={canManage?undefined:'nodownload noremoteplayback'} playsInline preload="metadata" onLoadedMetadata={()=>setLoaded(true)} onError={()=>setError('This video could not play. Its format or codec may be unsupported on this device.')} style={{display:error?'none':'block',width:'100%',maxHeight:'75dvh',background:'#111'}}/>:null}</div>;
}
