'use client';
import {useEffect,useState,type RefObject} from 'react';

/** Native fullscreen, with the same in-page fallback and Escape behavior for non-video surfaces. */
export function useViewerFullscreen(host:RefObject<HTMLElement|null>){
 const [fullscreen,setFullscreen]=useState(false),[expanded,setExpanded]=useState(false);
 useEffect(()=>{
  const element=host.current;
  const sync=()=>setFullscreen(document.fullscreenElement===element);
  document.addEventListener('fullscreenchange',sync);
  return()=>{document.removeEventListener('fullscreenchange',sync);if(element&&document.fullscreenElement===element)void document.exitFullscreen().catch(()=>{});};
 },[host]);
 useEffect(()=>{
  if(!expanded)return;
  const previous=document.body.style.overflow;document.body.style.overflow='hidden';
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();setExpanded(false);}};
  document.addEventListener('keydown',escape,true);
  return()=>{document.removeEventListener('keydown',escape,true);document.body.style.overflow=previous;};
 },[expanded]);
 async function toggleFullscreen(){
  if(expanded){setExpanded(false);return;}
  if(document.fullscreenElement===host.current){try{await document.exitFullscreen();}catch{}return;}
  if(host.current?.requestFullscreen){try{await host.current.requestFullscreen();return;}catch{/* Responsive fallback. */}}
  setExpanded(true);
 }
 return {fullscreen,expanded,toggleFullscreen};
}
