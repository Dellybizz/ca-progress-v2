"use client";
import { useEffect, useRef, useState } from "react";
export function DemoMetric({value,format="number"}:{value:number;format?:"number"|"percent"|"time"}) {
  const ref=useRef<HTMLSpanElement>(null);
  const displayed=useRef(0);
  const [current,setCurrent]=useState(0);
  useEffect(()=>{
    const node=ref.current;if(!node)return;let frame=0;
    const reduced=()=>window.matchMedia("(prefers-reduced-motion: reduce)").matches||document.documentElement.dataset.reduceMotion==="true";
    const start=()=>{
      if(reduced()){displayed.current=value;setCurrent(value);return;}
      const from=displayed.current,begin=performance.now();
      const token=getComputedStyle(document.documentElement).getPropertyValue("--motion-emphasis").trim();
      const duration=(Number.parseFloat(token)||420)*(token.endsWith("ms")?1:token.endsWith("s")?1000:1);
      const tick=(now:number)=>{const progress=Math.min(1,(now-begin)/duration);const next=Math.round(from+(value-from)*(1-Math.pow(1-progress,3)));displayed.current=next;setCurrent(next);if(progress<1)frame=requestAnimationFrame(tick);};
      frame=requestAnimationFrame(tick);
    };
    const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){observer.disconnect();start();}},{threshold:.15});
    observer.observe(node);return()=>{observer.disconnect();cancelAnimationFrame(frame);};
  },[value]);
  return <span ref={ref}>{format==="percent"?current+"%":format==="time"?current<60?current+"s":Math.floor(current/60)+"m "+current%60+"s":current}</span>;
}
