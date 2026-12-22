'use client';

import {useEffect,useEffectEvent,useRef,useState,type ReactNode} from 'react';
import {pdfViewerRestrictions} from '@/lib/resources/viewer-permissions';
import {PdfQuestion} from '@/components/resources/pdf-question';
import {ViewerIcon} from './viewer-icon';
import {PdfLoadingStage} from './pdf-loading-stage';
import {loadPdfViewer,warmPdfViewer} from '@/lib/resources/pdf-viewer-loader';

export type UniversalPdfProps={
 source:string;title:string;canManage?:boolean;filename?:string;close?:ReactNode;actions?:ReactNode;ownerActions?:ReactNode;searchKey?:string;
 sourceError?:string;onSourceRetry?:()=>void;sourceRecovery?:ReactNode;
 initialPage?:number;onReadingPage?:(page:number)=>void;resourceAi?:{id:string;kind:'paper'|'answer'};
};
type Stage={getZoomLevel():number;zoomTo(options:{level:number}):void;getCurrentPageIndex():number;getPageCount():number;goToPage(index:number):void};
type ViewerCommand='document:download'|'document:print'|'view:fullscreen'|'panel:search';
type Viewer={
 commands:{execute:(command:ViewerCommand)=>Promise<unknown>};
 documents:{getActiveId():string|null;setActive(id:string):void;onOpened(cb:(event:{documentId:string})=>void):()=>void};
 forDocument(id:string):{get(name:'stage'):Stage};
 watch<T>(read:()=>T,change:(value:T)=>void,options?:{immediate:boolean}):()=>void;
};
type Theme={preference:'light'|'dark';accent:string};
const modeIcons=[
 {id:'mode:view',icon:'eye'},
 {id:'mode:annotate',icon:'pencilMarker'},
 {id:'mode:shapes',icon:'polygon'},
 {id:'mode:insert',icon:'plus'},
];
type ViewerLayoutData={bars:Record<string,{start?:unknown[];center?:unknown[]}>};
type ViewerLayout={
 toJSON:()=>ViewerLayoutData;
 place:(bar:'main',edge:'start')=>ViewerLayout;
 remove:(commands:ViewerCommand[],options:{from:'document'|'main'})=>ViewerLayout;
};
type EmbedPdfElement=HTMLElement&{
 config:{documents:{src:string;name:string}[];theme:Theme;commands:typeof modeIcons;layout:(layout:ViewerLayout)=>ViewerLayoutData;readOnly:boolean;features:Record<string,boolean>;scope?:string[];notAllowed:'hide';onReady:(viewer:Viewer)=>void;onDocumentChange:(id:string|null)=>void};
 theme:Theme;
};
function brandTheme():Theme{
 const root=document.documentElement;
 return {preference:root.dataset.theme==='dark'?'dark':'light',accent:getComputedStyle(root).getPropertyValue('--color-brand').trim()||'#5b5bd6'};
}

