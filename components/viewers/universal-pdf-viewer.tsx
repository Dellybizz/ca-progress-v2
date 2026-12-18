'use client';

import {useEffect,useEffectEvent,useRef,useState,type ReactNode} from 'react';
import {pdfViewerRestrictions} from '@/lib/resources/viewer-permissions';
import {PdfQuestion} from '@/components/resources/pdf-question';

export type UniversalPdfProps={
 source:string;title:string;canManage?:boolean;filename?:string;close?:ReactNode;actions?:ReactNode;ownerActions?:ReactNode;searchKey?:string;
 initialPage?:number;onReadingPage?:(page:number)=>void;resourceAi?:{id:string;kind:'paper'|'answer'};
};
const viewerModule='/viewers/pdf/3.6.0/embedpdf.js';
type Stage={getCurrentPageIndex():number;getPageCount():number;goToPage(index:number):void};
type Viewer={
 documents:{getActiveId():string|null;setActive(id:string):void;onOpened(cb:(event:{documentId:string})=>void):()=>void};
 forDocument(id:string):{get(name:'stage'):Stage};
 watch<T>(read:()=>T,change:(value:T)=>void,options?:{immediate:boolean}):()=>void;
};
type Theme={preference:'light'|'dark';accent:string};
type EmbedPdfElement=HTMLElement&{
 config:{documents:{src:string;name:string}[];theme:Theme;readOnly:boolean;features:Record<string,boolean>;scope?:string[];notAllowed:'hide';onReady:(viewer:Viewer)=>void;onDocumentChange:(id:string|null)=>void};
 theme:Theme;
};
function brandTheme():Theme{
 const root=document.documentElement;
 return {preference:root.dataset.theme==='dark'?'dark':'light',accent:getComputedStyle(root).getPropertyValue('--color-brand').trim()||'#5b5bd6'};
}

// The original upstream element owns all PDF chrome and interactions. The
// surrounding app owns the protected URL, navigation and academic actions.
export function UniversalPdfViewer({source,title,filename,close,actions,ownerActions,initialPage=1,onReadingPage,resourceAi,canManage=false,onCompatibility}:UniversalPdfProps&{onCompatibility:(page:number)=>void}){
 const host=useRef<HTMLDivElement>(null);
 const currentViewer=useRef<Viewer|null>(null);
 const [startingPage]=useState(initialPage);
 const [page,setPage]=useState(startingPage);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState(false);
 const [originalActive,setOriginalActive]=useState(false);
 const [asking,setAsking]=useState(false);
 const report=useEffectEvent((next:number)=>onReadingPage?.(next));
 useEffect(()=>{
  const container=host.current;
  if(!container)return;
  let alive=true;
  let element:EmbedPdfElement|undefined;
  let observer:MutationObserver|undefined;
  let stopOpened:(()=>void)|undefined;
  let stopWatch:(()=>void)|undefined;
  const fail=()=>{if(alive)setError(true);};
  const deadline=window.setTimeout(fail,30000);
  void(async()=>{
   await import(/* webpackIgnore: true */ viewerModule);
   await customElements.whenDefined('embedpdf-viewer');
   if(!alive)return;
   element=document.createElement('embedpdf-viewer') as unknown as EmbedPdfElement;
   Object.assign(element.style,{display:'block',width:'100%',height:'100%'});
   element.config={
    documents:[{src:source,name:filename||title}],
    theme:brandTheme(),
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
   stopWatch?.();stopOpened?.();
   currentViewer.current=null;
   element?.remove();
  };
 },[source,filename,title,startingPage,canManage]);
 function jump(next:number){
  const viewer=currentViewer.current;
  if(!viewer)return;
  try{
   viewer.documents.setActive(source);
   const stage=viewer.forDocument(source).get('stage');
   stage.goToPage(Math.min(Math.max(0,next-1),Math.max(0,stage.getPageCount()-1)));
  }catch{/* The document is no longer open. */}
 }
 return <section className={'ca-universal-pdf'+(close?'':' ca-universal-pdf--inline')} aria-label={'PDF viewer: '+title}>
  {(close||actions||(canManage===true&&ownerActions)||resourceAi)&&<header className="ca-universal-pdf-header">
   <strong title={filename||title}>{filename||title}</strong>
   {canManage!==true&&<span className="ca-viewer-permission">View only</span>}
   <div className="ca-universal-pdf-actions">
    {resourceAi&&<button type="button" disabled={!originalActive} aria-expanded={asking&&originalActive} onClick={()=>setAsking(value=>!value)}>Ask this PDF</button>}
    {actions}
    {canManage===true&&ownerActions}
    <button type="button" onClick={()=>onCompatibility(page)}>OCR / compatibility viewer</button>
    {close}
   </div>
  </header>}
  {asking&&originalActive&&resourceAi&&<PdfQuestion {...resourceAi} page={page} onPage={jump}/>}
  {!ready&&!error&&<p className="ca-universal-pdf-status" role="status">Loading PDF viewer…</p>}
  {error&&<div className="ca-universal-pdf-status" role="alert">The PDF viewer could not start. <button type="button" onClick={()=>onCompatibility(page)}>Open compatibility viewer</button></div>}
  <div ref={host} className="ca-universal-pdf-host" hidden={error}/>
 </section>;
}
