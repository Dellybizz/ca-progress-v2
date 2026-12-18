'use client';
import {UniversalPdfViewer,type UniversalPdfProps} from '@/components/viewers/universal-pdf-viewer';
import {PdfQuestion} from "./pdf-question";
import {memo,useEffect,useEffectEvent,useLayoutEffect,useMemo,useRef,useState} from 'react';

import {captureZoomAnchor,restoreZoomAnchor,type ZoomAnchor} from './zoom-anchor';
import {createPdfOcr,findOcrBoxes,readOcrWords,rotateOcrBox,type OcrText} from './pdf-ocr';
import {emptyPdfMatches,getCachedPdfFind,PdfFindIndex,retainPdfFind,type PdfMatch} from './pdf-find-index';
import {normalizePdfSearch} from './pdf-search';
import {Icon} from '@/components/ui/icon';

type Viewport={width:number;height:number;scale:number;rotation:number};
type PdfPage={
 getViewport(options:{scale:number;rotation?:number}):Viewport;
 render(options:{canvas:HTMLCanvasElement;viewport:Viewport}):{promise:Promise<void>;cancel():void};
 getTextContent():Promise<{items:{str?:string}[]}>;
};
type Outline={title:string;dest:string|unknown[]|null;items:Outline[]};
type Pdf={
 numPages:number;getPage(page:number):Promise<PdfPage>;getOutline():Promise<Outline[]|null>;
 getDestination(name:string):Promise<unknown[]|null>;getPageIndex(ref:unknown):Promise<number>;
};
type Layer={render():Promise<void>;cancel():void};
type Engine={
 getDocument(options:Record<string,unknown>):{promise:Promise<Pdf>;destroy():Promise<void>};
 TextLayer:new(options:{textContentSource:unknown;container:HTMLElement;viewport:Viewport})=>Layer;
};
type ReadText=(number:number)=>ReturnType<PdfPage['getTextContent']>;
type Loaded={pdf:Pdf;engine:Engine;ratio:number;readText:ReadText;findIndex:PdfFindIndex;prepared:boolean};

function withPdfDeadline<T>(signal:AbortSignal,promise:Promise<T>):Promise<T>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){void promise.catch(()=>{});reject(signal.reason);return;}
  const stop=()=>{clear();reject(signal.reason);};
  const timer=window.setTimeout(()=>{clear();reject(Error('PDF search preparation timed out'));},15000);
  const clear=()=>{window.clearTimeout(timer);signal.removeEventListener('abort',stop);};
  signal.addEventListener('abort',stop,{once:true});
  void promise.then(resolve,reject).finally(clear);
 });
}

function createTextReader(pdf:Pdf):ReadText{
 const recent=new Map<number,ReturnType<ReadText>>();
 return number=>{
  const pending=recent.get(number)??pdf.getPage(number).then(page=>page.getTextContent());
  recent.delete(number);
  recent.set(number,pending);
  if(recent.size>8){
   const oldest=recent.keys().next();
   if(!oldest.done)recent.delete(oldest.value);
  }
  void pending.catch(()=>{if(recent.get(number)===pending)recent.delete(number);});
  return pending;
 };
}

type ReaderProps=UniversalPdfProps;
export function FullscreenPdfPreview(props:ReaderProps){
 return <section className="mobile-resource-viewer mobile-resource-viewer--fullscreen ca-pdf-fullscreen" aria-label={`Viewing ${props.title}`}>
  <PdfPreview {...props}/>
 </section>;
}

