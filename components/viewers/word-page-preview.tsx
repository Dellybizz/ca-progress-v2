'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {wordRendererOrigin as legacyOrigin} from '@/lib/resources/word-renderer-origin';
import {WORD_PREVIEW_MAX_BYTES,type WordPreviewFormat} from '@/lib/resources/media-kind';
import {ViewerHeader,ViewerSidebar,ViewerState,ViewerZoomControls} from './viewer-chrome';
import {ViewerFullscreenButton} from './viewer-fullscreen-button';
import {useViewerFullscreen} from './use-viewer-fullscreen';

const workspaceOrigin='https://ca-progress-ooxml-workspace.habeebaasif622.workers.dev';

type Status={page:number;total:number;zoom:number;complete:boolean};
type Props={source?:string;format:WordPreviewFormat;title:string;filename?:string;text?:string;close?:ReactNode;ownerActions?:ReactNode;compact?:boolean};
export function WordPagePreview({source,format,title,filename,text,close,ownerActions,compact}:Props){
 const host=useRef<HTMLElement>(null);
 const frame=useRef<HTMLIFrameElement>(null);
 const {fullscreen,expanded,toggleFullscreen}=useViewerFullscreen(host);
 const [useLegacy,setUseLegacy]=useState(false);
 const rendererOrigin=useLegacy?legacyOrigin:workspaceOrigin;
 const rendererUrl=useLegacy?legacyOrigin+'/viewers/word/index.html?v=2':workspaceOrigin+'/try/?mode=resource';
 const [workspaceReady,setWorkspaceReady]=useState(false);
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
  const receive=(event:MessageEvent)=>{
   if(event.source!==target||event.origin!==rendererOrigin)return;
   const data=event.data;
   if(data?.type==='ca-word-ready')setFrameReady(true);
   if(data?.type==='ca-office-rendered')setWorkspaceReady(true);
   if(data?.type==='ca-word-accepted')setAccepted(true);
   if(data?.type==='ca-word-error')setError('The Word renderer could not read this file.');
   if(data?.type==='ca-word-state'&&Number.isInteger(data.page)&&Number.isInteger(data.total)&&data.page>=1&&data.page<=data.total&&Number.isFinite(data.zoom)&&data.zoom>0){
    setStatus({page:data.page,total:data.total,zoom:data.zoom,complete:data.complete!==false});
   }
  };
  window.addEventListener('message',receive);
  target.postMessage({type:'ca-word-ping'},rendererOrigin);
  return()=>window.removeEventListener('message',receive);
 },[attempt,rendererOrigin]);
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
  void(async()=>{
   const response=await fetch(source,{signal:controller.signal,cache:'no-store'});
   if(!response.ok||!response.body)throw Error('The verified Word file is unavailable.');
   const reader=response.body.getReader();
   const chunks:Uint8Array[]=[];
   let size=0;
   try{
    while(true){
     const {done,value}=await reader.read();
     if(done)break;
     size+=value.byteLength;
     if(size>WORD_PREVIEW_MAX_BYTES)throw Error('Word preview is limited to 10 MB.');
     chunks.push(value);
    }
   }finally{await reader.cancel().catch(()=>{});}
   const bytes=new Uint8Array(size);
   let offset=0;
   for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
   if(!controller.signal.aborted)setBuffer(bytes.buffer);
  })().catch(cause=>{
   if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Word preview could not load.');
  }).finally(()=>window.clearTimeout(timer));
  return()=>{controller.abort();window.clearTimeout(timer);};
 },[source,attempt]);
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
    {!ready&&<div style={{position:'absolute',inset:0,overflow:'auto'}}>
     {text?<><p role={error?'alert':'status'} style={{margin:'12px 16px'}}>{error||'Showing extracted text while Word pages load.'}
      {error&&<> <button className="ui-button" type="button" onClick={retry}>Retry preview</button></>}
     </p><article className="ca-document-page" aria-label="Extracted text preview">{text}</article></>:
      <ViewerState loadingLabel={!frameReady?'Starting Word viewer':!buffer?'Downloading verified file':'Formatting Word document'} error={error||undefined} retry={retry}/>}
    </div>}
    <iframe key={attempt} ref={frame} title="Word document pages" sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer"
     src={rendererUrl} onLoad={()=>frame.current?.contentWindow?.postMessage({type:'ca-word-ping'},rendererOrigin)}
     style={{border:0,width:'100%',height:'100%',minHeight:compact?320:480,visibility:ready?'visible':'hidden',display:error?'none':'block'}}/>
   </div>
  </div>
 </section>;
}
