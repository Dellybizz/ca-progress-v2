'use client';
import {useViewerTiming} from './use-viewer-timing';
import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {spreadsheetRolloutEnabled,serverViewerRollout,subscribeViewerRollout} from '@/lib/resources/viewer-rollout';
import {ViewerHeader,ViewerSidebar,ViewerZoomControls,ViewerState,ViewerTool} from './viewer-chrome';
import {ViewerFullscreenButton} from './viewer-fullscreen-button';
import {useViewerFullscreen} from './use-viewer-fullscreen';

type Props={source:string;title:string;mimeType?:string;filename?:string;canManage?:boolean;sourceError?:string;onRetry?:()=>void;recovery?:ReactNode;ownerActions?:ReactNode;close?:ReactNode;compact?:boolean};
const MAX_BYTES=10*1024*1024;
const engine='/viewers/spreadsheet/index.html';
const appearance=()=>({
 theme:document.documentElement.dataset.theme==='dark'?'dark':'light',
 accent:document.documentElement.dataset.accent,
});
export function UniversalSpreadsheetViewer(props:Props){
 // A new verified source or ownership context must not reuse a previously opened iframe.
 return <SpreadsheetSession key={JSON.stringify([props.source,props.mimeType,props.canManage===true])} {...props}/>;
}
function SpreadsheetSession({source,title,mimeType,filename,canManage=false,sourceError,onRetry,recovery,ownerActions,close,compact}:Props){
 const host=useRef<HTMLElement>(null),frame=useRef<HTMLIFrameElement>(null);
 const {fullscreen,expanded,toggleFullscreen}=useViewerFullscreen(host);
 const [ready,setReady]=useState(false),[error,setError]=useState(''),[limited,setLimited]=useState(false),[attempt,setAttempt]=useState(0),[percent,setPercent]=useState(100),[frameLoaded,setFrameLoaded]=useState(false);
 const [workbook,setWorkbook]=useState<ArrayBuffer|null>(null);
 const transferred=useRef<ArrayBuffer|null>(null);
 const parallel=useSyncExternalStore(subscribeViewerRollout,spreadsheetRolloutEnabled,serverViewerRollout);
 const canDownload=parallel||frameLoaded;
 useEffect(()=>{
  if(!source||sourceError||!canDownload)return;
  const controller=new AbortController();let active=true;
  const timer=window.setTimeout(()=>{controller.abort();setError('Spreadsheet download timed out.');},30000);
  void(async()=>{
   const response=await fetch(source,{signal:controller.signal,cache:'no-store'});
   if(!response.ok)throw Error('Unable to open the verified spreadsheet.');
   if(Number(response.headers.get('Content-Length'))>MAX_BYTES)throw Error('Spreadsheet exceeds the 10 MB preview limit.');
   const buffer=await response.arrayBuffer();
   if(!buffer.byteLength||buffer.byteLength>MAX_BYTES)throw Error('Spreadsheet exceeds the preview byte limit or is empty.');
   if(active&&!controller.signal.aborted)setWorkbook(buffer);
  })().catch(cause=>{if(active&&!controller.signal.aborted)setError(cause instanceof Error?cause.message:'Spreadsheet could not load.');}).finally(()=>window.clearTimeout(timer));
  return()=>{active=false;controller.abort();window.clearTimeout(timer);};
 },[source,sourceError,canDownload,attempt]);
 useEffect(()=>{
  if(!source||sourceError)return;
  const target=frame.current?.contentWindow;if(!target)return;
  const timer=window.setTimeout(()=>setError('Spreadsheet preview timed out.'),30000);
  const onMessage=(event:MessageEvent)=>{
   if(event.source!==target||event.origin!=='null')return;
   if(event.data?.type==='ca-sheet-ready'){window.clearTimeout(timer);setLimited(event.data.limited===true);setReady(true);}
   if(event.data?.type==='ca-sheet-error'){window.clearTimeout(timer);setError(typeof event.data.message==='string'?event.data.message:'Spreadsheet could not load.');}
  };
  window.addEventListener('message',onMessage);
  return()=>{window.clearTimeout(timer);window.removeEventListener('message',onMessage);};
 },[attempt,source,sourceError]);
 useEffect(()=>{
  const target=frame.current?.contentWindow;
  if(!target||!frameLoaded||!workbook||sourceError||error||transferred.current===workbook)return;
  transferred.current=workbook;
  target.postMessage({type:'ca-sheet-open',buffer:workbook,format:mimeType?.split(';')[0].trim().toLowerCase()==='text/csv'?'csv':'workbook',owner:canManage===true,...appearance()},'*',[workbook]);
 },[frameLoaded,workbook,sourceError,error,mimeType,canManage]);
 useEffect(()=>{
  if(!ready)return;
  const update=()=>frame.current?.contentWindow?.postMessage({type:'ca-sheet-theme',...appearance(),zoom:percent},'*');
  update();const observer=new MutationObserver(update);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-accent']});
  return()=>observer.disconnect();
 },[ready,percent]);
 const retry=()=>{setReady(false);setError('');setLimited(false);setFrameLoaded(false);setWorkbook(null);setAttempt(value=>value+1);onRetry?.();};
 const zoom=(value:number)=>setPercent(Math.max(50,Math.min(200,Math.round(value))));
 const failure=sourceError||error;
 useViewerTiming('spreadsheet',attempt,{source:Boolean(source),'parallel-start':parallel,'engine-loaded':frameLoaded,'bytes-ready':Boolean(workbook),'first-content':ready&&!failure,controls:ready&&!failure,error:Boolean(failure)});
 return <section ref={host} className={'ca-viewer-shell ca-universal-spreadsheet'+(compact?' ca-universal-spreadsheet--compact':'')} data-viewer-expanded={expanded} aria-label={'Spreadsheet preview: '+title}>
  <ViewerHeader title={filename||title} detail={limited?'Read only · limited workbook features':'Read only'} close={close} actions={<>{canManage===true&&ownerActions}<ViewerFullscreenButton active={fullscreen||expanded} disabled={!ready||Boolean(failure)} onToggle={toggleFullscreen}/></>}/>
  <div className="ca-viewer-body">
   <ViewerSidebar label="Spreadsheet tools"><ViewerTool name="sidebar" label="Workbook navigation" disabled={!ready||Boolean(failure)} onClick={()=>frame.current?.contentWindow?.postMessage({type:'ca-sheet-tool',tool:'navigation'},'*')}/><ViewerTool name="search" label="Find in workbook" disabled={!ready||Boolean(failure)} onClick={()=>frame.current?.contentWindow?.postMessage({type:'ca-sheet-tool',tool:'search'},'*')}/><ViewerTool name="viewSettings" label="View settings, sort and filter" disabled={!ready||Boolean(failure)} onClick={()=>frame.current?.contentWindow?.postMessage({type:'ca-sheet-tool',tool:'data'},'*')}/><ViewerTool name="eye" label="Workbook objects and summaries" disabled={!ready||Boolean(failure)} onClick={()=>frame.current?.contentWindow?.postMessage({type:'ca-sheet-tool',tool:'objects'},'*')}/><ViewerTool name="print" label="Print layout preview" disabled={!ready||Boolean(failure)} onClick={()=>frame.current?.contentWindow?.postMessage({type:'ca-sheet-tool',tool:'print'},'*')}/><ViewerZoomControls percent={percent} disabled={!ready||Boolean(failure)} canZoomIn={percent<200} canZoomOut={percent>50} onZoom={zoom} onZoomIn={()=>zoom(percent+25)} onZoomOut={()=>zoom(percent-25)} onFit={()=>zoom(100)} fitLabel="Reset spreadsheet zoom"/></ViewerSidebar>
   <div className="ca-spreadsheet-stage">
    {source&&!failure&&<iframe key={source+':'+attempt} ref={frame} src={engine} title="Spreadsheet workbook" sandbox={canManage===true?'allow-scripts allow-modals':'allow-scripts'} referrerPolicy="origin" onLoad={()=>setFrameLoaded(true)} style={{visibility:ready?'visible':'hidden'}}/>}
    {(!ready||failure)&&<ViewerState loadingLabel="Loading spreadsheet" error={failure} retry={retry} recovery={recovery}/>}
   </div>
  </div>
 </section>;
}
