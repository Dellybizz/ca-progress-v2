'use client';

import {useState,type ReactNode} from 'react';
import {useInteractionMotion} from '@/lib/design/interaction-motion';
import {ViewerIcon,type ViewerIconName} from './viewer-icon';

/** Shared filename, command placement and icon treatment, independent of the renderer. */
export function ViewerHeader({title,detail,actions,close}:{title:string;detail?:string;actions?:ReactNode;close?:ReactNode}){
 return <header className="ca-viewer-header">
  <div className="ca-viewer-title"><strong title={title}>{title}</strong>{detail&&<small>{detail}</small>}</div>
  <div className="ca-viewer-actions">{actions}{close}</div>
 </header>;
}
export function ViewerSidebar({label,children}:{label:string;children:ReactNode}){
 return <aside className="ca-viewer-sidebar" aria-label={label}>{children}</aside>;
}
export function ViewerTool({name,label,disabled,pressed,onClick,className='ca-viewer-tool'}:{name:ViewerIconName;label:string;disabled?:boolean;pressed?:boolean;onClick:()=>void;className?:string}){
 const interactionRef=useInteractionMotion<HTMLButtonElement>();
 return <button type="button" ref={interactionRef} className={className} title={label} aria-label={label} disabled={disabled} aria-pressed={pressed} onClick={onClick}><ViewerIcon name={name} size={20}/></button>;
}
export function ViewerZoomControls({percent,disabled,onZoom,onZoomIn,onZoomOut,canZoomIn,canZoomOut,onFit,label='Zoom',fitLabel='Fit to screen'}:{percent:number;disabled?:boolean;onZoom:(value:number)=>void;onZoomIn:()=>void;onZoomOut:()=>void;canZoomIn:boolean;canZoomOut:boolean;onFit:()=>void;label?:string;fitLabel?:string}){
 const [draft,setDraft]=useState<string|null>(null);
 return <div className="ca-viewer-zoom-group" role="group" aria-label={label+' controls'}>
  <form className="ca-pdf-zoom-value" onSubmit={event=>{event.preventDefault();const value=Number((draft??String(percent)).replace(/%$/,''));if(Number.isFinite(value)&&value>0)onZoom(value);setDraft(null);}}>
   <input aria-label={label+' level in percent'} inputMode="decimal" title="Type a percentage and press Enter" disabled={disabled} value={draft??String(percent)} onChange={event=>setDraft(event.target.value)} onBlur={()=>setDraft(null)}/><span aria-hidden="true">%</span>
  </form>
  <ViewerTool name="fitToPage" label={fitLabel} disabled={disabled} onClick={onFit}/>
  <ViewerTool name="zoomOut" label="Zoom out" disabled={disabled||!canZoomOut} onClick={onZoomOut}/>
  <ViewerTool name="zoomIn" label="Zoom in" disabled={disabled||!canZoomIn} onClick={onZoomIn}/>
 </div>;
}
export function ViewerState({loadingLabel,error,retry,recovery,children}:{loadingLabel:string;error?:string;retry?:()=>void;recovery?:ReactNode;children?:ReactNode}){
 return <div className="ca-viewer-state">
  {error?<div role="alert"><p>{error}</p>{retry&&<button type="button" onClick={retry}>Retry preview</button>}{recovery}</div>:children?<div>{children}</div>:<div role="status" aria-label={loadingLabel}><span className="ca-photo-v2-spinner" aria-hidden="true"/></div>}
 </div>;
}
