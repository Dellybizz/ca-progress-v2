'use client';

import {useEffect,useRef,useState} from 'react';
import {Icon} from '@/components/ui/icon';
import styles from './academic-catalogue.module.css';

type Viewport={width:number;height:number};
type PdfPage={
 getViewport(options:{scale:number}):Viewport;
 render(options:{canvas:HTMLCanvasElement;viewport:Viewport}):{promise:Promise<void>;cancel():void};
};
type Engine={
 getDocument(options:Record<string,unknown>):{
  promise:Promise<{getPage(number:number):Promise<PdfPage>}>;
  destroy():Promise<void>;
 };
};

// Keep PDF parsing bounded even when many covers enter the viewport together.
let pending=Promise.resolve();
function queueCover(work:()=>Promise<void>){
 pending=pending.then(work).catch(()=>{});
}

export function PdfCover({source,className=""}:{source?:string;className?:string}){
 const frame=useRef<HTMLSpanElement>(null);
 const canvas=useRef<HTMLCanvasElement>(null);
 const [renderedSource,setRenderedSource]=useState<string>();
 const ready=Boolean(source&&renderedSource===source);

 useEffect(()=>{
  const box=frame.current, surface=canvas.current;
  if(!source||!box||!surface)return;
  let active=true;
  let stop:(()=>void)|undefined;

  const load=()=>queueCover(async()=>{
   if(!active)return;
   const path='/resource-preview/pdfjs.mjs';
   const engine=await import(/* webpackIgnore: true */ path) as Engine;
   if(!active)return;
   (engine as typeof engine & {GlobalWorkerOptions:{workerSrc:string}}).GlobalWorkerOptions.workerSrc='/resource-preview/pdf.worker.min.mjs';
   const task=engine.getDocument({url:source,wasmUrl:new URL("/resource-preview/wasm/",window.location.origin).href,useWorkerFetch:true,rangeChunkSize:65536,
    disableAutoFetch:true,disableStream:true,maxImageSize:24000000,isEvalSupported:false,useSystemFonts:true});
   let cancelRender:(()=>void)|undefined;
   let timeout:number|undefined;
   let cancelWait:(()=>void)|undefined;
   stop=()=>{cancelRender?.();cancelWait?.();};
   try{
    const render=async()=>{
     const pdf=await task.promise;
     if(!active)return;
     const page=await pdf.getPage(1);
     if(!active)return;
     const size=page.getViewport({scale:1});
     const longest=Math.max(size.width,size.height);
     if(!Number.isFinite(longest)||size.width<=0||size.height<=0)return;
     const viewport=page.getViewport({scale:220/longest});
     surface.width=Math.ceil(viewport.width);
     surface.height=Math.ceil(viewport.height);
     const job=page.render({canvas:surface,viewport});
     cancelRender=()=>job.cancel();
     await job.promise;
     if(active)setRenderedSource(source);
    };
    await Promise.race([render(),new Promise<void>(resolve=>{
     cancelWait=resolve;
     timeout=window.setTimeout(()=>{active=false;stop?.();},15000);
    })]);
   }finally{
    window.clearTimeout(timeout);
    stop=undefined;
    await task.destroy().catch(()=>{});
   }
  });
  const observer=new IntersectionObserver(([entry])=>{
   if(!entry.isIntersecting)return;
   observer.disconnect();
   load();
  });
  observer.observe(box);
  return()=>{active=false;observer.disconnect();stop?.();};
 },[source]);

 return <span ref={frame} className={className ? styles.cover+" "+className : styles.cover} aria-hidden="true">
  {!ready&&<Icon name="notes" size={18}/>}
  <canvas ref={canvas} hidden={!ready}/>
 </span>;
}
