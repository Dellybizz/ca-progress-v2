'use client';
import {lazy,Suspense,useEffect,useRef,useState,type KeyboardEvent} from 'react';
import type {ManagedFile} from '@/lib/resources/file-manager';
import {Icon} from '@/components/ui/icon';

const ResourcePreview=lazy(()=>import('./resource-preview').then(module=>({default:module.ResourcePreview})));

/** One verified surface over the current folder; browsing never remounts the dialog. */
export function PhotoFileDialog({file,files,onNavigate,onClose}:{file:ManagedFile;files:ManagedFile[];onNavigate?:(file:ManagedFile)=>void;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const backdropPress=useRef(false);
 const closeTimer=useRef<number|undefined>(undefined);
 const closingRef=useRef(false);
 const [index,setIndex]=useState(()=>Math.max(0,files.findIndex(item=>item.key===file.key)));
 const [closing,setClosing]=useState(false);
 const [windowed,setWindowed]=useState(true);
 const current=files[index]??file;
 const previousAvailable=index>0,nextAvailable=index<files.length-1;
 const expanded=()=>Boolean(document.fullscreenElement||dialog.current?.querySelector('[data-expanded=true]'));
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement;
  element.showModal();
  return()=>{
   window.clearTimeout(closeTimer.current);
   if(element.open)element.close();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[]);
 function requestClose(){
  if(closingRef.current)return;
  closingRef.current=true;
  if(expanded()||window.matchMedia('(prefers-reduced-motion: reduce)').matches||dialog.current?.closest('[data-reduce-motion=true]')){onClose();return;}
  setClosing(true);
  closeTimer.current=window.setTimeout(onClose,220);
 }
 function navigate(step:number){
  if(closingRef.current||expanded())return;
  const next=index+step;
  if(next<0||next>=files.length)return;
  setIndex(next);onNavigate?.(files[next]);
 }
 function keyboard(event:KeyboardEvent<HTMLDialogElement>){
  if(event.defaultPrevented||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey||expanded())return;
  if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
  if(event.target instanceof Element&&event.target.closest('input,textarea,select,[contenteditable=true],.ca-photo-v2-stage[data-pan=true]'))return;
  event.preventDefault();event.stopPropagation();navigate(event.key==='ArrowLeft'?-1:1);
 }
 const windowAction=<button type="button" className="ca-photo-window-toggle" aria-label={windowed?'Expand preview':'Restore smaller preview'} title={windowed?'Expand preview':'Restore smaller preview'} aria-pressed={!windowed} disabled={closing} onClick={()=>setWindowed(value=>!value)}><span className="ca-photo-window-glyph" aria-hidden="true"/></button>;
 return <dialog ref={dialog} className="ca-photo-dialog" data-windowed={windowed} data-closing={closing} aria-label={`Photo preview: ${current.name}`}
  onCancel={event=>{event.preventDefault();if(!expanded())requestClose();}}
  onKeyDownCapture={keyboard}
  onAnimationEnd={event=>{if(event.target===event.currentTarget&&event.animationName==='ca-photo-dialog-out'&&closingRef.current){window.clearTimeout(closeTimer.current);onClose();}}}
  onPointerDown={event=>{backdropPress.current=event.target===event.currentTarget;}}
  onClick={event=>{if(backdropPress.current&&event.target===event.currentTarget)requestClose();backdropPress.current=false;}}>
  <Suspense fallback={<section className="ca-photo-v2 ca-photo-v2--contextual ca-photo-dialog-loading"><header className="ca-photo-v2-header"><div className="ca-photo-v2-file"><strong>{current.filename}</strong></div><div className="ca-photo-v2-actions">{windowAction}<button type="button" aria-label="Close photo preview" title="Close photo preview" onClick={requestClose}><Icon name="close" size={18}/></button></div></header><footer className="ca-photo-dialog-tools-placeholder" aria-hidden="true"/><div className="ca-photo-v2-stage"><div className="ca-photo-v2-state" role="status" aria-label="Loading photo"><div><span className="ca-photo-v2-spinner" aria-hidden="true"/></div></div></div></section>}>
   <ResourcePreview key={current.key} id={current.id} title={current.name} filename={current.filename} mimeType="application/octet-stream" canManage={current.canManage} photoOverlay photoWindowAction={windowAction} onClosePhoto={requestClose}/>
  </Suspense>
  {files.length>1&&<nav className="ca-photo-gallery" aria-label="Browse photos">
   <button type="button" className="ca-photo-gallery-prev" aria-label="Previous photo" title="Previous photo (←)" disabled={!previousAvailable||closing} onClick={()=>navigate(-1)}><Icon name="chevron" size={20}/></button>
   <button type="button" className="ca-photo-gallery-next" aria-label="Next photo" title="Next photo (→)" disabled={!nextAvailable||closing} onClick={()=>navigate(1)}><Icon name="chevron" size={20}/></button>
   <span className="ca-photo-gallery-count" role="status" aria-live="polite">{index+1} / {files.length}</span>
  </nav>}
 </dialog>;
}
