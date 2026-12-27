'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {wordRendererOrigin as legacyOrigin} from '@/lib/resources/word-renderer-origin';
import {loadWordPreviewBytes,rememberWordFirstPage,wordFirstPage,wordFirstPageChange,wordWorkspaceOrigin as workspaceOrigin,wordWorkspaceUrl} from '@/lib/resources/word-preview-cache';
import {type WordPreviewFormat} from '@/lib/resources/media-kind';
import {ViewerHeader,ViewerSidebar,ViewerState,ViewerZoomControls} from './viewer-chrome';
import {ViewerFullscreenButton} from './viewer-fullscreen-button';
import {useViewerFullscreen} from './use-viewer-fullscreen';
import {useViewerTiming} from './use-viewer-timing';


type Status={page:number;total:number;zoom:number;complete:boolean};
type Props={source?:string;owner?:string;format:WordPreviewFormat;title:string;filename?:string;text?:string;close?:ReactNode;ownerActions?:ReactNode;compact?:boolean};
export function WordPagePreview({source,owner='',format,title,filename,close,ownerActions,compact}:Props){
 const host=useRef<HTMLElement>(null);
 const frame=useRef<HTMLIFrameElement>(null);
 const {fullscreen,expanded,toggleFullscreen}=useViewerFullscreen(host);
 const [useLegacy,setUseLegacy]=useState(false);
 const rendererOrigin=useLegacy?legacyOrigin:workspaceOrigin;
 const rendererUrl=useLegacy?legacyOrigin+'/viewers/word/index.html?v=2':wordWorkspaceUrl;
 const [workspaceReady,setWorkspaceReady]=useState(false);
 const [cover,setCover]=useState('');
 const [buffer,setBuffer]=useState<ArrayBuffer|null>(null);
 const transferred=useRef<ArrayBuffer|null>(null);
 const [frameReady,setFrameReady]=useState(false);
 const [accepted,setAccepted]=useState(false);
 const [attempt,setAttempt]=useState(0);
 const [status,setStatus]=useState<Status|null>(null);
 const [error,setError]=useState('');
 useEffect(()=>{
  const target=frame.current?.contentWindow;
  if(!target)return;
  const root=document.documentElement;
  const syncTheme=()=>target.postMessage({type:'ca-word-theme',theme:root.dataset.theme==='dark'?'dark':'light',focusColor:getComputedStyle(root).getPropertyValue('--color-focus').trim()},rendererOrigin);
  const receive=(event:MessageEvent)=>{
   if(event.source!==target||event.origin!==rendererOrigin)return;
   const data=event.data;
   if(data?.type==='ca-word-first-page'&&source&&data.blob instanceof Blob)rememberWordFirstPage(owner,source,data.blob);
   if(data?.type==='ca-word-ready'){syncTheme();setFrameReady(true);}
   if(data?.type==='ca-office-rendered')setWorkspaceReady(true);
   if(data?.type==='ca-word-accepted')setAccepted(true);
   if(data?.type==='ca-word-error')setError('The Word renderer could not read this file.');
   if(data?.type==='ca-word-state'&&Number.isInteger(data.page)&&Number.isInteger(data.total)&&data.page>=1&&data.page<=data.total&&Number.isFinite(data.zoom)&&data.zoom>0){
    setStatus({page:data.page,total:data.total,zoom:data.zoom,complete:data.complete!==false});
   }
  };
  window.addEventListener('message',receive);
  const appearance=new MutationObserver(syncTheme);
  appearance.observe(root,{attributes:true,attributeFilter:['data-theme','data-accent']});
  target.postMessage({type:'ca-word-ping'},rendererOrigin);
  return()=>{appearance.disconnect();window.removeEventListener('message',receive);};
 },[attempt,rendererOrigin,owner,source]);
 useEffect(()=>{
  if(frameReady||error)return;
  const ping=()=>frame.current?.contentWindow?.postMessage({type:'ca-word-ping'},rendererOrigin);
  const poll=window.setInterval(ping,750);
  const timer=window.setTimeout(()=>{
   if(!useLegacy){
    setUseLegacy(true);
    setBuffer(null);
    setFrameReady(false);
    setAccepted(false);
    setAttempt(value=>value+1);
   }else setError('The Word viewer could not start. Try opening it again.');
  },useLegacy?20000:10000);
  return()=>{window.clearInterval(poll);window.clearTimeout(timer);};
 },[attempt,frameReady,error,rendererOrigin,useLegacy]);
 useEffect(()=>{
  if(!source)return;
  const controller=new AbortController();
  const timer=window.setTimeout(()=>{
   controller.abort();
   setError('The verified file did not finish downloading. Try again.');
  },45000);
  void loadWordPreviewBytes(owner,source,controller.signal).then(bytes=>{
   if(!controller.signal.aborted)setBuffer(bytes);
  }).catch(cause=>{
   if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Word preview could not load.');
  }).finally(()=>window.clearTimeout(timer));
  return()=>{controller.abort();window.clearTimeout(timer);};
 },[source,owner,attempt]);
 useEffect(()=>{
  let url='';
  const update=()=>{
   const blob=source?wordFirstPage(owner,source):undefined;
   if(url)URL.revokeObjectURL(url);
   url=blob?URL.createObjectURL(blob):'';
   setCover(url);
  };
  const draw=window.requestAnimationFrame(update);
  window.addEventListener(wordFirstPageChange,update);
  return()=>{window.cancelAnimationFrame(draw);window.removeEventListener(wordFirstPageChange,update);if(url)URL.revokeObjectURL(url);};
 },[source,owner]);
 useEffect(()=>{
  const target=frame.current?.contentWindow;
  if(!target||!frameReady||!buffer||transferred.current===buffer||error)return;
  transferred.current=buffer;
  target.postMessage({type:'ca-word-open',format,filename,buffer},rendererOrigin,[buffer]);
 },[format,filename,frameReady,buffer,error,rendererOrigin]);
 useEffect(()=>{
  if(!frameReady||!buffer||accepted||status||workspaceReady||error)return;
  const timer=window.setTimeout(()=>setError('The Word viewer did not receive the file. Try again.'),10000);
  return()=>window.clearTimeout(timer);
 },[frameReady,buffer,accepted,status,workspaceReady,error]);
 useEffect(()=>{
  if(!accepted||status||workspaceReady||error)return;
  const timer=window.setTimeout(()=>setError('This document is taking too long to format. Try again or download the original.'),60000);
  return()=>window.clearTimeout(timer);
 },[accepted,status,workspaceReady,error]);

 const send=(tool:string,value?:number)=>frame.current?.contentWindow?.postMessage({type:'ca-word-tool',tool,value},rendererOrigin);
 const ready=Boolean((workspaceReady||status)&&!error);
 useViewerTiming('word',attempt,{source:Boolean(source),'cached-cover-shown':Boolean(cover&&!ready&&!error),'first-content':ready,controls:ready,error:Boolean(error)});
 const retry=()=>{setUseLegacy(true);setWorkspaceReady(false);setBuffer(null);setFrameReady(false);setAccepted(false);setStatus(null);setError('');setAttempt(value=>value+1);};
 const zoom=status?.zoom??100;
 return <section ref={host} className={'ca-viewer-shell ca-universal-document'+(compact?' ca-universal-document--compact':'')} data-viewer-expanded={expanded} aria-label={'Word preview: '+title}>
  <ViewerHeader title={filename||title} detail={ready&&!status?'Read only':ready?'Read only · Page '+status!.page+(status!.complete?' of '+status!.total:' · Paginating…'):undefined} close={close} actions={<>{ownerActions}<ViewerFullscreenButton active={fullscreen||expanded} disabled={!ready} onToggle={toggleFullscreen}/></>}/>
  <div className="ca-viewer-body">
   {useLegacy&&<ViewerSidebar label="Word tools">
    <button type="button" aria-label="Previous page" disabled={!ready||status!.page<=1} onClick={()=>send('previous')}>‹</button>
    <button type="button" aria-label="Next page" disabled={!ready||status!.page>=status!.total} onClick={()=>send('next')}>›</button>
    <ViewerZoomControls percent={zoom} disabled={!ready} canZoomIn={zoom<200} canZoomOut={zoom>50} onZoom={value=>send('zoom',value)} onZoomIn={()=>send('zoom',zoom+25)} onZoomOut={()=>send('zoom',zoom-25)} onFit={()=>send('fit')} label="Page zoom" fitLabel="Fit page"/>
   </ViewerSidebar>}
   <div className="ca-document-stage" style={{position:'relative'}}>
    {!ready&&<div style={{position:'absolute',inset:0,overflow:'auto'}} aria-busy={!error}>
     {error?<ViewerState loadingLabel="" error={error} retry={retry}/>:
      <div style={{display:'grid',justifyItems:'center',padding:16}}>{cover?
       <div role="img" aria-label="First page" style={{width:'min(100%, 850px)',aspectRatio:'8.5 / 11',background:'#fff url('+cover+') top center / contain no-repeat',boxShadow:'0 2px 12px #0b13252b'}}/>:
       <div aria-hidden="true" style={{width:'min(100%, 850px)',aspectRatio:'8.5 / 11',background:'#fff',boxShadow:'0 2px 12px #0b13252b'}}/>}</div>}
    </div>}
    <iframe key={attempt} ref={frame} title="Word document pages" sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer"
     src={rendererUrl} onLoad={()=>frame.current?.contentWindow?.postMessage({type:'ca-word-ping'},rendererOrigin)}
     style={{border:0,width:'100%',height:'100%',minHeight:compact?320:480,visibility:ready?'visible':'hidden',display:error?'none':'block'}}/>
   </div>
  </div>
 </section>;
}
