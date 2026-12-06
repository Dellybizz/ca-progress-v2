'use client';

import {useEffect,useRef,useState} from 'react';

type Viewport={width:number;height:number};
type Render={promise:Promise<void>;cancel():void};
type DocumentTask={promise:Promise<{getPage(page:number):Promise<{
 getViewport(options:{scale:number}):Viewport;
 render(options:{canvas:HTMLCanvasElement;viewport:Viewport}):Render;
}>}>;destroy():Promise<void>};

export function ResourcePdfCover({source,className}:{source:string;className:string}){
 const frame=useRef<HTMLSpanElement>(null);
 const canvas=useRef<HTMLCanvasElement>(null);
 const [ready,setReady]=useState(false);

 useEffect(()=>{
  const host=frame.current, surface=canvas.current;
  if(!host||!surface)return;
  let active=true;
  let task:DocumentTask|undefined;
  let render:Render|undefined;
  const observer=new IntersectionObserver(([entry])=>{
   if(!entry.isIntersecting)return;
   observer.disconnect();
   void(async()=>{
    const path='/resource-preview/pdfjs.mjs';
    const engine=await import(/* webpackIgnore: true */ path) as {getDocument(options:Record<string,unknown>):DocumentTask};
    if(!active)return;
   (engine as typeof engine & {GlobalWorkerOptions:{workerSrc:string}}).GlobalWorkerOptions.workerSrc='/resource-preview/pdf.worker.min.mjs';
    task=engine.getDocument({url:source,wasmUrl:new URL("/resource-preview/wasm/",window.location.origin).href,useWorkerFetch:true,rangeChunkSize:65536,disableAutoFetch:true,disableStream:true,
      maxImageSize:24000000,isEvalSupported:false,useSystemFonts:true});
    try {
     const pdf=await task.promise;
     if(!active)return;
     const page=await pdf.getPage(1);
     if(!active)return;
     const base=page.getViewport({scale:1});
     const viewport=page.getViewport({scale:Math.min(160/base.width,208/base.height)});
     surface.width=Math.ceil(viewport.width);
     surface.height=Math.ceil(viewport.height);
     render=page.render({canvas:surface,viewport});
     await render.promise;
     if(active)setReady(true);
    } finally {
     const document=task;
     task=undefined;
     render=undefined;
     if(document)await document.destroy();
    }
   })().catch(()=>{ /* Keep the PDF label when the cover is unavailable. */ });
  });
  observer.observe(host);
  return ()=>{
   active=false;
   observer.disconnect();
   render?.cancel();
   const document=task;
   task=undefined;
   if(document)void document.destroy().catch(()=>undefined);
  };
 },[source]);

 return <span ref={frame} className={className} aria-hidden="true">
  {!ready&&<span>PDF</span>}
  <canvas ref={canvas} hidden={!ready}/>
 </span>;
}
