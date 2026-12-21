'use client';

/* eslint-disable @next/next/no-img-element */
import {useEffect,useRef,useState,type ReactNode} from 'react';
import type PhotoSwipe from 'photoswipe';
import {Icon} from '@/components/ui/icon';

const inlineModule='/viewers/photo/viewerjs-1.11.7.js';
const fullscreenModule='/viewers/photo/photoswipe-5.4.4.js';

type PhotoProps={
 source:string;
 title:string;
 filename?:string;
 close?:ReactNode;
 ownerActions?:ReactNode;
 sourceError?:string;
 onRetry?:()=>void;
 recovery?:ReactNode;
};
type InlineViewer=InstanceType<typeof import('viewerjs')['default']>;

export function UniversalPhotoViewer(props:PhotoProps){
 return <PhotoPreview key={props.source} {...props}/>;
}

function PhotoPreview({source,title,filename,close,ownerActions,sourceError,onRetry,recovery}:PhotoProps){
 const inline=useRef<InlineViewer|null>(null);
 const [toolsReady,setToolsReady]=useState(false);
 const image=useRef<HTMLImageElement>(null);
 const fullscreen=useRef<PhotoSwipe|null>(null);
 const mounted=useRef(false);
 const opening=useRef(false);
 const [loaded,setLoaded]=useState(false);
 const [failed,setFailed]=useState(false);
 const [fullscreenError,setFullscreenError]=useState(false);

 useEffect(()=>{
  mounted.current=true;
  return()=>{
   mounted.current=false;
   fullscreen.current?.destroy();
  };
 },[]);

 useEffect(()=>{
  if(!loaded||failed)return;
  const target=image.current;
  if(!target)return;
  let active=true;
  let viewer:InlineViewer|undefined;
  void (import(/* webpackIgnore: true */ inlineModule) as Promise<typeof import('viewerjs')>).then(({default:Viewer})=>{
   if(!active)return;
   viewer=new Viewer(target,{
    inline:true,
    navbar:false,
    title:false,
    button:false,
    fullscreen:false,
    minHeight:320,
    toolbar:false,
    initialCoverage:1,
    viewed:()=>{if(active)setToolsReady(true);},
   });
   inline.current=viewer;
  }).catch(()=>{
   // Keep the original inline image available if the enhancement fails.
  });
  return()=>{active=false;inline.current=null;viewer?.destroy();};
 },[loaded,failed]);

 async function openFullscreen(){
  const target=image.current;
  if(!target?.naturalWidth||!target.naturalHeight||opening.current||fullscreen.current)return;
  opening.current=true;
  setFullscreenError(false);
  try{
   const {default:PhotoSwipe}=await import(/* webpackIgnore: true */ fullscreenModule) as typeof import('photoswipe');
   if(!mounted.current)return;
   const gallery=new PhotoSwipe({
    dataSource:[{src:source,width:target.naturalWidth,height:target.naturalHeight,alt:title}],
    loop:false,
    wheelToZoom:true,
    showHideAnimationType:'none',
   });
   fullscreen.current=gallery;
   gallery.on('destroy',()=>{if(fullscreen.current===gallery)fullscreen.current=null;});
   gallery.init();
  }catch{
   fullscreen.current?.destroy();
   if(mounted.current)setFullscreenError(true);
  }finally{
   opening.current=false;
  }
 }

 return <section className="ca-universal-photo" aria-label={`Photo viewer: ${title}`}>
  <header className="ca-photo-viewer-header">
   <strong title={filename||title}>{filename||title}</strong>
   <div className="ca-photo-viewer-actions">
    {ownerActions}
    <button type="button" aria-label="Open full-screen photo" title="Open full-screen photo" disabled={!loaded||failed} onClick={()=>void openFullscreen()}>
     <Icon name="expand" size={18}/>
    </button>
    {close}
   </div>
  </header>
  <div className="ca-photo-viewer-body">
   <nav className="ca-photo-viewer-tools" aria-label="Photo tools">
    <button type="button" title="Zoom out" aria-label="Zoom out" disabled={!toolsReady} onClick={()=>inline.current?.zoom(-.2)}>−</button>
    <button type="button" title="Zoom in" aria-label="Zoom in" disabled={!toolsReady} onClick={()=>inline.current?.zoom(.2)}><Icon name="plus" size={18}/></button>
    <button type="button" title="Fit photo" aria-label="Fit photo" disabled={!toolsReady} onClick={()=>inline.current?.reset()}><Icon name="expand" size={18}/></button>
    <button type="button" title="Rotate left" aria-label="Rotate left" disabled={!toolsReady} onClick={()=>inline.current?.rotate(-90)}>↶</button>
    <button type="button" title="Rotate right" aria-label="Rotate right" disabled={!toolsReady} onClick={()=>inline.current?.rotate(90)}>↷</button>
   </nav>
   <div className="ca-photo-viewer-stage">
    {(sourceError||failed)&&<div className="ca-photo-viewer-status" role="alert">
     <p>{sourceError||'This photo could not be displayed.'}</p>
     {onRetry&&<button type="button" onClick={onRetry}>Retry preview</button>}
     {recovery}
    </div>}
    {!loaded&&!failed&&!sourceError&&<p className="ca-photo-viewer-status" role="status">Loading photo…</p>}
    {fullscreenError&&<p className="ca-photo-viewer-status" role="alert">Full-screen viewing could not start.</p>}
    {source&&!failed&&<img ref={image} src={source} alt={title} draggable={false} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>}
   </div>
  </div>
 </section>;
}
