'use client';
import {createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {Icon} from '@/components/ui/icon';
import {isViewerRoute,resourceReturn,safeViewerOrigin,trackedViewerOrigin} from '@/lib/resources/preview-navigation';
import type {createAdaptivePlayback} from '@/lib/resources/video-adaptive';
import {retainVideoSource} from '@/lib/resources/video-presentation';

export type VideoSession={
 source:string;key:string;title:string;player:HTMLElement;video:HTMLVideoElement;miniButton?:HTMLButtonElement;adaptive?:ReturnType<typeof createAdaptivePlayback>;
 attachment:symbol|null;minimized:boolean;restoreHref:string;exitHref:string;dispose:()=>void;moveTo:(target:HTMLElement)=>void;
};
type MiniApi={minimize:(session:VideoSession,full:boolean)=>boolean;claim:(key:string,host:HTMLElement,attachment:symbol)=>VideoSession|null;discardOther:(key:string)=>void};
const MiniContext=createContext<MiniApi|null>(null);
export const useVideoMiniPlayer=()=>useContext(MiniContext);

export function VideoMiniPlayerProvider({children}:{children:ReactNode}){
 const router=useRouter();
 const floating=useRef<HTMLElement>(null),slot=useRef<HTMLDivElement>(null);
 const active=useRef<VideoSession|null>(null);
 const [mini,setMini]=useState<VideoSession|null>(null);
 const api=useMemo<MiniApi>(()=>{
  const restore=()=>{const href=active.current?.restoreHref;if(href)router.push(href);};
  return {
   minimize(session,full){
    if(!slot.current||!floating.current||!session.restoreHref)return false;
    if(active.current&&active.current!==session)active.current.dispose();
    if(document.pictureInPictureElement===session.video)void document.exitPictureInPicture().catch(()=>{});
    retainVideoSource(session.source);
    session.minimized=true;session.attachment=null;
    active.current=session;floating.current.hidden=false;
    if(session.miniButton){session.miniButton.setAttribute('aria-label','Restore full player');session.miniButton.title='Restore full player';session.miniButton.onclick=restore;}
    session.moveTo(slot.current);setMini(session);
    if(full){
     const current=window.location.pathname+window.location.search+window.location.hash;
     const explicit=safeViewerOrigin(new URL(window.location.href).searchParams.get('from'));
     let referrer:string|null=null;
     try{const url=new URL(document.referrer);if(url.origin===location.origin)referrer=safeViewerOrigin(url.pathname+url.search+url.hash);}catch{/* Direct entry. */}
     router.replace(resourceReturn(explicit||trackedViewerOrigin(current)||referrer,session.exitHref));
    }
    return true;
   },
   claim(key,host,attachment){
    const session=active.current;
    if(!session||session.key!==key)return null;
    active.current=null;session.minimized=false;session.attachment=attachment;
    session.moveTo(host);setMini(null);return session;
   },
   discardOther(key){
    if(active.current&&active.current.key!==key){active.current.dispose();active.current=null;setMini(null);}
   },
  };
 },[router]);
 useEffect(()=>()=>{active.current?.dispose();active.current=null;},[]);
 function dismiss(){const session=active.current;active.current=null;session?.dispose();setMini(null);}
 function restore(){const href=active.current?.restoreHref;if(href&&isViewerRoute(new URL(href,location.origin).pathname))router.push(href);}
 return <MiniContext.Provider value={api}>{children}
  <aside ref={floating} hidden={!mini} className="ca-video-mini" aria-label="Video mini-player">
   <header><strong title={mini?.title}>{mini?.title}</strong><button type="button" onClick={restore} aria-label="Restore full player" title="Restore full player"><Icon name="expand" size={17}/></button><button type="button" onClick={dismiss} aria-label="Close mini-player" title="Close mini-player"><Icon name="close" size={17}/></button></header>
   <div ref={slot} className="ca-video-mini-slot"/>
  </aside>
 </MiniContext.Provider>;
}
