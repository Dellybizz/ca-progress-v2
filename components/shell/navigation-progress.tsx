'use client';

import {useLayoutEffect,useRef} from 'react';
import {usePathname,useSearchParams} from 'next/navigation';
import {pageTransitionKey,playPageTransition} from '@/lib/shell/page-transition';

// Mounted once by the root layout. Responds to committed routes, including
// router.push/replace, history traversal and URL-backed tabs, not click intent.
export function PageTransitionRuntime(){
 const pathname=usePathname();
 const search=useSearchParams();
 const key=pageTransitionKey(pathname,search);
 const previous=useRef<string|null>(null);
 useLayoutEffect(()=>{
  const old=previous.current;
  previous.current=key;
  if(old===null||old===key||window.matchMedia('(prefers-reduced-motion: reduce)').matches||document.documentElement.dataset.reduceMotion==='true')return;
  const content=document.querySelector<HTMLElement>('.app-main > .content-wrap, .public-content')??document.querySelector<HTMLElement>('main');
  if(!content)return;
  return playPageTransition(document,window,content);
 },[key]);
 return null;
}
