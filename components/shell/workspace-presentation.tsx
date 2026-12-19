'use client';
import {Suspense,useEffect,useRef,useState,type ReactNode} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {isFullSizeWorkspace} from '@/lib/shell/workspace-presentation';
import {isViewerRoute,rememberViewerOrigin} from '@/lib/resources/preview-navigation';
import {defaultNotesHref,hasLinkedNoteContext} from '@/lib/notes/default-editor';

export function WorkspacePresentation({children}:{children:ReactNode}){
 return <><Suspense fallback={null}><WorkspaceRouteControls/></Suspense>{children}</>;
}
function WorkspaceRouteControls(){
 const pathname=usePathname(),search=useSearchParams();
 const routeKey=pathname+(search.size?'?'+search.toString():'');
 const eligible=isFullSizeWorkspace(pathname,search.get('attempt'));
 const previous=useRef<string|null>(null);
 useEffect(()=>{
  const current=window.location.pathname+window.location.search+window.location.hash;
  if(previous.current&&previous.current!==current&&isViewerRoute(pathname))rememberViewerOrigin(previous.current,current);
  previous.current=current;
 },[routeKey,pathname]);
 const params=Object.fromEntries(search.entries());
 const directNotesHref=pathname==='/notes'&&!search.get('communityMessageId')&&!hasLinkedNoteContext(params)?defaultNotesHref(params):undefined;
 return eligible?<FullscreenControl key={pathname} directNotesHref={directNotesHref}/>:null;
}
function FullscreenControl({directNotesHref}:{directNotesHref?:string}){
 const [expanded,setExpanded]=useState(false);
 const control=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const main=control.current?.closest('.app-main');
  const header=main?.querySelector<HTMLElement>(':scope > .topbar');
  if(!(main instanceof HTMLElement)||!header)return;
  const update=()=>main.style.setProperty('--workspace-header-height',header.offsetHeight+'px');
  update();const observer=new ResizeObserver(update);observer.observe(header);
  return()=>{observer.disconnect();main.style.removeProperty('--workspace-header-height');};
 },[]);
 useEffect(()=>{
  if(!expanded)return;
  const header=control.current?.closest('.app-main')?.querySelector<HTMLElement>(':scope > .topbar');
  if(header)header.inert=true;
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.defaultPrevented)setExpanded(false);};
  const embeddedEscape=(event:MessageEvent)=>{
   const frame=control.current?.parentElement?.querySelector<HTMLIFrameElement>('.notes-v2-workspace iframe');
   if(frame&&event.origin===window.location.origin&&event.source===frame.contentWindow&&event.data?.type==='ca-workspace-exit-fullscreen')setExpanded(false);
  };
  window.addEventListener('keydown',escape);window.addEventListener('message',embeddedEscape);
  return()=>{window.removeEventListener('keydown',escape);window.removeEventListener('message',embeddedEscape);if(header)header.inert=false;};
 },[expanded]);
 return <div ref={control} data-fullscreen-workspace data-expanded={expanded} className="workspace-mode-control">
  {directNotesHref&&!expanded?<button type="button" className="workspace-fullscreen-toggle" onClick={()=>window.location.assign(directNotesHref)} title="Open the standalone Notes editor if the canvas is not displaying">Open standalone</button>:null}
  <button type="button" className="workspace-fullscreen-toggle" aria-pressed={expanded} onClick={()=>setExpanded(value=>!value)} title={expanded?'Exit fullscreen (Esc)':'Fullscreen'}>
   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{expanded?<path d="M8 3v5H3M16 3v5h5M8 21v-5H3M16 21v-5h5"/>:<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>}</svg>
   {expanded?'Exit fullscreen':'Fullscreen'}
  </button>
 </div>;
}
