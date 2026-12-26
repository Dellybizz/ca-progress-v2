'use client';

/* eslint-disable @next/next/no-img-element */
import {useCallback,useEffect,useRef,useState,type KeyboardEvent,type MouseEvent,type PointerEvent,type ReactNode} from 'react';
import {ViewerHeader,ViewerSidebar,ViewerTool,ViewerZoomControls,ViewerState} from './viewer-chrome';
import {useViewerFullscreen} from './use-viewer-fullscreen';
import {ViewerFullscreenButton} from './viewer-fullscreen-button';
import {useViewerTiming} from './use-viewer-timing';
import {canPan,clampPose,fitPhoto,fitScale,initialPhotoPose,rotatePhoto,zoomPhoto,type PhotoPose,type Point,type Size} from '@/lib/resources/photo-geometry';

type PhotoProps={
 source:string;title:string;filename?:string;close?:ReactNode;ownerActions?:ReactNode;thumbnail?:string;previewKey?:string;
 sourceError?:string;onRetry?:()=>void;recovery?:ReactNode;compact?:boolean;
};
const emptySize:Size={width:0,height:0};
const midpoint=(a:Point,b:Point)=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const distance=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);

export function UniversalPhotoViewer(props:PhotoProps){
 return <PhotoPreview key={props.previewKey??props.source} {...props}/>;
}

