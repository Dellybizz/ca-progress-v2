'use client';

/* eslint-disable @next/next/no-img-element */
import {useEffect,useRef,useState} from 'react';
import type PhotoSwipe from 'photoswipe';
import {Icon} from '@/components/ui/icon';

const inlineModule='/viewers/photo/viewerjs-1.11.7.js';
const fullscreenModule='/viewers/photo/photoswipe-5.4.4.js';

export function UniversalPhotoViewer({source,title}:{source:string;title:string}){
 return <PhotoPreview key={source} source={source} title={title}/>;
}

function PhotoPreview({source,title}:{source:string;title:string}){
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
  let viewer:InstanceType<typeof import('viewerjs')['default']>|undefined;
  void (import(/* webpackIgnore: true */ inlineModule) as Promise<typeof import('viewerjs')>).then(({default:Viewer})=>{
   if(!active)return;
   viewer=new Viewer(target,{
    inline:true,
    navbar:false,
    title:false,
    button:false,
    fullscreen:false,
    minHeight:320,
    toolbar:{zoomIn:1,zoomOut:1,oneToOne:1,reset:1,rotateLeft:1,rotateRight:1},
   });
  }).catch(()=>{
   // Keep the original inline image available if the enhancement fails.
  });
  return()=>{active=false;viewer?.destroy();};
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
  <div className="ca-photo-viewer-actions">
   <button type="button" aria-label="Open full-screen photo" title="Open full-screen photo" disabled={!loaded||failed} onClick={()=>void openFullscreen()}>
    <Icon name="expand" size={18}/>
   </button>
  </div>
  {failed&&<p role="alert">This photo could not be displayed.</p>}
  {!loaded&&!failed&&<p role="status">Loading photo…</p>}
  {fullscreenError&&<p role="alert">Full-screen viewing could not start.</p>}
  <div className="ca-photo-viewer-stage" hidden={failed}>
   <img ref={image} src={source} alt={title} draggable={false} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>
  </div>
 </section>;
}
