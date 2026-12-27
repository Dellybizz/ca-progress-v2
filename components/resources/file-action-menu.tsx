'use client';
import {Icon,type IconName} from '@/components/ui/icon';
import {viewportToLayout} from '@/lib/ui/desktop-density';
import {useEffect,useLayoutEffect,useRef,Fragment,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
export type FileAction={id:string;label:string;disabled?:boolean;reason?:string;danger?:boolean;shortcut?:'Enter'|'F2'|'Delete'|'Ctrl+C'|'Ctrl+X'|'Ctrl+V';execute:()=>void};
const actionGroup=(id:string)=>['open','external','quick-preview','details','restore'].includes(id)?0:['rename','duplicate','replace-version'].includes(id)?1:['cut','copy','paste','move','tag','star','share'].includes(id)?2:id==='export'?3:4;
const actionIcons:Record<string,IconName>={'quick-preview':'eye',cut:'cut',copy:'copy',paste:'paste',share:'share',open:'external',external:'external',details:'details',rename:'pencil',duplicate:'copy','replace-version':'replace-version',move:'move',tag:'tag',star:'star',export:'download',trash:'trash',restore:'restore',erase:'erase'};
export function FileActionGlyph({action}:{action:string}){return <Icon name={actionIcons[action]??'details'} size="control"/>;}
export function FileActionMenu({id,actions:items,x,y,anchor,onClose,label='File actions'}:{anchor:HTMLElement;id:string;label?:string;actions:FileAction[];x:number;y:number;onClose:(restoreFocus:boolean)=>void}){
 const actions=[...items].sort((a,b)=>actionGroup(a.id)-actionGroup(b.id));
 const menu=useRef<HTMLDivElement>(null);
 useLayoutEffect(()=>{
  const node=menu.current;if(!node)return;
  node.style.maxHeight=`${viewportToLayout(window.innerHeight-24)}px`;
  const bounds=node.getBoundingClientRect(),trigger=anchor.getBoundingClientRect();
  const left=Math.max(8,Math.min(x,window.innerWidth-bounds.width-8));
  let top=Math.max(8,Math.min(y,window.innerHeight-bounds.height-8));
  const overlaps=left<trigger.right&&left+bounds.width>trigger.left&&top<trigger.bottom&&top+bounds.height>trigger.top;
  if(overlaps){
   const above=Math.max(0,trigger.top-12),below=Math.max(0,window.innerHeight-trigger.bottom-12);
   if(below>=bounds.height)top=trigger.bottom+4;
   else if(above>=bounds.height)top=trigger.top-bounds.height-4;
   else if(above>=below){node.style.maxHeight=`${viewportToLayout(Math.max(40,above))}px`;top=8;}
   else{node.style.maxHeight=`${viewportToLayout(Math.max(40,below))}px`;top=trigger.bottom+4;}
  }
  node.style.left=`${viewportToLayout(left)}px`;node.style.top=`${viewportToLayout(top)}px`;
 },[x,y,actions,anchor]);
 useLayoutEffect(()=>{menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});},[id]);
 useLayoutEffect(()=>{const escape=(event:globalThis.KeyboardEvent)=>{if(event.key!=='Escape')return;event.preventDefault();event.stopPropagation();onClose(true);};document.addEventListener('keydown',escape,true);return()=>document.removeEventListener('keydown',escape,true);},[onClose]);
 useEffect(()=>{
  const outside=(event:PointerEvent)=>{if(!menu.current?.contains(event.target as Node)&&(event.target as Element).closest?.('[aria-controls]')?.getAttribute('aria-controls')!==id)onClose(false);};
  const close=(event:Event)=>{if(event.target instanceof Node&&menu.current?.contains(event.target))return;onClose(false);};
  document.addEventListener('pointerdown',outside);window.addEventListener('resize',close);document.addEventListener('wheel',close,{passive:true});document.addEventListener('touchmove',close,{passive:true});
  return()=>{document.removeEventListener('pointerdown',outside);window.removeEventListener('resize',close);document.removeEventListener('wheel',close);document.removeEventListener('touchmove',close);};
 },[onClose,id]);
 function keyboard(event:KeyboardEvent){
  event.stopPropagation();
  if(event.key==='Escape'){event.preventDefault();onClose(true);return;}
  if(event.key==='Tab'){onClose(true);return;}
  const command=event.ctrlKey||event.metaKey;const shortcut=actions.find(action=>action.shortcut===(command?'Ctrl+'+event.key.toUpperCase():event.key)&&!action.disabled);if(shortcut&&!event.altKey&&!event.shiftKey&&event.key!=='Enter'){event.preventDefault();onClose(true);shortcut.execute();return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  event.preventDefault();const buttons=Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus();
 }
 return createPortal(<div id={id} ref={menu} role="menu" aria-label={label} className="fm-action-menu" style={{left:Math.max(8,Math.min(x,window.innerWidth-272)),top:Math.max(8,Math.min(y,window.innerHeight-Math.min(actions.length*40+16,window.innerHeight-24)))}} onKeyDown={keyboard}>{actions.map((action,index)=><Fragment key={action.id}>{index>0&&actionGroup(actions[index-1].id)!==actionGroup(action.id)?<div role="separator" className="fm-menu-separator"/>:null}<button role="menuitem" type="button" disabled={action.disabled} title={action.reason} aria-keyshortcuts={action.shortcut?.replace('Ctrl+','Control+')} className={action.danger?'is-danger':undefined} onClick={()=>{onClose(true);action.execute();}}><FileActionGlyph action={action.id}/><span className="fm-menu-label">{action.label}{action.disabled&&action.reason?<small>{action.reason}</small>:null}</span>{action.shortcut?<kbd aria-hidden="true">{action.shortcut==='Delete'?'Del':action.shortcut}</kbd>:null}</button></Fragment>)}</div>,document.body);
}
