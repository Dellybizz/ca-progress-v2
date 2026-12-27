'use client';
import {useEffect,useState,type RefObject} from 'react';
import {lockDocumentScroll} from '@/lib/design/scroll-lock';

/** Native fullscreen, with the same in-page fallback and Escape behavior for non-video surfaces. */
export function useViewerFullscreen(host:RefObject<HTMLElement|null>){
 const [fullscreen,setFullscreen]=useState(false),[expanded,setExpanded]=useState(false);
 useEffect(()=>{
  const element=host.current;
  const sync=()=>setFullscreen(Boolean(element&&document.fullscreenElement===element));
  sync();
  document.addEventListener('fullscreenchange',sync);
  return()=>{document.removeEventListener('fullscreenchange',sync);if(element&&document.fullscreenElement===element)void document.exitFullscreen().catch(()=>{});};
 },[host]);
 useEffect(()=>{
  if(!expanded)return;
  const scrollLock=lockDocumentScroll(document);
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&scrollLock.isTop()&&!event.defaultPrevented){event.preventDefault();event.stopPropagation();setExpanded(false);}};
  document.addEventListener('keydown',escape,true);
  return()=>{document.removeEventListener('keydown',escape,true);scrollLock.release();};
 },[expanded]);
 async function toggleFullscreen(){
  if(expanded){setExpanded(false);return;}
  if(!host.current)return;
  if(document.fullscreenElement===host.current){try{await document.exitFullscreen();}catch{}return;}
  if(host.current?.requestFullscreen){try{await host.current.requestFullscreen();return;}catch{/* Responsive fallback. */}}
  setExpanded(true);
 }
 return {fullscreen,expanded,toggleFullscreen};
}