export function PdfPreview(props:ReaderProps){
 return <ViewerSwitch key={JSON.stringify([props.source,props.searchKey,props.canManage===true])} {...props}/>;
}
function ViewerSwitch(props:ReaderProps){
 const [compatibilityPage,setCompatibilityPage]=useState<number|null>(null);
 const offline=props.source.startsWith('blob:')&&typeof navigator!=='undefined'&&!navigator.onLine;
 if(offline||compatibilityPage!==null)return <Reader {...props} initialPage={compatibilityPage??props.initialPage}/>;
 return <UniversalPdfViewer {...props} onCompatibility={setCompatibilityPage}/>;
}
function Reader({source,title,filename,close,actions,ownerActions,searchKey,initialPage=1,onReadingPage,resourceAi,canManage=false}:ReaderProps){
 const [asking,setAsking]=useState(false);
 const [loaded,setLoaded]=useState<Loaded|null>(null);
 const [error,setError]=useState('');
 const [page,setPage]=useState(initialPage),[entry,setEntry]=useState<string|null>(null);
 const [zoom,setZoom]=useState(1),[fit,setFit]=useState<'width'|'page'>('width');
 const [rotation,setRotation]=useState(0),[spread,setSpread]=useState(false);
 const [side,setSide]=useState<'pages'|'outline'|null>(null),[outline,setOutline]=useState<Outline[]>([]);
 const [find,setFind]=useState(false),[query,setQuery]=useState(''),[term,setTerm]=useState('');
 const [indexProgress,setIndexProgress]=useState({complete:false,failed:false});
 const [selected,setSelected]=useState<PdfMatch|null>(null);
 const composing=useRef(false);
 const currentPage=useRef(1);
 const matches=find&&term&&loaded?loaded.findIndex.find(term):emptyPdfMatches;
 const [width,setWidth]=useState(640),[height,setHeight]=useState(720);
 const scroll=useRef<HTMLDivElement>(null);
 const zoomAnchor=useRef<ZoomAnchor|null>(null);
 useLayoutEffect(()=>{currentPage.current=page;},[page]);
 useLayoutEffect(()=>{
  const anchor=zoomAnchor.current;zoomAnchor.current=null;
  if(anchor&&scroll.current)restoreZoomAnchor(scroll.current,anchor);
 },[zoom]);
 useEffect(()=>{
  let active=true, task:ReturnType<Engine['getDocument']>|undefined;
  const timeout=AbortSignal.timeout(60000);
  void(async()=>{
   const path='/resource-preview/pdfjs.mjs';
   const engine=await import(/* webpackIgnore: true */ path) as Engine;
   if(!active)return;
   (engine as typeof engine & {GlobalWorkerOptions:{workerSrc:string}}).GlobalWorkerOptions.workerSrc='/resource-preview/pdf.worker.min.mjs';
   task=engine.getDocument({url:source,wasmUrl:new URL("/resource-preview/wasm/",window.location.origin).href,useWorkerFetch:true,rangeChunkSize:65536,disableAutoFetch:true,disableStream:true,maxImageSize:24000000,isEvalSupported:false,useSystemFonts:true});
   const job=task;
   const pdf=await Promise.race([job.promise,new Promise<never>((_,reject)=>timeout.addEventListener('abort',()=>reject(new Error('The PDF took too long to open. Reopen it to retry.')),{once:true}))]);
   if(!active)return;
   if(pdf.numPages>300)throw Error('This PDF exceeds the 300-page preview limit. Open the original to read it.');
   const first=await pdf.getPage(1),size=first.getViewport({scale:1});
   if(!active)return;
   const cached=getCachedPdfFind(searchKey,pdf.numPages);
   setLoaded({pdf,engine,ratio:size.height/size.width,readText:createTextReader(pdf),findIndex:cached?.index??new PdfFindIndex(pdf.numPages),prepared:cached?.complete??false});
   void pdf.getOutline().then(items=>{if(active)setOutline(items||[]);}).catch(()=>{});
  })().catch((cause:Error)=>{if(active)setError(cause.name==='PasswordException'?'This PDF requires a password. Open the original in an external viewer.':cause.message||'The PDF could not open.');});
  return()=>{active=false;void task?.destroy().catch(()=>{});};
 },[source,searchKey]);
 useEffect(()=>{
  const viewport=scroll.current;
  if(!viewport)return;
  const pinch=(event:WheelEvent)=>{
   // Chromium reports touchpad pinch as a wheel event with Control set.
   if(!event.ctrlKey||!event.cancelable||!event.deltaY)return;
   event.preventDefault();
   const page=(event.target instanceof Element?event.target.closest<HTMLElement>('[data-pdf-page]'):null)
    ??viewport.querySelector<HTMLElement>('[data-pdf-page="'+viewport.dataset.currentPage+'"]');
   zoomAnchor.current=captureZoomAnchor(page,event.clientX,event.clientY);
   const units=event.deltaMode===1?16:event.deltaMode===2?viewport.clientHeight:1;
   const factor=Math.exp(-Math.max(-100,Math.min(100,event.deltaY*units))*.01);
   setZoom(value=>Math.max(.5,Math.min(3,value*factor)));
  };
  let distance = 0;
  const span = (touches: TouchList) => Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);
  const beginTouch = (event: TouchEvent) => { distance = event.touches.length === 2 ? span(event.touches) : 0; };
  const moveTouch = (event: TouchEvent) => {
   if (event.touches.length !== 2) return;
   if (event.cancelable) event.preventDefault();
   const next = span(event.touches);
   if (next <= 0) return;
   const factor = distance > 0 ? next / distance : 1;
   distance = next;
   if (factor === 1) return;
   const x = (event.touches[0].clientX + event.touches[1].clientX) / 2;
   const y = (event.touches[0].clientY + event.touches[1].clientY) / 2;
   const page = document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-pdf-page]')
    ?? viewport.querySelector<HTMLElement>('[data-pdf-page="'+viewport.dataset.currentPage+'"]');
   zoomAnchor.current = captureZoomAnchor(page,x,y);
   setZoom(value => Math.max(.5,Math.min(3,value*factor)));
  };
  viewport.addEventListener('wheel',pinch,{passive:false});
  viewport.addEventListener('touchstart',beginTouch,{passive:true});
  viewport.addEventListener('touchend',beginTouch,{passive:true});
  viewport.addEventListener('touchcancel',beginTouch,{passive:true});
  viewport.addEventListener('touchmove',moveTouch,{passive:false});
  return()=>{
   viewport.removeEventListener('wheel',pinch);
   viewport.removeEventListener('touchstart',beginTouch);
   viewport.removeEventListener('touchend',beginTouch);
   viewport.removeEventListener('touchcancel',beginTouch);
   viewport.removeEventListener('touchmove',moveTouch);
  };
 },[]);
 useEffect(()=>{
  const node=scroll.current;if(!node)return;
  const observer=new ResizeObserver(([item])=>{setWidth(item.contentRect.width);setHeight(item.contentRect.height);});
  observer.observe(node);return()=>observer.disconnect();
 },[]);
 useEffect(()=>{
  if(!loaded||loaded.prepared)return;
  const abort=new AbortController();
  const signal=abort.signal;
  const pending=new Set<number>(),scans=new Set<number>();
  for(let number=1;number<=loaded.pdf.numPages;number++){
   const status=loaded.findIndex.pageStatus(number);
   if(status==='pending')pending.add(number);
   else if(status==='scan')scans.add(number);
  }
  let worker:Awaited<ReturnType<typeof createPdfOcr>>|undefined;
  let ocrRun:Promise<void>|undefined;
  let refresh:number|undefined;
  let failed=false,ocrFailed=false,prepared=false;
  function publish(complete=false){
   window.clearTimeout(refresh);
   refresh=undefined;
   if(!signal.aborted)setIndexProgress({complete,failed});
  }
  function scheduleResults(){
   refresh??=window.setTimeout(()=>publish(),24);
  }
  function takeNearest(queue:Set<number>){
   let nearest=0,distance=Infinity;
   for(const number of queue){
    const candidate=Math.abs(number-currentPage.current);
    if(candidate>=distance)continue;
    nearest=number;
    distance=candidate;
    if(!distance)break;
   }
   queue.delete(nearest);
   return nearest;
  }
  function startOcr(){
   if(ocrRun||ocrFailed||!scans.size||signal.aborted)return;
   ocrRun=recognizeScans().finally(()=>{
    ocrRun=undefined;
    startOcr();
   });
  }
  async function recognizeScans(){
   if(!loaded)return;
   try{
    if(!worker){
     const startup=createPdfOcr();
     try{worker=await withPdfDeadline(signal,startup);}
     catch(error){
      void startup.then(created=>created.terminate()).catch(()=>{});
      throw error;
     }
    }
    while(scans.size&&!signal.aborted){
     const number=takeNearest(scans);
     const pdfPage=await withPdfDeadline(signal,loaded.pdf.getPage(number));
     const size=pdfPage.getViewport({scale:1,rotation:0});
     const viewport=pdfPage.getViewport({scale:1800/Math.max(size.width,size.height),rotation:0});
     const canvas=document.createElement('canvas');
     canvas.width=Math.ceil(viewport.width);
     canvas.height=Math.ceil(viewport.height);
     const render=pdfPage.render({canvas,viewport});
     let rendering=true;
     try{
      await withPdfDeadline(signal,render.promise);
      rendering=false;
      const words=await withPdfDeadline(signal,readOcrWords(worker,canvas));
      if(signal.aborted)return;
      loaded.findIndex.addOcr(number,words);
      scheduleResults();
     }finally{
      if(rendering)render.cancel();
      canvas.width=canvas.height=0;
     }
    }
   }catch{
    if(signal.aborted)return;
    failed=ocrFailed=true;
    scans.clear();
    scheduleResults();
   }
  }
  async function extractText(){
   if(!loaded)return;
   while(pending.size&&!signal.aborted){
    const number=takeNearest(pending);
    try{
     const content=await withPdfDeadline(signal,loaded.readText(number));
     if(signal.aborted)return;
     const {text}=normalizePdfSearch(content.items.map(item=>item.str||'').join(' '),false);
     loaded.findIndex.addText(number,text);
     if(loaded.findIndex.pageStatus(number)==='scan'&&!ocrFailed){
      scans.add(number);
      startOcr();
     }
    }catch{
     if(signal.aborted)return;
     failed=true;
    }
    scheduleResults();
   }
  }
  void(async()=>{
   try{
    startOcr();
    await Promise.all([extractText(),extractText()]);
    while(ocrRun)await ocrRun;
    prepared=!failed&&!signal.aborted;
    if(searchKey&&prepared)retainPdfFind(searchKey,loaded.findIndex,true);
    publish(true);
   }finally{void worker?.terminate().catch(()=>{});}
  })();
  return()=>{
   abort.abort();
   window.clearTimeout(refresh);
   if(searchKey&&!prepared)retainPdfFind(searchKey,loaded.findIndex,false);
  };
 },[loaded,searchKey]);
 function changeSearch(value:string){
  const next=normalizePdfSearch(value,false).text;
  if(next===term)return;
  setTerm(next);
  setSelected(null);
 }
 function openFind(){
  setFind(true);
  changeSearch(query);
 }
 function closeFind(){
  composing.current=false;
  setFind(false);setTerm('');setSelected(null);
 }
 const selectedPage=selected&&matches.byPage.get(selected.page);
 const activeResult=selectedPage??matches.byPage.values().next().value;
 const activePage=activeResult?.page;
 const activeOccurrence=selectedPage&&selected?Math.min(selected.occurrence,selectedPage.count-1):0;
 const activeIndex=(activeResult?.first??0)+activeOccurrence;
 // Keep the current match selected when results arrive from earlier pages.
 if(activePage!==undefined&&(selected?.page!==activePage||selected.occurrence!==activeOccurrence)){
  setSelected({page:activePage,occurrence:activeOccurrence});
 }
 useEffect(()=>{
  if(activePage)scroll.current?.querySelector('[data-pdf-page="'+activePage+'"]')?.scrollIntoView({block:'start',inline:'nearest'});
 },[activePage]);
 function navigateMatch(step:number){
  if(!matches.total)return;
  if(matches.total===1&&activePage!==undefined){
   const target=scroll.current?.querySelector('[data-pdf-page="'+activePage+'"]');
   const marker=target?.querySelector('[data-match-occurrence="0"]');
   if(page!==activePage)jump(activePage);
   else if(marker)marker.scrollIntoView({block:'nearest',inline:'nearest'});
   else jump(activePage);
   return;
  }
  const next=(activeIndex+step+matches.total)%matches.total;
  for(const {page,first,count} of matches.byPage.values()){
   if(next>=first+count)continue;
   setSelected({page,occurrence:next-first});
   break;
  }
 }
 const count=loaded?.pdf.numPages||0;
 const reportPage=useEffectEvent((number:number)=>onReadingPage?.(number));
 useLayoutEffect(()=>{
  if(!count||initialPage<=1)return;
  const number=Math.min(initialPage,count);
  const frame=requestAnimationFrame(()=>{
   scroll.current?.querySelector('[data-pdf-page="'+number+'"]')?.scrollIntoView({block:'start',inline:'nearest'});
   setPage(number);
  });
  return()=>cancelAnimationFrame(frame);
 },[count,initialPage]);
 useEffect(()=>{if(count)reportPage(Math.min(page,count));},[count,page]);
 const searchComplete=loaded?.prepared||indexProgress.complete;
 function jump(number:number){
  if(!Number.isInteger(number)||number<1||number>count)return;
  scroll.current?.querySelector('[data-pdf-page="'+number+'"]')?.scrollIntoView({block:'start',inline:'nearest'});
  setPage(number);setEntry(null);
 }
 function track(){
  const node=scroll.current;if(!node)return;
  const top=node.getBoundingClientRect().top;
  const visible=[...node.querySelectorAll<HTMLElement>('[data-pdf-page]')].find(item=>item.getBoundingClientRect().bottom>top+24);
  if(visible)setPage(Number(visible.dataset.pdfPage));
 }
 async function follow(destination:Outline['dest']){
  if(!loaded||!destination)return;
  const ref=(typeof destination==='string'?await loaded.pdf.getDestination(destination):destination)?.[0];
  if(ref==null)return;
  jump((typeof ref==='number'?ref:await loaded.pdf.getPageIndex(ref))+1);
 }
 const ratio=rotation%180?1/(loaded?.ratio||1):loaded?.ratio||1;
 const available=Math.max(80,(width-(spread?44:24))/(spread?2:1));
 const pageWidth=Math.round((fit==='page'?Math.min(available,Math.max(80,(height-24)/ratio)):available)*zoom);
 return <section className="ca-pdf-reader" aria-label={title} onCopy={event=>{if(canManage!==true)event.preventDefault();}} onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='f'){event.preventDefault();openFind();}}}>
  <nav className="ca-pdf-toolbar" aria-label="PDF pages">
   <div className="ca-pdf-toolbar-file">
    <button type="button" aria-label="Pages" title="Toggle thumbnails and outline" aria-expanded={!!side} onClick={()=>setSide(value=>value?null:'pages')}><Icon name="list" size={18}/></button>
    <strong title={filename||title}>{filename||title}</strong>
   </div>
   <div className="ca-pdf-toolbar-controls">
    <button type="button" aria-label="Previous page" title="Previous page" disabled={page<=1} onClick={()=>jump(page-1)}><span aria-hidden="true">‹</span></button>
    <form onSubmit={event=>{event.preventDefault();jump(Number(entry??page));}}>
     <input aria-label="PDF page" title="Type a page number and press Enter" inputMode="numeric" value={entry??page} onChange={event=>setEntry(event.target.value)}/>
     <span> / {count||'…'}</span>{entry!==null?<button type="submit" disabled={!count}>Go</button>:null}
    </form>
    <button type="button" aria-label="Next page" title="Next page" disabled={!count||page>=count} onClick={()=>jump(page+1)}><span aria-hidden="true">›</span></button>
    <button type="button" aria-label="Zoom out" title="Zoom out" disabled={zoom<=0.5} onClick={()=>setZoom(Math.max(.5,zoom-.25))}>−</button>
    <span className="ca-pdf-zoom">{Math.round(zoom*100)}%</span>
    <button type="button" aria-label="Zoom in" title="Zoom in" disabled={zoom>=3} onClick={()=>setZoom(Math.min(3,zoom+.25))}><Icon name="plus" size={18}/></button>
   </div>
   <div className="ca-pdf-toolbar-actions">
    <button type="button" aria-label="Find" title="Find in PDF" aria-expanded={find} onClick={find?closeFind:openFind}><Icon name="search" size={18}/></button>
    <details><summary aria-label="More options" title="More options"><Icon name="more" size={18}/></summary><div className="ca-pdf-more">
     <button type="button" onClick={()=>setRotation((rotation+90)%360)}>Rotate clockwise</button>
     <button type="button" aria-pressed={spread} onClick={()=>{setSpread(!spread);setZoom(1);setFit('width');}}>Two-page view</button>
     <button type="button" onClick={()=>{setFit(fit==='width'?'page':'width');setZoom(1);}}>{fit==='width'?'Fit page':'Fit width'}</button>
     {resourceAi&&<button type="button" aria-expanded={asking} onClick={event=>{event.currentTarget.closest('details')?.removeAttribute('open');setAsking(!asking);}}>Ask this PDF</button>}
     {actions}
     {canManage===true&&ownerActions}
    </div></details>
    {close}
   </div>
  </nav>
  {asking&&resourceAi&&<PdfQuestion {...resourceAi} page={page} onPage={jump}/>}
  {find?<form className="ca-pdf-find" onSubmit={event=>{event.preventDefault();if(!composing.current)changeSearch(query);}}>
   <input aria-label="Find in PDF" placeholder="Find in PDF" autoFocus value={query} maxLength={150}
    onChange={event=>{const value=event.target.value;setQuery(value);if(!composing.current)changeSearch(value);}}
    onCompositionStart={()=>{composing.current=true;}}
    onCompositionEnd={event=>{composing.current=false;changeSearch(event.currentTarget.value);}}
    onKeyDown={event=>{if(event.key==='Escape'&&!composing.current){event.preventDefault();closeFind();}}}/>
   <button type="submit" aria-label="Search" title="Search" disabled={!loaded}><Icon name="search" size={16}/></button>
   <span role="status">{term?(matches.total?(activeIndex+1)+' of '+matches.total+(!searchComplete?' · Searching…':''):searchComplete?'0 matches':'Searching…')+(indexProgress.failed?' · Some pages unavailable':''):''}</span>
   {matches.total?<><button type="button" aria-label="Previous match" title="Previous match" onClick={()=>navigateMatch(-1)}>↑</button><button type="button" aria-label="Next match" title="Next match" onClick={()=>navigateMatch(1)}>↓</button></>:null}
   <button type="button" aria-label="Close Find" title="Close Find" onClick={closeFind}><Icon name="close" size={16}/></button>
  </form>:null}
  <div className="ca-pdf-body">
   {side&&loaded?<aside className="ca-pdf-sidebar" aria-label="PDF navigation"><div className="ca-pdf-sidebar-tabs"><button type="button" aria-pressed={side==='pages'} onClick={()=>setSide('pages')} aria-label="Thumbnails" title="Thumbnails"><Icon name="image" size={18}/></button><button type="button" aria-pressed={side==='outline'} onClick={()=>setSide('outline')} aria-label="Outline" title="Outline"><Icon name="outline" size={18}/></button></div>
   {side==='outline'?outline.length?<OutlineList entries={outline} onOpen={dest=>void follow(dest).catch(()=>setError('This outline entry could not open.'))}/>:<p>No document outline.</p>:Array.from({length:count},(_,index)=><button type="button" className="ca-pdf-thumbnail" aria-current={page===index+1?'page':undefined} key={index} onClick={()=>jump(index+1)}><Page pdf={loaded} number={index+1} width={148} ratio={loaded.ratio} rotation={0} thumbnail/><span>{index+1}</span></button>)}</aside>:null}
   <div ref={scroll} data-current-page={page} style={{touchAction:'pan-x pan-y'}} className={'ca-pdf-scroll'+(spread?' ca-pdf-spread':'')} onScroll={track}>
    {error?<p role="alert">{error}</p>:null}{!loaded&&!error?<p role="status">Opening PDF page…</p>:null}
    {loaded?Array.from({length:count},(_,index)=>{
     const number=index+1, result=matches.byPage.get(number);
     return <Page pdf={loaded} number={number} key={number} width={pageWidth} ratio={ratio} rotation={rotation}
      term={result?term:undefined} ocr={result?.ocr} activeMatch={activePage===number?activeOccurrence:undefined}/>;
    }):null}
   </div>
  </div>
 </section>;
}

