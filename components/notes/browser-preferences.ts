'use client';
import { viewportAtLeast } from "@/lib/design/responsive";
import {useCallback,useMemo,useState,useSyncExternalStore} from 'react';

const changed='ca-note-preferences-changed';
const memory=new Map<string,string>();
function subscribe(listener:()=>void){
 window.addEventListener('storage',listener);
 window.addEventListener(changed,listener);
 return()=>{window.removeEventListener('storage',listener);window.removeEventListener(changed,listener);};
}
const serverSnapshot=()=>null;
export function useBrowserPreference<T>(key:string,fallback:T,decode:(value:string)=>T){
 const value=useSyncExternalStore(subscribe,()=>{if(memory.has(key))return memory.get(key)!;try{return localStorage.getItem(key);}catch{return null;}},serverSnapshot);
 const current=useMemo(()=>{if(value===null)return fallback;try{return decode(value);}catch{return fallback;}},[value,fallback,decode]);
 const save=useCallback((next:T)=>{const raw=typeof next==='string'?next:JSON.stringify(next);try{localStorage.setItem(key,raw);memory.delete(key);}catch{memory.set(key,raw);}window.dispatchEvent(new Event(changed));},[key]);
 return [current,save] as const;
}
const subscribeInitialViewport=()=>()=>{};
export function useDesktopNotes(){
 const [initialDesktop]=useState(()=>typeof window!=='undefined'&&window.matchMedia(viewportAtLeast("tablet")).matches);
 return useSyncExternalStore(subscribeInitialViewport,()=>initialDesktop,()=>false);
}
