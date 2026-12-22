'use client';
import {lazy,Suspense,useEffect,useRef} from 'react';
import type {ManagedFile} from '@/lib/resources/file-manager';
import {Icon} from '@/components/ui/icon';

const ResourcePreview=lazy(()=>import('./resource-preview').then(module=>({default:module.ResourcePreview})));

/** Same verified photo surface, mounted over the current folder without navigation. */
export function PhotoFileDialog({file,onClose}:{file:ManagedFile;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null);
 const backdropPress=useRef(false);
 useEffect(()=>{
  const element=dialog.current;
  if(!element)return;
  const previous=document.activeElement;
  element.showModal();
  return()=>{
   if(element.open)element.close();
   if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true});
  };
 },[]);
 return <dialog ref={dialog} className="ca-photo-dialog" aria-label={`Photo preview: ${file.name}`}
  onCancel={event=>{event.preventDefault();if(!document.fullscreenElement&&!event.currentTarget.querySelector('[data-expanded=true]'))onClose();}}
  onPointerDown={event=>{backdropPress.current=event.target===event.currentTarget;}}
  onClick={event=>{if(backdropPress.current&&event.target===event.currentTarget)onClose();backdropPress.current=false;}}>
  <Suspense fallback={<section className="ca-photo-v2 ca-photo-dialog-loading"><header className="ca-photo-v2-header"><div className="ca-photo-v2-file"><strong>{file.filename}</strong></div><div className="ca-photo-v2-actions"><button type="button" aria-label="Close photo preview" title="Close photo preview" onClick={onClose}><Icon name="close" size={18}/></button></div></header><div className="ca-photo-v2-stage"><div className="ca-photo-v2-state" role="status"><div><span className="ca-photo-v2-spinner" aria-hidden="true"/><p>Opening photo…</p></div></div></div></section>}>
   <ResourcePreview id={file.id} title={file.name} filename={file.filename} mimeType="application/octet-stream" canManage={file.canManage} photoOverlay onClosePhoto={onClose}/>
  </Suspense>
 </dialog>;
}
