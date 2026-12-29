'use client';
import {useFloatingMotion} from '@/lib/design/floating-motion';
import {DismissableLayer} from '@radix-ui/react-dismissable-layer';
import {Icon,type IconName} from '@/components/ui/icon';
import {pointReference,positionFloating} from "@/lib/design/floating";
import {useEffect,useLayoutEffect,Fragment,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
export type FileAction={id:string;label:string;disabled?:boolean;reason?:string;danger?:boolean;shortcut?:'Enter'|'F2'|'Delete'|'Ctrl+C'|'Ctrl+X'|'Ctrl+V';execute:()=>void};
const actionGroup=(id:string)=>['open','external','quick-preview','details','restore'].includes(id)?0:['rename','duplicate','replace-version'].includes(id)?1:['cut','copy','paste','move','tag','star','share'].includes(id)?2:id==='export'?3:4;
const actionIcons:Record<string,IconName>={'quick-preview':'eye',cut:'cut',copy:'copy',paste:'paste',share:'share',open:'external',external:'external',details:'details',rename:'pencil',duplicate:'copy','replace-version':'replace-version',move:'move',tag:'tag',star:'star',export:'download',trash:'trash',restore:'restore',erase:'erase'};
export function FileActionGlyph({action}:{action:string}){return <Icon name={actionIcons[action]??'details'} size="control"/>;}
export function FileActionMenu({id,actions:items,x,y,anchor,onClose,label='File actions'}:{anchor:HTMLElement;id:string;label?:string;actions:FileAction[];x:number;y:number;onClose:(restoreFocus:boolean)=>void}){
 const actions=[...items].sort((a,b)=>actionGroup(a.id)-actionGroup(b.id));
 const {surface:menu,present,state}=useFloatingMotion<HTMLDivElement>();
 useLayoutEffect(()=>{
  const node=menu.current;if(!node)return;
  const bounds=anchor.getBoundingClientRect();
  const inside=x>=bounds.left&&x<=bounds.right&&y>=bounds.top&&y<=bounds.bottom;
  return positionFloating(inside?anchor:pointReference(x,y,anchor),node,"bottom-start");
 },[x,y,anchor,menu]);
 useLayoutEffect(()=>{if(present)menu.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({preventScroll:true});},[id,menu,present]);
 useEffect(()=>{
  if(!present)return;
  const close=(event:Event)=>{if(event.target instanceof Node&&menu.current?.contains(event.target))return;onClose(false);};
  window.addEventListener('resize',close);document.addEventListener('wheel',close,{passive:true});document.addEventListener('touchmove',close,{passive:true});
  return()=>{window.removeEventListener('resize',close);document.removeEventListener('wheel',close);document.removeEventListener('touchmove',close);};
 },[menu,onClose,present]);
 function keyboard(event:KeyboardEvent){
  event.stopPropagation();if(event.defaultPrevented)return;
  if(event.key==='Tab'){onClose(true);return;}
  const command=event.ctrlKey||event.metaKey;const shortcut=actions.find(action=>action.shortcut===(command?'Ctrl+'+event.key.toUpperCase():event.key)&&!action.disabled);if(shortcut&&!event.altKey&&!event.shiftKey&&event.key!=='Enter'){event.preventDefault();onClose(true);shortcut.execute();return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  event.preventDefault();const buttons=Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')??[]);const index=buttons.indexOf(document.activeElement as HTMLButtonElement);
  const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;buttons[next]?.focus();
 }
 const controls=actions.map((action,index)=><Fragment key={action.id}>{index>0&&actionGroup(actions[index-1].id)!==actionGroup(action.id)?<div role="separator" className="fm-menu-separator"/>:null}<button role="menuitem" type="button" disabled={action.disabled} title={action.reason} aria-keyshortcuts={action.shortcut?.replace('Ctrl+','Control+')} className={action.danger?'is-danger':undefined} onClick={()=>{onClose(true);action.execute();}}><FileActionGlyph action={action.id}/><span className="fm-menu-label">{action.label}{action.disabled&&action.reason?<small>{action.reason}</small>:null}</span>{action.shortcut?<kbd aria-hidden="true">{action.shortcut==='Delete'?'Del':action.shortcut}</kbd>:null}</button></Fragment>);
 return createPortal(<div id={id} ref={menu} role={present?'menu':undefined} aria-label={label}
  aria-hidden={!present || undefined} inert={!present} data-state={state} className="fm-action-menu ui-floating-motion"
  onKeyDown={present?keyboard:undefined}>
  {present?<DismissableLayer asChild
    onEscapeKeyDown={event=>{event.preventDefault();onClose(true);}}
    onInteractOutside={event=>{if(event.target instanceof Element&&(menu.current?.contains(event.target)||event.target.closest('[aria-controls]')?.getAttribute('aria-controls')===id))event.preventDefault();}}
    onDismiss={()=>onClose(false)}><div className="ca:contents">{controls}</div></DismissableLayer>:controls}
 </div>,document.body);
}
