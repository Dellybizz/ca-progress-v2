"use client";
import {PageNavigationLink as Link} from './page-navigation-link';
import {AnimatePresence} from 'motion/react';
import {useFloatingMotion} from '@/lib/design/floating-motion';
import {DismissableLayer} from '@radix-ui/react-dismissable-layer';
import {usePathname} from 'next/navigation';
import {useCallback,useEffect,useId,useRef,useState,type ReactNode,type CSSProperties,type MouseEvent,type ComponentProps} from 'react';
import {Icon} from '@/components/ui/icon';
import {isHoverPointer,usePointerInput} from '@/lib/design/pointer-input';
import {nextDockIndicator,visualDockPath,isPlainDockClick,DOCK_INTENT_TIMEOUT,type DockIntent,type DockIndicator} from '@/lib/shell/dock-motion';
import {usesImmediateNavigation} from '@/lib/shell/page-motion-eligibility';
import {AttemptSwitcher} from './attempt-switcher';
import {activeNavigationItem,routeIsActive,shellNavigation,type ShellNavItem} from './navigation-contract';
import type {StudentContextContract} from '@/lib/academic/student-context';
import type {AttemptOption} from '@/lib/profile/validation';

const dockShortcutHrefs=['/resources','/my-study-files'];
export const floatingShortcuts=dockShortcutHrefs.flatMap(href=>
  shellNavigation.student.flatMap(section=>section.items)
    .filter(item=>item.href===href)
    .map(item=>item.href==='/my-study-files'?{...item,label:'My Files'}:item)
);

export const floatingPrimaryNavigation=shellNavigation.student[0].items.map(item=>({...item,label:item.href==='/dashboard'?'Home':item.href==='/study'?'Study':item.label,icon:item.href==='/study'?'book':item.href==='/planner/today'?'tests':item.icon} satisfies ShellNavItem));
export const floatingPeopleNavigation=shellNavigation.student.find(section=>section.label==='People')!.items;
export const floatingMoreNavigation=shellNavigation.student.filter(section=>section.label!=='Workspace'&&section.label!=='People')
  .map(section=>({...section,items:section.items.filter(item=>!dockShortcutHrefs.includes(item.href))}))
  .filter(section=>section.items.length>0);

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
  return <div ref={root} className="ui-popover-root dock-disclosure"
    onPointerEnter={event=>{
      if(!isHoverPointer(event)||event.pointerType!=='mouse'||!window.matchMedia('(hover: hover) and (pointer: fine)').matches)return;
      cancel();
      if(!open)timer.current=setTimeout(onOpen,100);
    }}
    onPointerLeave={event=>{
      if(event.pointerType!=='mouse')return;
      cancel();
      if(open&&!pinned&&!root.current?.contains(document.activeElement))
        timer.current=setTimeout(onClose,160);
    }}
    >
    <div><button ref={trigger} type="button" className={`${compact?'floating-more ':''}${active?'is-active':''}`}
      aria-label={label} aria-expanded={open} aria-controls={open?id:undefined}
      onClick={()=>{cancel();onToggle();}}>
      <Icon name={icon} size={compact?21:19}/>{!compact&&<span>{label}</span>}
    </button></div>
    <AnimatePresence initial={false}>
      {open && <DockPanel key={id} {...{id,label}}
        onEscapeKeyDown={event=>{event.preventDefault();cancel();if(root.current?.contains(document.activeElement))trigger.current?.focus();onClose();}}
        onInteractOutside={event=>{if(event.target instanceof Node&&root.current?.contains(event.target))event.preventDefault();}}
        onDismiss={()=>{cancel();onClose();}}>{children}</DockPanel>}
    </AnimatePresence>
  </div>;
}

function DockPanel({id,label,children,...dismissal}: {id:string; label:string; children:ReactNode} &
  Pick<ComponentProps<typeof DismissableLayer>, 'onEscapeKeyDown' | 'onInteractOutside' | 'onDismiss'>) {
  const {surface,present,state}=useFloatingMotion<HTMLElement>();
  return <div className="dock-panel-bridge" aria-hidden={!present || undefined} inert={!present}>
    <section id={id} ref={surface} className="ui-popover ui-floating-motion" aria-label={label} data-floating-side="bottom" data-state={state}>
      {present ? <DismissableLayer asChild {...dismissal}><div className="ca:contents">{children}</div></DismissableLayer> : children}
    </section>
  </div>;
}

export function FloatingNavigation({context,attempts=[]}:{context?:StudentContextContract;attempts?:AttemptOption[]}) {
  usePointerInput();
  const pathname=usePathname();
  const activeHref=activeNavigationItem("student",pathname)?.href;
  const [intent,setIntent]=useState<DockIntent|null>(null);
  // A committed route (including redirect/back) supersedes any pending click.
  if(intent&&intent.from!==pathname)setIntent(null);
  const visualPath=visualDockPath(pathname,intent);
  useEffect(()=>{
    if(!intent)return;
    const expiry=window.setTimeout(()=>setIntent(current=>current===intent?null:current),DOCK_INTENT_TIMEOUT);
    return()=>window.clearTimeout(expiry);
  },[intent]);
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
  const peopleActive=floatingPeopleNavigation.some(item=>routeIsActive(item,visualPath))||visualPath.startsWith('/study-profile/');
  const moreActive=floatingMoreNavigation.some(section=>section.items.some(item=>routeIsActive(item,visualPath)));
  const dockItems=[...floatingPrimaryNavigation,...floatingShortcuts];
  const activeIndex=dockItems.findIndex(item=>routeIsActive(item,visualPath));
  const dockIndex=activeIndex>=0?activeIndex:peopleActive?dockItems.length:-1;
  const [indicator,setIndicator]=useState<DockIndicator & {path:string;instant:boolean}>(()=>({requested:dockIndex,index:Math.max(0,dockIndex),slide:false,path:visualPath,instant:usesImmediateNavigation(visualPath)}));
  if(indicator.requested!==dockIndex||indicator.path!==visualPath){
    const instant=usesImmediateNavigation(indicator.path)||usesImmediateNavigation(visualPath);
    const next=nextDockIndicator(indicator,dockIndex);
    setIndicator({...next,path:visualPath,instant,slide:next.slide&&!instant});
  }
  const onNavigate=(event:MouseEvent<HTMLAnchorElement>,item:ShellNavItem)=>{
    if(!isPlainDockClick(event))return;
    // Urgent click feedback, before Next starts the route-loading transition.
    setIntent(item.href===pathname?null:{from:pathname,to:item.href});
    close();
  };
  const renderLink=(item:ShellNavItem)=><Link key={item.href} href={item.href} prefetch onClick={event=>onNavigate(event,item)} data-selected={routeIsActive(item,visualPath)} aria-current={item.href===activeHref?'page':undefined}><Icon name={item.icon} size={18}/><span>{item.label}</span></Link>;
  return <div className="floating-navigation">
    <nav className="floating-primary" aria-label="Student main navigation" data-route-root-navigation data-active={dockIndex>=0} data-slide={indicator.slide} data-instant={indicator.instant} style={{"--dock-active-index":indicator.index} as CSSProperties}>
      {dockItems.map(renderLink)}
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
