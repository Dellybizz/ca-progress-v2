'use client';
import {useLayoutEffect,useState,type PointerEvent} from 'react';
import {createPortal} from 'react-dom';
/** Page-independent controls: resizing and zooming a table never resize its toolbar. */
export function FinancialBoundaryTools({row,column,rowLimit,columnLimit,onRow,onColumn}:{row:number;column:number;rowLimit:boolean;columnLimit:boolean;onRow:(after:number)=>void;onColumn:(index:number)=>void}){
 const button=(label:string,action:()=>void,disabled=false)=><button type="button" aria-label={label} title={label} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={action}>{label}</button>;
 return <div className="note-financial-boundaries" aria-label="Insert rows and columns"><span>Row {row+1}</span>{button('＋ Above',()=>onRow(row-1),row===0||rowLimit)}{button('＋ Below',()=>onRow(row),rowLimit)}<span>Col {column+1}</span>{button('＋ Before',()=>onColumn(column),columnLimit)}{button('＋ After',()=>onColumn(column+1),columnLimit)}</div>;
}

export function RuledRowControls({wrapper,row,onInsert,onMove,onActions,canInsert}:{wrapper:HTMLElement;row:number;onInsert:()=>void;onMove:(event:PointerEvent<HTMLButtonElement>)=>void;onActions:()=>void;canInsert:boolean}){
 const [position,setPosition]=useState<{left:number;top:number;bottom:number}|null>(null);
 useLayoutEffect(()=>{
  const canvas=wrapper.closest('.note-scroll-canvas');
  const update=()=>{
   const target=wrapper.querySelector('table')?.rows[row];
   if(!target||!canvas){setPosition(null);return;}
   const rect=target.getBoundingClientRect(),clip=canvas.getBoundingClientRect();
   setPosition(rect.top>=clip.top&&rect.bottom<=clip.bottom&&rect.left>=clip.left&&rect.left<clip.right?{left:Math.max(6,rect.left-24),top:rect.top,bottom:rect.bottom}:null);
  };
  const observer=new ResizeObserver(update);
  observer.observe(wrapper);
  if(canvas)observer.observe(canvas);
  window.addEventListener('scroll',update,true);
  window.addEventListener('resize',update);
  update();
  return()=>{observer.disconnect();window.removeEventListener('scroll',update,true);window.removeEventListener('resize',update);};
 },[wrapper,row]);
 return position?createPortal(<div className="note-ruled-row-tools" style={{left:position.left,top:position.top,'--note-row-height':(position.bottom-position.top)+'px'} as React.CSSProperties}>
  <button type="button" aria-label="Drag accounting row" title="Drag row or click for row actions" onPointerDown={onMove} onClick={onActions}>⠿</button>
  <button type="button" aria-label="Insert entry at row boundary" title="Insert entry below" disabled={!canInsert} onMouseDown={event=>event.preventDefault()} onClick={onInsert}>+</button>
 </div>,document.body):null;
}
