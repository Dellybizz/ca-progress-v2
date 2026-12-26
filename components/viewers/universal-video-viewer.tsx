'use client';
import {useViewerTiming} from './use-viewer-timing';
import {createAdaptivePlayback,type VideoQuality} from '@/lib/resources/video-adaptive';
import {bindPlayerQuality} from '@/lib/resources/video-quality-control';
import {bindVideoResume} from '@/lib/resources/video-study';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {isVideoInPictureInPicture,releaseVideoSource} from '@/lib/resources/video-presentation';
import {useVideoMiniPlayer,type VideoSession} from './video-mini-player';
import {ViewerHeader} from './viewer-chrome';

export type VideoMode='file'|'published';
type VideoProps={adaptiveSource?:string;adaptiveHeights?:readonly number[];poster?:string;onQuality?:(quality:VideoQuality|null)=>void;mode?:VideoMode;onMedia?:(video:HTMLVideoElement|null)=>void;exitHref?:string;resumeKey?:string;source:string;title:string;filename?:string;canManage?:boolean;close?:ReactNode;ownerActions?:ReactNode;sourceError?:string;onSourceRetry?:()=>void;sourceRecovery?:ReactNode;resourceKey?:string;restoreHref?:string};
const moduleUrl='/viewers/video/10.10.0-cp5/player.js';
let playerModule:Promise<unknown>|undefined;
function loadPlayer(){
 return playerModule??=import(/* webpackIgnore: true */ moduleUrl).catch(error=>{playerModule=undefined;throw error;});
}
export function FullscreenVideoPreview(props:VideoProps){
 return <section className="mobile-resource-viewer mobile-resource-viewer--fullscreen ca-video-fullscreen" aria-label={'Viewing '+props.title}>
  <UniversalVideoViewer {...props} mode="file"/>
 </section>;
}
export function UniversalVideoViewer(props:VideoProps){
 return <Video key={JSON.stringify([props.source,props.canManage===true,props.mode??'published',props.adaptiveSource])} {...props}/>;
}
async function createSession(source:string,key:string,title:string,canManage:boolean,restoreHref:string,mode:VideoMode,exitHref:string,resumeKey?:string,adaptiveSource?:string,poster?:string,adaptiveHeights?:readonly number[]):Promise<VideoSession>{
 await loadPlayer();
 await Promise.all([customElements.whenDefined('video-player'),customElements.whenDefined('video-skin')]);
 const player=document.createElement('video-player'),skin=document.createElement('video-skin'),video=document.createElement('video');
 video.setAttribute('aria-label',title);video.playsInline=true;video.preload='metadata';
 if(poster)video.poster=poster;
 video.disableRemotePlayback=true;video.setAttribute('controlslist','nodownload noremoteplayback');
 const stopNativeMenu=(event:Event)=>{event.preventDefault();};
 if(!canManage)video.addEventListener('contextmenu',stopNativeMenu);
 skin.setAttribute('data-ca-mode',mode);skin.setAttribute('data-ca-loading','');skin.append(video);player.append(skin);
 const pause=()=>{
  if(isVideoInPictureInPicture(video,document))return;
  if(document.visibilityState!=='visible'||player.closest('.native-tab-view[hidden]'))video.pause();
 };
 const syncPictureInPicture=()=>{player.dataset.pictureInPicture=String(isVideoInPictureInPicture(video,document));pause();};
 document.addEventListener('visibilitychange',pause);window.addEventListener('ca-tab-visible',pause);
 const pipEvents=['enterpictureinpicture','leavepictureinpicture','webkitpresentationmodechanged'];
 for(const event of pipEvents)video.addEventListener(event,syncPictureInPicture);
 const stopResume=mode==='published'&&resumeKey?bindVideoResume(video,resumeKey):undefined;
 let disposed=false,stopQuality:(()=>void)|undefined;
 const adaptive=adaptiveSource?createAdaptivePlayback(video,source,adaptiveSource,adaptiveHeights):undefined;
 const session:VideoSession={adaptive,source,key,title,player,video,attachment:null,minimized:false,restoreHref,exitHref,
  moveTo(target){
   const wasPlaying=!video.paused&&!video.ended;
   // Atomic DOM move preserves the media element and custom-element state.
   const destination=target as HTMLElement&{moveBefore?:(node:Node,before:Node|null)=>void};
   if(player.isConnected&&destination.isConnected&&destination.moveBefore){try{destination.moveBefore(player,null);}catch{destination.append(player);}}
   else destination.append(player);
   if(!stopQuality){if(adaptive)stopQuality=bindPlayerQuality(skin,adaptive.subscribe,mode==='file');else if(mode==='file')stopQuality=bindPlayerQuality(skin,listener=>{listener(null);return ()=>{};},true);}
   if(wasPlaying&&video.paused)void video.play().catch(()=>{});
  },
  dispose(){
   if(disposed)return;disposed=true;stopQuality?.();adaptive?.dispose();stopResume?.();
   document.removeEventListener('visibilitychange',pause);window.removeEventListener('ca-tab-visible',pause);
   for(const event of pipEvents)video.removeEventListener(event,syncPictureInPicture);
   video.removeEventListener('contextmenu',stopNativeMenu);
   if(document.pictureInPictureElement===video)void document.exitPictureInPicture().catch(()=>{});
   video.pause();video.removeAttribute('src');video.load();player.remove();releaseVideoSource(source);
  },
 };
 return session;
}
function Video({source,title,filename,canManage=false,close,ownerActions,sourceError,onSourceRetry,sourceRecovery,resourceKey,restoreHref,mode='published',onMedia,exitHref,resumeKey,adaptiveSource,adaptiveHeights,poster,onQuality}:VideoProps){
 const host=useRef<HTMLDivElement>(null),mini=useVideoMiniPlayer(),full=Boolean(close||exitHref);
 const [engineMounted,setEngineMounted]=useState(false),[ready,setReady]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0),[minimized,setMinimized]=useState(false);
 const [frameSource,setFrameSource]=useState('');
 useEffect(()=>{
  if(mode==='file'&&!source&&!sourceError)void loadPlayer().catch(()=>{});
 },[mode,source,sourceError]);
 useEffect(()=>{
  const container=host.current;
  if(!container||!source||sourceError||minimized)return;
  const key=JSON.stringify([source.startsWith('blob:')?resourceKey||source:source,canManage===true,mode,adaptiveSource]);
  const attachment=Symbol('video-view');
  let active=true,session:VideoSession|undefined,unsubscribe:(()=>void)|undefined;
  const timer=window.setTimeout(()=>{if(active)setError('The video player could not start.');},30000);
  const onError=()=>{if(active){window.clearTimeout(timer);setError('This video could not play. Its format or codec may be unsupported on this device.');}};
  const onMetadata=()=>{if(active){window.clearTimeout(timer);session?.player.querySelector('video-skin')?.removeAttribute('data-ca-loading');setReady(true);setError('');}};
  const onFrame=()=>{if(active)setFrameSource(source);};
  void(async()=>{
   const current=location.pathname+location.search+location.hash;
   const resume=restoreHref||(full?current:'');
   session=mini?.claim(key,container,attachment)||await createSession(source,key,title,canManage,resume,mode,exitHref??(mode==='file'?'/my-study-files':'/resources/videos'),resumeKey,adaptiveSource,poster,adaptiveHeights);
   if(!active){if(!session.minimized)session.dispose();return;}
   mini?.discardOther(key);
   session.attachment=attachment;session.minimized=false;
   session.video.addEventListener('error',onError);session.video.addEventListener('loadedmetadata',onMetadata);
   session.video.addEventListener('loadeddata',onFrame);
   if(!session.player.isConnected){session.moveTo(container);if(session.adaptive)void session.adaptive.start();else session.video.src=source;}
   if(onQuality&&session.adaptive)unsubscribe=session.adaptive.subscribe(onQuality);
   setEngineMounted(true);onMedia?.(session.video);
   if(session.video.readyState>=1)onMetadata();
   if(session.video.readyState>=2)onFrame();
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
   active=false;window.clearTimeout(timer);unsubscribe?.();onQuality?.(null);onMedia?.(null);
   if(session){
    session.video.removeEventListener('loadedmetadata',onMetadata);session.video.removeEventListener('error',onError);
    session.video.removeEventListener('loadeddata',onFrame);
    if(session.attachment===attachment&&!session.minimized)session.dispose();
   }
  };
 },[source,title,canManage,retry,sourceError,mini,full,resourceKey,restoreHref,minimized,mode,exitHref,onMedia,resumeKey,adaptiveSource,adaptiveHeights,poster,onQuality]);
 const failure=sourceError||error;
 useViewerTiming('video',retry,{source:Boolean(source),controls:ready&&!failure,'playable-frame':Boolean(source&&frameSource===source&&!failure),error:Boolean(failure)},source);
 return <section className={'ca-universal-video ca-universal-video--'+mode+(close?'':' ca-universal-video--inline')+(minimized?' ca-universal-video--minimized':'')} aria-label={'Video player: '+title}>
  {(mode==='file'||close)&&<ViewerHeader title={filename||title} actions={canManage===true&&ownerActions} close={close}/>}
  <div className="ca-universal-video-stage">
   {!ready&&!failure&&!minimized&&<div className="ca-video-loader" role="status"><span className="ca-video-loading-ring" aria-hidden="true"/><span className="ca-video-sr-only">Loading video…</span></div>}
   {!engineMounted&&!failure&&!minimized&&<div className="ca-video-loading-chrome" aria-hidden="true"><div className="ca-video-loading-track"/><div className="ca-video-loading-row"><span className="ca-video-loading-controls"><i/><i/><span>0:00 / –:––</span></span><span className="ca-video-loading-controls"><i/><i/><i/></span></div></div>}
   {failure&&<div className="ca-universal-video-status" role="alert"><p>{failure}</p>{sourceError&&sourceRecovery}<button type="button" onClick={sourceError&&onSourceRetry?onSourceRetry:()=>{setError('');setReady(false);setFrameSource('');setEngineMounted(false);setRetry(value=>value+1);}}>Retry video player</button></div>}
   <div ref={host} className="ca-universal-video-host" hidden={!!failure||minimized}/>
  </div>
 </section>;
}