function PhotoPreview({source,title,filename,close,ownerActions,sourceError,onRetry,recovery,thumbnail,compact=false}:PhotoProps){
 const host=useRef<HTMLElement>(null),stage=useRef<HTMLDivElement>(null);
 const imageSize=useRef<Size>(emptySize),stageSize=useRef<Size>(emptySize),pose=useRef<PhotoPose>(initialPhotoPose);
 const pointers=useRef(new Map<number,Point>());
 const [view,setView]=useState<PhotoPose>(initialPhotoPose),[size,setSize]=useState<Size>(emptySize),[viewport,setViewport]=useState<Size>(emptySize);
 const [loaded,setLoaded]=useState(false),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 const [dragging,setDragging]=useState(false);
 const [displayedThumbnail,setDisplayedThumbnail]=useState('');
 useEffect(()=>{
  if(!thumbnail)return;
  let active=true;
  const image=new Image();
  image.src=thumbnail;
  void image.decode().then(()=>{if(active)setDisplayedThumbnail(thumbnail);}).catch(()=>{});
  return()=>{active=false;};
 },[thumbnail]);
 const {fullscreen,expanded,toggleFullscreen}=useViewerFullscreen(host);
 const ready=loaded&&!failed&&!sourceError;
 const hasThumbnail=Boolean(thumbnail&&thumbnail===displayedThumbnail&&!sourceError&&!failed);
 useViewerTiming('photo',attempt,{source:Boolean(source),'first-content':ready||hasThumbnail,'thumbnail-visible':hasThumbnail,controls:ready,error:failed||Boolean(sourceError)});
 const update=useCallback((next:PhotoPose)=>{
  pose.current=next;setView(next);
 },[]);
 const constrain=useCallback((next:PhotoPose)=>update(clampPose(next,imageSize.current,stageSize.current)),[update]);
 const zoom=useCallback((factor:number,anchor?:Point,destination?:Point)=>{
  if(!imageSize.current.width)return;
  update(zoomPhoto(pose.current,imageSize.current,stageSize.current,pose.current.scale*factor,anchor,destination));
 },[update]);
 const fit=()=>update(fitPhoto(pose.current,imageSize.current,stageSize.current));
 const actual=()=>update(zoomPhoto(pose.current,imageSize.current,stageSize.current,1));
 const rotate=(turn:number)=>update(rotatePhoto(pose.current,imageSize.current,stageSize.current,turn));

 useEffect(()=>{
  const element=stage.current;if(!element)return;
  const observer=new ResizeObserver(entries=>{
   const rect=entries[0]?.contentRect;if(!rect)return;
   stageSize.current={width:rect.width,height:rect.height};setViewport(stageSize.current);
   if(imageSize.current.width)constrain(pose.current);
  });
  observer.observe(element);
  // A non-passive wheel listener prevents the page from scrolling while zooming the photo.
  const wheel=(event:WheelEvent)=>{
   if(!imageSize.current.width)return;
   event.preventDefault();
   const rect=element.getBoundingClientRect();
   const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?rect.height:1);
   zoom(Math.exp(-Math.max(-240,Math.min(240,delta))*.0025),{x:event.clientX-rect.left-rect.width/2,y:event.clientY-rect.top-rect.height/2});
  };
  element.addEventListener('wheel',wheel,{passive:false});
  return()=>{observer.disconnect();element.removeEventListener('wheel',wheel);};
 },[constrain,zoom]);
 const point=(event:PointerEvent<HTMLDivElement>)=>{
  const rect=event.currentTarget.getBoundingClientRect();
  return {x:event.clientX-rect.left-rect.width/2,y:event.clientY-rect.top-rect.height/2};
 };
 function start(event:PointerEvent<HTMLDivElement>){
  if(!ready||event.pointerType==='mouse'&&event.button!==0||pointers.current.size>=2||(event.target instanceof Element&&event.target.closest('button,a')))return;
  event.currentTarget.focus({preventScroll:true});
  event.currentTarget.setPointerCapture(event.pointerId);
  pointers.current.set(event.pointerId,point(event));setDragging(true);
 }
 function move(event:PointerEvent<HTMLDivElement>){
  const before=pointers.current.get(event.pointerId);if(!before)return;
  const next=point(event),other=[...pointers.current.entries()].find(([id])=>id!==event.pointerId)?.[1];
  pointers.current.set(event.pointerId,next);
  if(other){
   const oldDistance=distance(before,other);
   if(oldDistance>2)zoom(distance(next,other)/oldDistance,midpoint(before,other),midpoint(next,other));
  }else if(canPan(pose.current,imageSize.current,stageSize.current)){
   constrain({...pose.current,fit:false,x:pose.current.x+next.x-before.x,y:pose.current.y+next.y-before.y});
  }
 }
 function stop(event:PointerEvent<HTMLDivElement>){
  pointers.current.delete(event.pointerId);
  if(event.currentTarget.hasPointerCapture(event.pointerId))event.currentTarget.releasePointerCapture(event.pointerId);
  if(!pointers.current.size)setDragging(false);
 }
 function doubleClick(event:MouseEvent<HTMLDivElement>){
  if(!ready)return;
  const rect=event.currentTarget.getBoundingClientRect(),anchor={x:event.clientX-rect.left-rect.width/2,y:event.clientY-rect.top-rect.height/2};
  if(pose.current.scale>fitScale(imageSize.current,stageSize.current,pose.current.rotation)+.01)fit();
  else zoom(Math.max(2,1/pose.current.scale),anchor);
 }
 function keyboard(event:KeyboardEvent<HTMLDivElement>){
  if(!ready||event.target!==event.currentTarget||event.ctrlKey||event.metaKey||event.altKey)return;
  switch(event.key){
   case '+':case '=':zoom(1.25);break;
   case '-':zoom(.8);break;
   case '0':fit();break;
   case '1':actual();break;
   case 'r':case 'R':rotate(event.shiftKey?-90:90);break;
   case 'f':case 'F':void toggleFullscreen();break;
   case 'ArrowLeft':constrain({...pose.current,x:pose.current.x+48});break;
   case 'ArrowRight':constrain({...pose.current,x:pose.current.x-48});break;
   case 'ArrowUp':constrain({...pose.current,y:pose.current.y+48});break;
   case 'ArrowDown':constrain({...pose.current,y:pose.current.y-48});break;
   default:return;
  }
  event.preventDefault();
 }
 function retry(){
  if(onRetry){onRetry();return;}
  imageSize.current=emptySize;setSize(emptySize);setLoaded(false);setFailed(false);update(initialPhotoPose);setAttempt(n=>n+1);
 }
 const minimum=fitScale(size,viewport,view.rotation),percent=Math.round(view.scale*100),pannable=canPan(view,size,viewport);
 return <section ref={host} className={`ca-viewer-shell ca-universal-photo ca-photo-v2${compact?' ca-photo-v2--compact':''}`} data-viewer-expanded={expanded} data-expanded={expanded} aria-label={`Photo viewer: ${title}`}>
  <ViewerHeader title={filename||title} detail={ready?`${size.width} × ${size.height} px`:undefined} close={close} actions={<>{ownerActions}<ViewerFullscreenButton active={fullscreen||expanded} disabled={!ready} onToggle={toggleFullscreen}/></>}/>
  <div className="ca-viewer-body">
   <ViewerSidebar label="Photo tools">
    <ViewerZoomControls percent={percent} disabled={!ready} canZoomIn={view.scale<4} canZoomOut={view.scale>minimum+.0001} onZoom={value=>update(zoomPhoto(pose.current,imageSize.current,stageSize.current,value/100))} onZoomIn={()=>zoom(1.25)} onZoomOut={()=>zoom(.8)} onFit={fit}/>
    <span className="ca-viewer-divider" aria-hidden="true"/>
    <button type="button" className="ca-viewer-tool" aria-label="Actual size" title="Actual size (1)" disabled={!ready} aria-pressed={ready&&!view.fit&&Math.abs(view.scale-1)<.001} onClick={actual}>1:1</button>
    <ViewerTool name="rotateCounterClockwise" label="Rotate left (Shift+R)" disabled={!ready} onClick={()=>rotate(-90)}/>
    <ViewerTool name="rotateClockwise" label="Rotate right (R)" disabled={!ready} onClick={()=>rotate(90)}/>
   </ViewerSidebar>
  <div ref={stage} className="ca-photo-v2-stage" tabIndex={0} aria-label="Image area. Scroll or pinch to zoom, drag to pan. Keyboard: plus, minus, zero to fit, one for actual size, R to rotate." data-pan={pannable} data-dragging={dragging} onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onDoubleClick={doubleClick} onKeyDown={keyboard}>
   {hasThumbnail&&!ready&&<div role="img" aria-label={title} style={{position:'absolute',inset:0,backgroundImage:`url(${thumbnail})`,backgroundPosition:'center',backgroundSize:'contain',backgroundRepeat:'no-repeat',pointerEvents:'none'}}/>}
   {source&&!failed&&!sourceError&&<img key={attempt} src={source} alt={title} draggable={false} className="ca-photo-v2-image" data-loaded={loaded} style={{width:size.width||undefined,height:size.height||undefined,visibility:loaded?'visible':'hidden',transform:`translate(-50%, -50%) translate(${view.x}px, ${view.y}px) rotate(${view.rotation}deg) scale(${view.scale})`}} onLoad={event=>{
    const next={width:event.currentTarget.naturalWidth,height:event.currentTarget.naturalHeight};imageSize.current=next;setSize(next);setLoaded(true);setFailed(false);update(fitPhoto(initialPhotoPose,next,stageSize.current));
   }} onError={()=>{imageSize.current=emptySize;setLoaded(false);setFailed(true);}}/>}
   {!ready&&!hasThumbnail&&<div className="ca-photo-v2-state" onPointerDown={event=>event.stopPropagation()}>
    <ViewerState loadingLabel="Loading photo" error={sourceError||(failed?'Unable to display this photo.':undefined)} retry={onRetry||source?retry:undefined} recovery={recovery}/>
   </div>}
  </div>
  </div>
 </section>;
}
