"use client";
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useCallback,useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {Icon} from '@/components/ui/icon';
import {AttemptSwitcher} from './attempt-switcher';
import {routeIsActive,shellNavigation,type ShellNavItem} from './navigation-contract';
import type {StudentContextContract} from '@/lib/academic/student-context';
import type {AttemptOption} from '@/lib/profile/validation';

export const floatingPrimaryNavigation=shellNavigation.student[0].items.map(item=>({...item,label:item.href==='/dashboard'?'Home':item.href==='/study'?'Study':item.label,icon:item.href==='/study'?'book':item.href==='/planner/today'?'tests':item.icon} satisfies ShellNavItem));
export const floatingPeopleNavigation=shellNavigation.student.find(section=>section.label==='People')!.items;
export const floatingMoreNavigation=shellNavigation.student.filter(section=>section.label!=='Workspace'&&section.label!=='People');

const studentItems=shellNavigation.student.flatMap(section=>section.items);
const shortcuts:Record<string,readonly ShellNavItem[]>=Object.fromEntries(([
  ['/study',['/practice','/notes','/resources','/syllabus','/my-study-files']],
  ['/progress',['/analytics','/analytics/forecast','/goals']],
  ['/planner',['/planner/today','/calendar','/planner/revision-settings']],
] as const).map(([href,paths])=>[href,paths.flatMap(path=>studentItems.filter(item=>item.href===path))]));

function DockDisclosure({open,pinned,label,active,icon,compact=false,onOpen,onToggle,onClose,children}:{
  open:boolean;pinned:boolean;label:string;active:boolean;icon:ShellNavItem['icon'];compact?:boolean;
  onOpen:()=>void;onToggle:()=>void;onClose:()=>void;children:ReactNode;
}) {
  const id=useId();
  const root=useRef<HTMLDivElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const cancel=()=>{if(timer.current!==null)clearTimeout(timer.current);timer.current=null;};
  useEffect(()=>()=>{if(timer.current!==null)clearTimeout(timer.current);},[]);
  useEffect(()=>{
    if(!open)return;
    const outside=(event:PointerEvent)=>{if(!root.current?.contains(event.target as Node))onClose();};
    const escape=(event:KeyboardEvent)=>{
      if(event.key!=='Escape')return;
      if(root.current?.contains(document.activeElement)){
        event.preventDefault();
        trigger.current?.focus();
      }
      onClose();
    };
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return ()=>{
      document.removeEventListener('pointerdown',outside);
      document.removeEventListener('keydown',escape);
    };
  },[open,onClose]);

  return <div ref={root} className="ui-popover-root dock-disclosure"
    onPointerEnter={event=>{
      if(event.pointerType!=='mouse'||!window.matchMedia('(hover: hover) and (pointer: fine)').matches)return;
      cancel();
      if(!open)timer.current=setTimeout(onOpen,100);
    }}
    onPointerLeave={event=>{
      if(event.pointerType!=='mouse')return;
      cancel();
      if(open&&!pinned&&!root.current?.contains(document.activeElement))
        timer.current=setTimeout(onClose,160);
    }}
    onBlur={event=>{
      if(!event.currentTarget.contains(event.relatedTarget)) {cancel();if(open)onClose();}
    }}>
    <div><button ref={trigger} type="button" className={`${compact?'floating-more ':''}${active?'is-active':''}`}
      aria-label={label} aria-expanded={open} aria-controls={open?id:undefined}
      onClick={()=>{cancel();onToggle();}}>
      <Icon name={icon} size={compact?21:19}/>{!compact&&<span>{label}</span>}
    </button></div>
    {open&&<div className="dock-panel-bridge"><section id={id} className="ui-popover" aria-label={label}>{children}</section></div>}
  </div>;
}

export function FloatingNavigation({context,attempts=[]}:{context?:StudentContextContract;attempts?:AttemptOption[]}) {
  const pathname=usePathname();
  const [expanded,setExpanded]=useState<{pathname:string;surface:string;pinned:boolean}|null>(null);
  const current=expanded?.pathname===pathname?expanded:null;
  const close=useCallback(()=>setExpanded(null),[]);
  const controls=(surface:string)=>({
    open:current?.surface===surface,
    pinned:current?.surface===surface&&current.pinned,
    onOpen:()=>setExpanded(previous=>previous?.pathname===pathname&&previous.pinned?previous:{pathname,surface,pinned:false}),
    onToggle:()=>setExpanded(current?.surface===surface&&current.pinned?null:{pathname,surface,pinned:true}),
    onClose:()=>setExpanded(previous=>previous?.surface===surface?null:previous),
  });
  const peopleActive=floatingPeopleNavigation.some(item=>routeIsActive(item,pathname))||pathname.startsWith('/study-profile/');
  const moreActive=floatingMoreNavigation.some(section=>section.items.some(item=>routeIsActive(item,pathname)));
  const renderLink=(item:ShellNavItem)=><Link key={item.href} href={item.href} prefetch onClick={close} aria-current={routeIsActive(item,pathname)?'page':undefined}><Icon name={item.icon} size={18}/><span>{item.label}</span></Link>;
  return <div className="floating-navigation">
    <nav className="floating-primary" aria-label="Student main navigation" data-route-root-navigation>
      {floatingPrimaryNavigation.map(item=>{
        const related=shortcuts[item.href];
        if(!related)return renderLink(item);
        return <DockDisclosure key={item.href} {...controls(item.href)} label={item.label} icon={item.icon}
          active={[item,...related].some(link=>routeIsActive(link,pathname))}>
          <div className="floating-link-list">{[item,...related].map(renderLink)}</div>
        </DockDisclosure>;
      })}
      <DockDisclosure {...controls('people')} label="People" icon="community" active={peopleActive}>
        <div className="floating-link-list">{floatingPeopleNavigation.map(renderLink)}</div>
      </DockDisclosure>
    </nav>
    <DockDisclosure {...controls('more')} label="More navigation" icon="more" active={moreActive} compact>
      <div className="floating-more-menu">
        {context?<AttemptSwitcher context={context} attempts={attempts}/>:null}
        <div className="floating-menu-groups">{floatingMoreNavigation.map(section=><section key={section.label}><h2>{section.label}</h2><div className="floating-link-list">{section.items.map(renderLink)}</div></section>)}</div>
      </div>
    </DockDisclosure>
  </div>;
}
