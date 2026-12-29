'use client';

import {useLayoutEffect,useRef} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {pageMotionAllowed} from '@/lib/shell/page-motion-eligibility';
import {pageTransitionKey,playPageTransition,prefersImmediatePage,recordPageCommit} from '@/lib/shell/page-transition';

// One commit observer serves links, programmatic routes and history traversal.
export function PageTransitionRuntime(){
 const pathname=usePathname();
 const search=useSearchParams();
 const key=pageTransitionKey(pathname,search);
 const eligible=pageMotionAllowed(pathname,search);
 const previous=useRef<{key:string;eligible:boolean}|null>(null);
 useLayoutEffect(()=>{
  const old=previous.current;
  previous.current={key,eligible};
  const coveredByNative=recordPageCommit(document,key);
  if(!old||old.key===key||!old.eligible||!eligible||coveredByNative||prefersImmediatePage(document,window))return;
  const content=document.querySelector<HTMLElement>('[data-page-transition-content], .public-content')??document.querySelector<HTMLElement>('main');
  if(!content)return;
  let stop:(()=>void)|undefined;
  let frame=window.requestAnimationFrame(()=>{
   frame=window.requestAnimationFrame(()=>{if(content.isConnected)stop=playPageTransition(document,window,content);});
  });
  return()=>{window.cancelAnimationFrame(frame);stop?.();};
 },[eligible,key]);
 return null;
}
