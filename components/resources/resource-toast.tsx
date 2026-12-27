'use client';
import {Icon} from '@/components/ui/icon';
import {useEffect,useState} from 'react';
import {createPortal} from 'react-dom';
type Notice={scope:string;message:string;danger:boolean};
export function resourceConfirmation(scope:string,message:string,danger=false){window.dispatchEvent(new CustomEvent<Notice>('ca-resource-confirmation',{detail:{scope,message,danger}}));}
export function ResourceToast({scope}:{scope:string}){
 const [notice,setNotice]=useState<Notice|null>(null);
 useEffect(()=>{let timer=0;const receive=(event:Event)=>{const next=(event as CustomEvent<Notice>).detail;if(next.scope!==scope)return;clearTimeout(timer);setNotice(next);timer=window.setTimeout(()=>setNotice(null),next.danger?6500:3500);};window.addEventListener('ca-resource-confirmation',receive);return()=>{clearTimeout(timer);window.removeEventListener('ca-resource-confirmation',receive);};},[scope]);
 return notice?createPortal(<div className="fm-resource-toast" data-tone={notice.danger?'error':'success'} role={notice.danger?'alert':'status'} aria-atomic="true"><Icon name={notice.danger?'alert':'check'} size="small"/><span>{notice.message}</span></div>,document.body):null;
}
