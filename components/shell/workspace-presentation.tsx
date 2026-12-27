'use client';
import {Icon} from '@/components/ui/icon';
import {lockDocumentScroll} from '@/lib/design/scroll-lock';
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
  const scrollLock=lockDocumentScroll(document);
  const wasInert=header?.inert??false;
  if(header)header.inert=true;
  const escape=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!event.defaultPrevented&&scrollLock.isTop())setExpanded(false);};
  window.addEventListener('keydown',escape);
  return()=>{window.removeEventListener('keydown',escape);if(header)header.inert=wasInert;scrollLock.release();};
 },[expanded]);
 return <div ref={control} data-fullscreen-workspace data-expanded={expanded} className="workspace-mode-control">
  {directNotesHref&&!expanded?<button type="button" className="workspace-fullscreen-toggle" onClick={()=>window.location.assign(directNotesHref)} title="Open the standalone Notes editor if the canvas is not displaying">Open standalone</button>:null}
  {!directNotesHref?<button type="button" className="workspace-fullscreen-toggle" aria-pressed={expanded} onClick={()=>setExpanded(value=>!value)} title={expanded?'Exit fullscreen (Esc)':'Fullscreen'}>
   <Icon name={expanded?'fullscreenExit':'fullscreen'} size="small"/>
   {expanded?'Exit fullscreen':'Fullscreen'}
  </button>:null}
 </div>;
}
