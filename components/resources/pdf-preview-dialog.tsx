'use client';

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Icon} from '@/components/ui/icon';

/** Document presentation only: the PDF engine and its page state stay mounted. */
export function PdfPreviewDialog({title,onClose,closeLabel="Close PDF preview",children}:{title:string;onClose:()=>void;closeLabel?:string;children:(controls:{windowAction:ReactNode;close:ReactNode})=>ReactNode}){
 const dialog=useRef<HTMLDialogElement>(null);
 const timer=useRef<number|undefined>(undefined);
 const closingRef=useRef(false);
 const backdropPress=useRef(false);
 const [windowed,setWindowed]=useState(true);
 const [closing,setClosing]=useState(false);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement;
  element.showModal();
  return()=>{window.clearTimeout(timer.current);if(element.open)element.close();if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});};
 },[]);
 function requestClose(){
  if(closingRef.current)return;
  closingRef.current=true;
  if(document.fullscreenElement||window.matchMedia('(prefers-reduced-motion: reduce)').matches||dialog.current?.closest('[data-reduce-motion=true]')){onClose();return;}
  setClosing(true);
  timer.current=window.setTimeout(onClose,180);
 }
 const label=windowed?'Expand PDF preview':'Restore smaller PDF preview';
 const windowAction=<button type="button" className="ca-pdf-window-toggle" aria-label={label} title={label} aria-pressed={!windowed} disabled={closing} onClick={()=>setWindowed(value=>!value)}><span className="ca-photo-window-glyph" aria-hidden="true"/></button>;
 const close=<button type="button" aria-label={closeLabel} title={closeLabel} onClick={requestClose}><Icon name="close" size={18}/></button>;
 return <dialog ref={dialog} className="ca-pdf-dialog" data-windowed={windowed} data-closing={closing} aria-label={`PDF preview: ${title}`}
  onCancel={event=>{event.preventDefault();if(!document.fullscreenElement)requestClose();}}
  onPointerDown={event=>{backdropPress.current=event.target===event.currentTarget;}}
  onClick={event=>{if(backdropPress.current&&event.target===event.currentTarget)requestClose();backdropPress.current=false;}}>
  {children({windowAction,close})}
 </dialog>;
}
