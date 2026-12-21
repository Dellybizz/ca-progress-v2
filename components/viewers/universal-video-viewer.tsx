'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {isVideoInPictureInPicture,releaseVideoSource} from '@/lib/resources/video-presentation';
import {useVideoMiniPlayer,type VideoSession} from './video-mini-player';

type VideoProps={source:string;title:string;filename?:string;canManage?:boolean;close?:ReactNode;ownerActions?:ReactNode;sourceError?:string;onSourceRetry?:()=>void;sourceRecovery?:ReactNode;resourceKey?:string;restoreHref?:string};
const moduleUrl='/viewers/video/10.10.0-cp3/player.js';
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
async function createSession(source:string,key:string,title:string,canManage:boolean,restoreHref:string):Promise<VideoSession>{
 await loadPlayer();
 await Promise.all([customElements.whenDefined('video-player'),customElements.whenDefined('video-skin')]);
 const player=document.createElement('video-player'),skin=document.createElement('video-skin'),video=document.createElement('video');
 video.setAttribute('aria-label',title);video.playsInline=true;video.preload='metadata';
 video.disableRemotePlayback=true;video.setAttribute('controlslist','nodownload noremoteplayback');
 const stopNativeMenu=(event:Event)=>{event.preventDefault();};
 if(!canManage)video.addEventListener('contextmenu',stopNativeMenu);
 skin.append(video);player.append(skin);
 const pause=()=>{
  if(isVideoInPictureInPicture(video,document))return;
  if(document.visibilityState!=='visible'||player.closest('.native-tab-view[hidden]'))video.pause();
 };
 const syncPictureInPicture=()=>{player.dataset.pictureInPicture=String(isVideoInPictureInPicture(video,document));pause();};
 document.addEventListener('visibilitychange',pause);window.addEventListener('ca-tab-visible',pause);
 const pipEvents=['enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged'];
 for(const event of pipEvents)video.addEventListener(event,syncPictureInPicture);
 let disposed=false;
 const session:VideoSession={source,key,title,player,video,attachment:null,minimized:false,restoreHref,
  moveTo(target){
   const wasPlaying=!video.paused&&!video.ended;
   // Atomic DOM move preserves the media element and custom-element state.
   const destination=target as HTMLElement&{moveBefore?:(node:Node,before:Node|null)=>void};
   if(player.isConnected&&destination.isConnected&&destination.moveBefore){try{destination.moveBefore(player,null);}catch{destination.append(player);}}
   else destination.append(player);
   if(wasPlaying&&video.paused)void video.play().catch(()=>{});
  },
  dispose(){
   if(disposed)return;disposed=true;
   document.removeEventListener('visibilitychange',pause);window.removeEventListener('ca-tab-visible',pause);
   for(const event of pipEvents)video.removeEventListener(event,syncPictureInPicture);
   video.removeEventListener('contextmenu',stopNativeMenu);
   if(document.pictureInPictureElement===video)void document.exitPictureInPicture().catch(()=>{});
   video.pause();video.removeAttribute('src');video.load();player.remove();releaseVideoSource(source);
  },
 };
 return session;
}
function Video({source,title,filename,canManage=false,close,ownerActions,sourceError,onSourceRetry,sourceRecovery,resourceKey,restoreHref}:VideoProps){
 const host=useRef<HTMLDivElement>(null),mini=useVideoMiniPlayer(),full=Boolean(close);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0),[minimized,setMinimized]=useState(false);
 useEffect(()=>{
  const container=host.current;
  if(!container||!source||sourceError||minimized)return;
  const key=JSON.stringify([source.startsWith('blob:')?resourceKey||source:source,canManage===true]);
  const attachment=Symbol('video-view');
  let active=true,session:VideoSession|undefined;
  const timer=window.setTimeout(()=>{if(active)setError('The video player could not start.');},30000);
  const onError=()=>{if(active){window.clearTimeout(timer);setError('This video could not play. Its format or codec may be unsupported on this device.');}};
  const onMetadata=()=>{if(active){window.clearTimeout(timer);setReady(true);setError('');}};
  void(async()=>{
   const current=location.pathname+location.search+location.hash;
   const resume=restoreHref||(full?current:'');
   session=mini?.claim(key,container,attachment)||await createSession(source,key,title,canManage,resume);
   if(!active){if(!session.minimized)session.dispose();return;}
   mini?.discardOther(key);
   session.attachment=attachment;session.minimized=false;
   session.video.addEventListener('error',onError);session.video.addEventListener('loadedmetadata',onMetadata);
   if(!session.player.isConnected){session.moveTo(container);session.video.src=source;}
   if(session.video.readyState>=1)onMetadata();
   const skin=session.player.querySelector('video-skin');
   const button=skin?.shadowRoot?.querySelector<HTMLButtonElement>('.ca-video-mini-button');
   if(button){
    session.miniButton=button;
    button.hidden=!mini||!session.restoreHref;
    button.setAttribute('aria-label','Minimize player');button.title='Minimize player';
    button.onclick=()=>{
     if(!session||!mini||session.video.readyState<1)return;
     if(mini.minimize(session,full)&&!full)setMinimized(true);
    };
   }
  })().catch(()=>{if(active){window.clearTimeout(timer);setError('The video player could not start.');}});
  return()=>{
   active=false;window.clearTimeout(timer);
   if(session){
    session.video.removeEventListener('loadedmetadata',onMetadata);session.video.removeEventListener('error',onError);
    if(session.attachment===attachment&&!session.minimized)session.dispose();
   }
  };
 },[source,title,canManage,retry,sourceError,mini,full,resourceKey,restoreHref,minimized]);
 const failure=sourceError||error;
 return <section className={'ca-universal-video'+(close?'':' ca-universal-video--inline')+(minimized?' ca-universal-video--minimized':'')} aria-label={'Video player: '+title}>
  {close&&<header className="ca-universal-video-header"><strong title={filename||title}>{filename||title}</strong><div>{canManage===true&&ownerActions}{close}</div></header>}
  <div className="ca-universal-video-stage">
   {!ready&&!failure&&!minimized&&<p className="ca-universal-video-status" role="status">Loading video player…</p>}
   {failure&&<div className="ca-universal-video-status" role="alert"><p>{failure}</p>{sourceError&&sourceRecovery}<button type="button" onClick={sourceError&&onSourceRetry?onSourceRetry:()=>{setError('');setReady(false);setRetry(value=>value+1);}}>Retry video player</button></div>}
   <div ref={host} className="ca-universal-video-host" hidden={!!failure||minimized}/>
  </div>
 </section>;
}