// The original upstream element owns all PDF chrome and interactions. The
// surrounding app owns the protected URL, navigation and academic actions.
export function UniversalPdfViewer({source,title,filename,close,actions,ownerActions,initialPage=1,onReadingPage,resourceAi,canManage=false,sourceError,onSourceRetry,sourceRecovery}:UniversalPdfProps){
 const hasCloseControl=Boolean(close);
 const host=useRef<HTMLDivElement>(null);
 const presentation=useRef<HTMLElement>(null);
 const [fullscreen,setFullscreen]=useState(false),[expanded,setExpanded]=useState(false);
 const currentViewer=useRef<Viewer|null>(null);
 const [startingPage,setStartingPage]=useState(initialPage);
 const [retry,setRetry]=useState(0);
 const [page,setPage]=useState(startingPage);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState(false);
 const [originalActive,setOriginalActive]=useState(false);
 const [asking,setAsking]=useState(false);
 // Engine code may start loading before any protected document URL is returned.
 useEffect(()=>{warmPdfViewer();},[]);
 useEffect(()=>{
  const element=presentation.current;
  const sync=()=>setFullscreen(document.fullscreenElement===element);
  document.addEventListener('fullscreenchange',sync);
  return()=>{document.removeEventListener('fullscreenchange',sync);if(document.fullscreenElement===element&&element)void document.exitFullscreen().catch(()=>{});};
 },[]);
 useEffect(()=>{
  if(!expanded)return;
  const escape=(event:globalThis.KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();setExpanded(false);}};
  document.addEventListener('keydown',escape);
  return()=>document.removeEventListener('keydown',escape);
 },[expanded]);
 async function toggleFullscreen(){
  if(expanded){setExpanded(false);return;}
  if(document.fullscreenElement===presentation.current){try{await document.exitFullscreen();}catch{}return;}
  if(presentation.current?.requestFullscreen){try{await presentation.current.requestFullscreen();return;}catch{/* Responsive in-app fallback. */}}
  setExpanded(true);
 }
 const report=useEffectEvent((next:number)=>onReadingPage?.(next));
 useEffect(()=>{
  const container=host.current;
  if(!container||!source)return;
  let alive=true;
  let element:EmbedPdfElement|undefined;
  let observer:MutationObserver|undefined;
  let stopOpened:(()=>void)|undefined;
  let stopWatch:(()=>void)|undefined;
  let stopZoomWatch:(()=>void)|undefined;
  const fail=()=>{if(alive)setError(true);};
  const deadline=window.setTimeout(fail,30000);
  void(async()=>{
   await loadPdfViewer();
   if(!alive)return;
   element=document.createElement('embedpdf-viewer') as unknown as EmbedPdfElement;
   Object.assign(element.style,{display:'block',width:'100%',height:'100%'});
   const zoomField=document.createElement('form');
   const zoomGroup=document.createElement('div');
   zoomGroup.slot='item:ca-zoom-controls';
   zoomGroup.className='ca-pdf-zoom-group';
   zoomGroup.setAttribute('role','group');
   zoomGroup.setAttribute('aria-label','PDF zoom controls');
   Object.assign(zoomGroup.style,{
    display:'flex',flexDirection:'column',alignItems:'center',width:'38px',
    gap:'3px',paddingBlock:'4px',borderRadius:'6px',
    background:'var(--epdf-hover, var(--color-surface-muted, #f1f3f5))',
   });
   zoomField.className='ca-pdf-zoom-value';
   const zoomInput=document.createElement('input');
   zoomInput.type='text';
   zoomInput.inputMode='numeric';
   zoomInput.setAttribute('aria-label','Zoom level in percent');
   zoomInput.title='Type a zoom percentage and press Enter';
   zoomInput.value='100';
   zoomInput.disabled=true;
   const percentSign=document.createElement('span');
   percentSign.textContent='%';
   percentSign.setAttribute('aria-hidden','true');
   zoomField.append(zoomInput,percentSign);
   zoomGroup.append(zoomField);
   for(const command of ['menu:zoom','zoom:out','zoom:in']){
    const button=document.createElement('epdf-button');
    button.setAttribute('command',command);
    zoomGroup.append(button);
   }
   element.append(zoomGroup);
   let zoomPercent=100;
   zoomInput.addEventListener('focus',()=>zoomInput.select());
   zoomInput.addEventListener('blur',()=>{zoomInput.value=String(zoomPercent);});
   zoomField.addEventListener('submit',event=>{
    event.preventDefault();
    const value=Number(zoomInput.value.trim().replace(/%$/,''));
    const viewer=currentViewer.current;
    if(viewer&&viewer.documents.getActiveId()===source&&Number.isFinite(value)&&value>0){
     viewer.forDocument(source).get('stage').zoomTo({level:value/100});
    }
    zoomInput.value=String(zoomPercent);
   });
   element.config={
    documents:[{src:source,name:filename||title}],
    theme:brandTheme(),
    commands:[...modeIcons,{id:'menu:zoom',icon:'chevronDown'}],
    layout:layout=>{
     const sidebar=layout.place('main','start');
     const data=(hasCloseControl
      ? sidebar.remove(['document:download','document:print','view:fullscreen'],{from:'document'}).remove(['panel:search'],{from:'main'})
      : sidebar).toJSON();
     const main=data.bars.main;
     const start=main.start?.map(group=>
      typeof group==='object'&&group!==null&&'id' in group&&group.id==='zoom'
       ? {id:'zoom',importance:5,items:[{custom:'ca-zoom-controls'}]}
       : group,
     );
     return {...data,bars:{...data.bars,main:{...main,start,center:canManage===true?[{
      id:'pdf-mode-icons',
      items:modeIcons.map(({id})=>({command:id,variants:['icon']})),
     }]:[]}}};
    },
    ...pdfViewerRestrictions(canManage),
    onReady:viewer=>{
     if(!alive)return;
     currentViewer.current=viewer;
     window.clearTimeout(deadline);
     setReady(true);
     setError(false);
     stopOpened=viewer.documents.onOpened(({documentId})=>{
      if(!alive||documentId!==source)return;
      const stage=viewer.forDocument(source).get('stage');
      const target=Math.min(Math.max(0,startingPage-1),Math.max(0,stage.getPageCount()-1));
      if(target>0)stage.goToPage(target);
     });
     stopZoomWatch=viewer.watch(
      ()=>viewer.forDocument(source).get('stage').getZoomLevel(),
      level=>{
       if(!alive)return;
       zoomPercent=Math.round(level*100);
       zoomInput.value=String(zoomPercent);
       zoomInput.disabled=false;
      },
      {immediate:true},
     );
     stopWatch=viewer.watch(()=>{
      if(viewer.documents.getActiveId()!==source)return -1;
      return viewer.forDocument(source).get('stage').getCurrentPageIndex();
     },index=>{
      if(alive&&index>=0){setPage(index+1);report(index+1);}
     },{immediate:true});
    },
    onDocumentChange:id=>{if(alive)setOriginalActive(id===source);},
   };
   container.replaceChildren(element);
   observer=new MutationObserver(()=>{if(element)element.theme=brandTheme();});
   observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme','data-accent','class','style']});
  })().catch(fail);
  return()=>{
   alive=false;
   window.clearTimeout(deadline);
   observer?.disconnect();
   stopWatch?.();stopOpened?.();stopZoomWatch?.();
   currentViewer.current=null;
   element?.remove();
  };
 },[source,filename,title,startingPage,canManage,hasCloseControl,retry]);
 function jump(next:number){
  const viewer=currentViewer.current;
  if(!viewer)return;
  try{
   viewer.documents.setActive(source);
   const stage=viewer.forDocument(source).get('stage');
   stage.goToPage(Math.min(Math.max(0,next-1),Math.max(0,stage.getPageCount()-1)));
  }catch{/* The document is no longer open. */}
 }
 return <section ref={presentation} data-pdf-expanded={expanded} className={'ca-universal-pdf'+(close?'':' ca-universal-pdf--inline')} aria-label={'PDF viewer: '+title}>
  {(close||actions||(canManage===true&&ownerActions)||resourceAi)&&<header className="ca-universal-pdf-header">
   <strong title={filename||title}>{filename||title}</strong>
   <div className="ca-universal-pdf-actions">
    {resourceAi&&<button type="button" disabled={!originalActive} aria-expanded={asking&&originalActive} onClick={()=>setAsking(value=>!value)}>Ask this PDF</button>}
    {actions}
    {canManage===true&&ownerActions}
    {close&&<>
     <button type="button" aria-label="Search PDF" title="Search PDF" disabled={!ready||!originalActive||error} onClick={()=>void currentViewer.current?.commands.execute('panel:search')}><ViewerIcon name="search" size={20}/></button>
     {canManage===true&&<>
      <button type="button" aria-label="Download PDF" title="Download" disabled={!ready||!originalActive||error} onClick={()=>void currentViewer.current?.commands.execute('document:download')}><ViewerIcon name="download" size={20}/></button>
      <button type="button" aria-label="Print PDF" title="Print" disabled={!ready||!originalActive||error} onClick={()=>void currentViewer.current?.commands.execute('document:print')}>
       <ViewerIcon name="print" size={20}/>
      </button>
     </>}
     <button type="button" aria-label={fullscreen||expanded?"Exit full screen":"Enter full screen"} title={fullscreen||expanded?"Exit full screen":"Enter full screen"} disabled={!ready||!!error||!!sourceError} onClick={()=>void toggleFullscreen()}><ViewerIcon name={fullscreen||expanded?"fullscreenExit":"fullscreen"} size={20}/></button>
    </>}
    {close}
   </div>
  </header>}
  {asking&&originalActive&&resourceAi&&<PdfQuestion {...resourceAi} page={page} onPage={jump}/>}
  {sourceError&&<div className="ca-universal-pdf-status" role="alert"><p>{sourceError}</p>{sourceRecovery}{onSourceRetry&&<button type="button" onClick={onSourceRetry}>Retry PDF viewer</button>}</div>}
  {error&&<div className="ca-universal-pdf-status" role="alert">The PDF viewer could not start. <button type="button" onClick={()=>{setStartingPage(page);setError(false);setReady(false);setOriginalActive(false);setRetry(value=>value+1);}}>Retry PDF viewer</button></div>}
  <div className="ca-pdf-stage-frame" hidden={error||!!sourceError}>
   <div ref={host} className="ca-universal-pdf-host" hidden={error||!!sourceError}/>
   {!ready&&!error&&!sourceError&&<PdfLoadingStage/>}
  </div>
 </section>;
}