function OutlineList({entries,onOpen}:{entries:Outline[];onOpen:(dest:Outline['dest'])=>void}){
 return <ul>{entries.map((entry,index)=><li key={index}><button type="button" disabled={!entry.dest} onClick={()=>onOpen(entry.dest)}>{entry.title}</button>{entry.items.length?<OutlineList entries={entry.items} onOpen={onOpen}/>:null}</li>)}</ul>;
}
const Page=memo(function Page({pdf,number,width,ratio,rotation,thumbnail=false,term='',ocr,activeMatch}:{pdf:Loaded;number:number;width:number;ratio:number;rotation:number;thumbnail?:boolean;term?:string;ocr?:OcrText;activeMatch?:number}){
 const root=useRef<HTMLDivElement>(null),canvas=useRef<HTMLCanvasElement>(null),text=useRef<HTMLDivElement>(null);
 const textMap=useRef<{container:HTMLElement;content:string;nodes:{node:Text;start:number;end:number}[];normalized:string;offsets:number[]}|null>(null);
 const [textRevision,setTextRevision]=useState(0);
 const [visible,setVisible]=useState(number===1&&!thumbnail),[actualRatio,setRatio]=useState<number|null>(null),[error,setError]=useState(false);
 const ocrBoxes=useMemo(()=>visible&&ocr&&term?findOcrBoxes(ocr,term):undefined,[visible,ocr,term]);
 useEffect(()=>{
  const node=root.current;if(!node)return;
  const observer=new IntersectionObserver(([entry])=>setVisible(entry.isIntersecting),{root:node.closest(thumbnail?'.ca-pdf-sidebar':'.ca-pdf-scroll'),rootMargin:'350px'});
  observer.observe(node);return()=>observer.disconnect();
 },[thumbnail]);
 useEffect(()=>{
  if(!visible){textMap.current=null;return;}
  let active=true,render:ReturnType<PdfPage['render']>|undefined,layer:Layer|undefined;
  void(async()=>{
   const page=await pdf.pdf.getPage(number);if(!active||!canvas.current)return;
   const textContent=thumbnail?undefined:pdf.readText(number);
   const natural=page.getViewport({scale:1,rotation}),scale=width/natural.width;
   const viewport=page.getViewport({scale,rotation});
   const density=Math.min(devicePixelRatio||1,2,Math.sqrt(4000000/(viewport.width*viewport.height)));
   const target=document.createElement('canvas'),pixels=page.getViewport({scale:scale*density,rotation});
   target.width=Math.ceil(pixels.width);target.height=Math.ceil(pixels.height);
   render=page.render({canvas:target,viewport:pixels});
   await render.promise;if(!active||!canvas.current)return;
   setRatio(natural.height/natural.width);setError(false);
   canvas.current.width=target.width;canvas.current.height=target.height;canvas.current.getContext('2d')?.drawImage(target,0,0);
   if(textContent&&text.current){
    const content=await textContent;if(!active||!text.current)return;
    textMap.current=null;
    text.current.replaceChildren();
    text.current.style.setProperty('--total-scale-factor',String(viewport.scale));
    layer=new pdf.engine.TextLayer({textContentSource:content,container:text.current,viewport});
    await layer.render();if(active)setTextRevision(value=>value+1);
   }
  })().catch(()=>{if(active)setError(true);});
  return()=>{active=false;render?.cancel();layer?.cancel();};
 },[pdf,number,width,rotation,visible,thumbnail]);
 useEffect(()=>{
  const container=text.current;if(!container||!visible||!term||ocrBoxes)return;
  const bounds=container.getBoundingClientRect();
  if(!bounds.width||!bounds.height)return;
  if(textMap.current?.container!==container){
   const nodes: {node:Text;start:number;end:number}[]=[];
   const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
   let content='';
   while(walker.nextNode()){
    const node=walker.currentNode as Text;
    if(!node.length)continue;
    if(content)content+=' ';
    const start=content.length;
    content+=node.data;
    nodes.push({node,start,end:content.length});
   }
   const {text:normalized,offsets}=normalizePdfSearch(content);
   textMap.current={container,content,nodes,normalized,offsets};
  }
  const {content,nodes,normalized,offsets}=textMap.current;
  const markers:HTMLElement[]=[];
  let firstIndex=0,lastIndex=0;
  for(let index=normalized.indexOf(term),occurrence=0;index>=0;index=normalized.indexOf(term,index+term.length),occurrence++){
   const start=offsets[index],lastOffset=offsets[index+term.length-1];
   const end=lastOffset+(content.codePointAt(lastOffset)!>0xffff?2:1);
   while(firstIndex<nodes.length&&nodes[firstIndex].end<=start)firstIndex++;
   lastIndex=Math.max(lastIndex,firstIndex);
   while(lastIndex<nodes.length&&nodes[lastIndex].end<end)lastIndex++;
   const first=nodes[firstIndex],last=nodes[lastIndex];
   if(!first||!last)continue;
   const range=document.createRange();
   range.setStart(first.node,Math.min(first.node.length,Math.max(0,start-first.start)));
   range.setEnd(last.node,Math.min(last.node.length,Math.max(0,end-last.start)));
   for(const rect of range.getClientRects()){
    if(!rect.width||!rect.height)continue;
    const marker=document.createElement('i');
    marker.className='ca-pdf-match';marker.dataset.matchOccurrence=String(occurrence);marker.setAttribute('aria-hidden','true');
    Object.assign(marker.style,{left:(rect.left-bounds.left)+'px',top:(rect.top-bounds.top)+'px',width:rect.width+'px',height:rect.height+'px'});
    markers.push(marker);
   }
  }
  container.append(...markers);
  return()=>markers.forEach(marker=>marker.remove());
 },[term,textRevision,visible,ocrBoxes]);
 useEffect(()=>{
  if(!visible||activeMatch===undefined)return;
  const marker=root.current?.querySelector('[data-match-occurrence="'+activeMatch+'"]');
  const markers=root.current?.querySelectorAll('[data-match-occurrence="'+activeMatch+'"]');
  markers?.forEach(item=>item.setAttribute('data-current-match',''));
  marker?.scrollIntoView({block:'nearest',inline:'nearest'});
  return()=>markers?.forEach(item=>item.removeAttribute('data-current-match'));
 },[activeMatch,term,visible,textRevision,ocrBoxes]);
 return <div ref={root} className="ca-pdf-page" data-pdf-page={thumbnail?undefined:number} data-active-match={activeMatch} style={{width,height:Math.round(width*(actualRatio??ratio))}}>
  {visible?<><canvas ref={canvas} role={thumbnail?undefined:'img'} aria-hidden={thumbnail||undefined} aria-label={thumbnail?undefined:'PDF page '+number}/>{!thumbnail?<div ref={text} className="textLayer"/>:null}</>:null}
  {visible&&ocrBoxes?.flatMap((boxes,occurrence)=>boxes.map((original,index)=>{
   const box=rotateOcrBox(original,rotation);
   return <i key={occurrence+":"+index} className="ca-pdf-match" data-match-occurrence={occurrence} data-ocr-match aria-hidden="true" style={{left:box.left*100+'%',top:box.top*100+'%',width:box.width*100+'%',height:box.height*100+'%'}}/>;
  }))}
  {error&&!thumbnail?<p role="alert">Page {number} could not finish rendering.</p>:null}
 </div>;
});
