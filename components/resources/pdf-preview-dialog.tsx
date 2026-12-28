'use client';
import {motionDuration} from "@/lib/design/motion-duration.mjs";
import {lockDocumentScroll} from "@/lib/design/scroll-lock";

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {ViewerIcon} from '@/components/viewers/viewer-icon';
import {warmPdfRuntime} from '@/lib/resources/pdf-viewer-loader';

/** Document presentation only: the PDF engine and its page state stay mounted. */
export function PdfPreviewDialog({title,onClose,closeLabel="Close PDF preview",children}:{title:string;onClose:()=>void;closeLabel?:string;children:(controls:{close:ReactNode})=>ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 const timer=useRef<number|undefined>(undefined);
 const closingRef=useRef(false);
 const backdropPress=useRef(false);
 const [closing,setClosing]=useState(false);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement;
  warmPdfRuntime();
  element.showModal();
  const scrollLock=lockDocumentScroll(element.ownerDocument);
  return()=>{scrollLock.release();window.clearTimeout(timer.current);if(element.open)element.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 function requestClose(){
  if(closingRef.current)return;
  closingRef.current=true;
  if(document.fullscreenElement||window.matchMedia('(prefers-reduced-motion: reduce)').matches||dialog.current?.closest('[data-reduce-motion=true]')){onClose();return;}
  setClosing(true);
  timer.current=window.setTimeout(onClose,motionDuration(dialog.current??document.documentElement,"feedback")+20);
 }
 const close=<button type="button" aria-label={closeLabel} title={closeLabel} onClick={requestClose}><ViewerIcon name="x" size={18}/></button>;
 return <dialog ref={dialog} className="ca-pdf-dialog" data-windowed="true" data-closing={closing} aria-label={`PDF preview: ${title}`}
  onCancel={event=>{event.preventDefault();if(!document.fullscreenElement&&!dialog.current?.querySelector('[data-pdf-expanded=true]'))requestClose();}}
  onPointerDown={event=>{backdropPress.current=event.target===event.currentTarget;}}
  onClick={event=>{if(backdropPress.current&&event.target===event.currentTarget)requestClose();backdropPress.current=false;}}>
  {children({close})}
 </dialog>;
}
