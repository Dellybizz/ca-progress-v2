"use client";
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import styles from './live-mocks.module.css';

export function MockCountdown({startsAt,serverNow}:{startsAt:number;serverNow:number}){
 const router=useRouter();
 const initial=Math.max(0,Math.ceil((startsAt-serverNow)/1000));
 const [seconds,setSeconds]=useState(initial);
 useEffect(()=>{
  const anchor=performance.now();
  const handle=setInterval(()=>{
   const next=Math.max(0,Math.ceil((startsAt-serverNow-(performance.now()-anchor))/1000));
   setSeconds(next);
   if(next===0){clearInterval(handle);router.refresh();}
  },250);
  return()=>clearInterval(handle);
 },[router,serverNow,startsAt]);
 return <div className={styles.countdown}><small>EXAMINATION STARTS IN</small>
  <div role="timer">{[[Math.floor(seconds/3600),'Hours'],[Math.floor(seconds/60)%60,'Minutes'],[seconds%60,'Seconds']].map(([value,label])=>
   <span key={label}><strong>{String(value).padStart(2,'0')}</strong><small>{label}</small></span>)}</div>
 </div>;
}
