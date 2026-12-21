'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {isVideoInPictureInPicture} from '@/lib/resources/video-presentation';

type VideoProps={source:string;title:string;filename?:string;canManage?:boolean;close?:ReactNode;ownerActions?:ReactNode;sourceError?:string;onSourceRetry?:()=>void;sourceRecovery?:ReactNode};
const moduleUrl='/viewers/video/10.10.0-cp2/player.js';
let playerModule:Promise<unknown>|undefined;
function loadPlayer(){
 return playerModule??=import(/* webpackIgnore: true */ moduleUrl).catch(error=>{playerModule=undefined;throw error;});
}
export function FullscreenVideoPreview(props:VideoProps){
 return <section className="mobile-resource-viewer mobile-resource-viewer--fullscreen ca-video-fullscreen" aria-label={'Viewing '+props.title}>
  <UniversalVideoViewer {...props}/>
 </section>;
}
export function UniversalVideoViewer(props:VideoProps){
 return <Video key={JSON.stringify([props.source,props.canManage===true])} {...props}/>;
}
function Video({source,title,filename,canManage=false,close,ownerActions,sourceError,onSourceRetry,sourceRecovery}:VideoProps){
 const host=useRef<HTMLDivElement>(null);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 useEffect(()=>{
  const container=host.current;
  if(!container||!source||sourceError)return;
  let active=true,player:HTMLElement|undefined,video:HTMLVideoElement|undefined;
  const pause=()=>{
   if(!video)return;
   if(isVideoInPictureInPicture(video,document))return;
   if(document.visibilityState!=='visible'||container.closest('.native-tab-view[hidden]'))video.pause();
  };
  const syncPictureInPicture=()=>{if(!video)return;container.dataset.pictureInPicture=String(isVideoInPictureInPicture(video,document));pause();};
  const timer=window.setTimeout(()=>{if(active)setError('The video player could not start.');},30000);
  const stopNativeMenu=(event:Event)=>{event.preventDefault();};
  const onError=()=>{if(active){window.clearTimeout(timer);setError('This video could not play. Its format or codec may be unsupported on this device.');}};
  const onMetadata=()=>{if(active){window.clearTimeout(timer);setReady(true);setError('');}};
  void(async()=>{
   await loadPlayer();
   await Promise.all([customElements.whenDefined('video-player'),customElements.whenDefined('video-skin')]);
   if(!active)return;
   player=document.createElement('video-player');
   const skin=document.createElement('video-skin');
   video=document.createElement('video');
   video.setAttribute('aria-label',title);
   video.playsInline=true;
   video.preload='metadata';
   video.disableRemotePlayback=true;
   video.setAttribute('controlslist','nodownload noremoteplayback');
   if(!canManage)video.addEventListener('contextmenu',stopNativeMenu);
   video.addEventListener('error',onError);
   video.addEventListener('loadedmetadata',onMetadata);
   video.addEventListener('enterpictureinpicture',syncPictureInPicture);
   video.addEventListener('leavepictureinpicture',syncPictureInPicture);
   video.addEventListener('webkitpresentationmodechanged',syncPictureInPicture);
   skin.append(video);player.append(skin);container.replaceChildren(player);
   // Source is the existing authorized inline stream or an owned offline blob.
   video.src=source;
   document.addEventListener('visibilitychange',pause);
   window.addEventListener('ca-tab-visible',pause);
   syncPictureInPicture();
  })().catch(()=>{if(active){window.clearTimeout(timer);setError('The video player could not start.');}});
  return()=>{
   active=false;window.clearTimeout(timer);
   document.removeEventListener('visibilitychange',pause);
   window.removeEventListener('ca-tab-visible',pause);
   if(video){
    video.removeEventListener('contextmenu',stopNativeMenu);
    video.removeEventListener('loadedmetadata',onMetadata);
    video.removeEventListener('error',onError);
    video.removeEventListener('enterpictureinpicture',syncPictureInPicture);
    video.removeEventListener('leavepictureinpicture',syncPictureInPicture);
    video.removeEventListener('webkitpresentationmodechanged',syncPictureInPicture);
    if(document.pictureInPictureElement===video)void document.exitPictureInPicture().catch(()=>{});
    video.pause();video.removeAttribute('src');video.load();
   }
   player?.remove();
  };
 },[source,title,canManage,retry,sourceError]);
 const failure=sourceError||error;
 return <section className={'ca-universal-video'+(close?'':' ca-universal-video--inline')} aria-label={'Video player: '+title}>
  {close&&<header className="ca-universal-video-header"><strong title={filename||title}>{filename||title}</strong><div>{canManage===true&&ownerActions}{close}</div></header>}
  <div className="ca-universal-video-stage">
   {!ready&&!failure&&<p className="ca-universal-video-status" role="status">Loading video player…</p>}
   {failure&&<div className="ca-universal-video-status" role="alert"><p>{failure}</p>{sourceError&&sourceRecovery}<button type="button" onClick={sourceError&&onSourceRetry?onSourceRetry:()=>{setError('');setReady(false);setRetry(value=>value+1);}}>Retry video player</button></div>}
   <div ref={host} className="ca-universal-video-host" hidden={!!failure}/>
  </div>
 </section>;
}
