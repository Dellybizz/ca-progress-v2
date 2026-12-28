'use client';
import { motionDuration } from "@/lib/design/motion-duration.mjs";
import {useEffect,useLayoutEffect,useRef,useState,useSyncExternalStore,type CSSProperties,type MouseEvent,type PointerEvent as ReactPointerEvent,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {AssetImage} from '@/components/assets/asset-image';
import type {Transaction} from '@tiptap/pm/state';
import type {Editor} from '@tiptap/react';
import {closeHistory} from '@tiptap/pm/history';
import {TextSelection} from '@tiptap/pm/state';
import {notePageSize,type NoteLayout} from '@/lib/notes/structured-document';
import {PAGE_GAP,paperBackground,paperLinesFor,notebookLineStep,registerGeometry} from '@/lib/notes/page-paper';
import {noteBenchmarkPhase} from '@/lib/notes/performance-benchmark';
import {positionedPageCount,registerPageAt,registerPageOffset} from '@/lib/notes/object-placement';
const subscribeToColumnSupport=()=>()=>{};
const supportsStackedPages=()=>CSS.supports('column-wrap','wrap')&&CSS.supports('column-height','100px');
const serverStackedPages=()=>false;

export function NoteRegister({editor,layout,title,children,onPageChange,pageRequest,navigationHost,scrollbarHost,inkMode,onPageInk}:{editor:Editor;layout:NoteLayout;title:string;children:ReactNode;onPageChange:(page:number)=>void;pageRequest?:{page:number}|null;navigationHost:HTMLElement|null;scrollbarHost:HTMLElement|null;inkMode:boolean;onPageInk:(page:number)=>Element|null|undefined}){
 const root=useRef<HTMLDivElement>(null),windowRef=useRef<HTMLDivElement>(null),countRef=useRef(1),textCountRef=useRef(1),pageRef=useRef(1),addedPage=useRef<{page:number;top:number;left:number}|null>(null),onPage=useRef(onPageChange);
 const drawing=useRef(inkMode);
 const inkPointerPage=useRef<number|null>(null);
 useLayoutEffect(()=>{drawing.current=inkMode;},[inkMode]);
 const scrollbarRef=useRef<HTMLDivElement>(null);
 const [count,setCount]=useState(1),[page,setPage]=useState(1),[available,setAvailable]=useState({width:1000,height:700}),[zoom,setZoom]=useState<'auto'|'width'|'page'|number>('auto');
 const stacked=useSyncExternalStore(subscribeToColumnSupport,supportsStackedPages,serverStackedPages);
 const enabled=layout.mode==='page',size=notePageSize(layout),g=registerGeometry(size.width,size.height,layout.margin);
 const spread=stacked?2:1,spreadWidth=spread*g.width+(spread-1)*PAGE_GAP;
 const fitWidth=Math.min(1,available.width/spreadWidth);
 const scale=typeof zoom==='number'?zoom:zoom==='width'?fitWidth:Math.min(fitWidth,(available.height-12)/g.height);
 const safeScale=Math.max(.15,Math.min(3,scale)),start=Math.min(page,count);
 const sheets=stacked?Math.max(2,Math.ceil(count/2)*2):count;
 const [paperWindow,setPaperWindow]=useState({first:1,last:6});
 useLayoutEffect(()=>{
  const el=windowRef.current,host=el?.closest('.note-scroll-canvas'),track=el?.querySelector('.note-register-track');
  if(!enabled||!el||!host||!track)return;
  let frame=0;
  const refresh=()=>{
   frame=0;
   const viewport=host.getBoundingClientRect(),bounds=track.getBoundingClientRect();
   const hostScale=viewport.width/(host as HTMLElement).offsetWidth||1;
   const stride=(stacked?g.height+PAGE_GAP:g.stride)*safeScale*hostScale;
   const offset=stacked?viewport.top-bounds.top:viewport.left-bounds.left;
   const length=stacked?viewport.height:viewport.width;
   const first=Math.max(1,(Math.floor(offset/stride)-2)*spread+1);
   const last=Math.min(sheets,(Math.ceil((offset+length)/stride)+2)*spread);
   setPaperWindow(old=>old.first===first&&old.last===last?old:{first,last});
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(refresh);};
  host.addEventListener('scroll',schedule,{passive:true});
  el.addEventListener('scroll',schedule,{passive:true});
  refresh();
  return()=>{cancelAnimationFrame(frame);host.removeEventListener('scroll',schedule);el.removeEventListener('scroll',schedule);};
 },[enabled,safeScale,sheets,spread,stacked,g.height,g.stride,available]);
 const stackHeight=Math.ceil(sheets/spread)*(g.height+PAGE_GAP)-PAGE_GAP;
 useLayoutEffect(()=>{onPage.current=onPageChange;});
 useEffect(()=>{if(!enabled||!root.current)return;const host=root.current.closest('.note-scroll-canvas') as HTMLElement;const update=()=>setAvailable(old=>{const padding=getComputedStyle(host);const next={width:host.clientWidth-parseFloat(padding.paddingLeft)-parseFloat(padding.paddingRight),height:host.clientHeight-parseFloat(padding.paddingTop)-parseFloat(padding.paddingBottom)};return old.width===next.width&&old.height===next.height?old:next;});let frame=0;const observer=new ResizeObserver(()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;update();});});observer.observe(host);update();return()=>{cancelAnimationFrame(frame);observer.disconnect();};},[enabled]);
 useEffect(()=>{
  if(!enabled)return;let frame=0,disposed=false;
  let measuredDocument:typeof editor.state.doc|undefined,positionedCount=1;
  const measure=()=>{frame=0;if(disposed)return;const began=performance.now(),dom=editor.view.dom;let n=1;
   {
    const box=dom.getBoundingClientRect(),scale=box.width/dom.offsetWidth||1;
    for(const child of Array.from(dom.children)){
     if(child.closest('[data-note-position]')||child.matches('[data-note-companion]'))continue;
     for(const rect of child.getClientRects()){
      const x=(rect.left-box.left)/scale+g.margin+1,y=(rect.top-box.top)/scale+g.margin+1;
      const column=Math.floor(x/g.stride);
      const index=stacked?Math.max(0,Math.floor(y/(g.height+PAGE_GAP)))*2+Math.max(0,Math.min(1,column))+1:Math.max(1,column+1);
      n=Math.max(n,index);
     }
    }
   }
   textCountRef.current=n;
   if(!stacked)n=Math.max(n,positionedPageCount(dom,g.innerWidth+g.margin,g.stride));
   const currentDocument=editor.state.doc;if(currentDocument!==measuredDocument){measuredDocument=currentDocument;positionedCount=1;currentDocument.descendants(node=>{if(node.attrs.caPosition){try{positionedCount=Math.max(positionedCount,Math.min(5000,Number(JSON.parse(node.attrs.caPosition).page)||1));}catch{}}});}n=Math.max(n,positionedCount);countRef.current=n;if(stacked)n=Math.min(5000,Math.max(2,Math.ceil(n/2)*2));setCount(old=>old===n?old:n);const requested=addedPage.current?.page??null;const next=requested!==null&&requested<=n?requested:Math.min(pageRef.current,n);if(pageRef.current!==next){pageRef.current=next;setPage(next);onPage.current(next);}noteBenchmarkPhase(editor,'register layout',performance.now()-began,{pages:n,blocks:dom.childElementCount});};
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure);};
  const onUpdate=({transaction}:{transaction:Transaction})=>{if(!transaction.getMeta('noteInkContentOnly'))schedule();};
  const follow=({transaction}:{transaction:Transaction})=>{if(drawing.current||addedPage.current!==null||transaction.getMeta('noteContextSelection')||transaction.getMeta('notePageInkSelection'))return;requestAnimationFrame(()=>{if(disposed||drawing.current||addedPage.current||editor.view.dom.closest('.note-studio')?.hasAttribute('data-context-open'))return;try{const dom=editor.view.dom,box=dom.getBoundingClientRect(),actualScale=box.width/dom.offsetWidth,at=editor.view.coordsAtPos(editor.state.selection.head),next=Math.max(1,Math.min(countRef.current,registerPageAt(dom,(at.left-box.left)/actualScale+g.margin,(at.top-box.top)/actualScale+g.margin)));if(next!==pageRef.current){pageRef.current=next;setPage(next);onPage.current(next);}}catch{/* Selection can disappear during editor teardown. */}});};
  const observer=new ResizeObserver(schedule);observer.observe(editor.view.dom);for(const child of Array.from(editor.view.dom.children))observer.observe(child);
  const mutations=new MutationObserver(records=>{
   if(records.some(({target})=>!(target instanceof Element&&target.closest('[data-note-page-ink=true]'))))schedule();
  });mutations.observe(editor.view.dom,{subtree:true,childList:true,attributes:true,characterData:true});editor.on('update',onUpdate);editor.on('selectionUpdate',follow);editor.view.dom.addEventListener('load',schedule,true);void document.fonts.ready.then(schedule);schedule();
  return()=>{disposed=true;cancelAnimationFrame(frame);observer.disconnect();mutations.disconnect();editor.off('update',onUpdate);editor.off('selectionUpdate',follow);editor.view.dom.removeEventListener('load',schedule,true);};
 },[editor,enabled,stacked,g.innerWidth,g.innerHeight,g.margin,g.stride,g.height]);
 useEffect(()=>{
  if(!enabled||!root.current||!window.visualViewport)return;
  const host=root.current.closest<HTMLElement>('.note-scroll-canvas');
  const viewport=window.visualViewport;
  if(!host)return;
  let frame=0;
  const reveal=()=>{
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    if(window.innerWidth>719||Math.abs(viewport.scale-1)>.01||window.innerHeight-viewport.height<100||drawing.current||!editor.isFocused)return;
    try{
     const cursor=editor.view.coordsAtPos(editor.state.selection.head);
     const edge=Math.min(host.getBoundingClientRect().bottom,viewport.offsetTop+viewport.height)-24;
     if(cursor.bottom>edge)host.scrollTop+=cursor.bottom-edge;
    }catch{/* The editor can lose selection while the keyboard closes. */}
   });
  };
  viewport.addEventListener('resize',reveal);
  editor.on('selectionUpdate',reveal);
  return()=>{cancelAnimationFrame(frame);viewport.removeEventListener('resize',reveal);editor.off('selectionUpdate',reveal);};
 },[editor,enabled]);
 useLayoutEffect(()=>{
  const windowElement=windowRef.current,scrollbar=scrollbarRef.current;
  const spacer=scrollbar?.firstElementChild as HTMLElement|undefined;
  if(!enabled||!windowElement||!scrollbar||!spacer)return;
  const sync=()=>{if(scrollbar.scrollLeft!==windowElement.scrollLeft)scrollbar.scrollLeft=windowElement.scrollLeft;};
  const pan=()=>{if(windowElement.scrollLeft!==scrollbar.scrollLeft)windowElement.scrollLeft=scrollbar.scrollLeft;};
  const measure=()=>{
   const overflow=windowElement.scrollWidth-windowElement.clientWidth;
   scrollbar.hidden=overflow<=1;
   spacer.style.width=(scrollbar.clientWidth+Math.max(0,overflow))+'px';
   sync();
  };
  const observer=new ResizeObserver(measure);
  observer.observe(windowElement);
  observer.observe(scrollbar);
  windowElement.addEventListener('scroll',sync);
  scrollbar.addEventListener('scroll',pan);
  measure();
  return()=>{
   observer.disconnect();
   windowElement.removeEventListener('scroll',sync);
   scrollbar.removeEventListener('scroll',pan);
  };
 },[enabled,scrollbarHost,sheets,safeScale,g.stride,stacked]);
 const zoomAnchor=useRef<{clientX:number;clientY:number;paperX:number;paperY:number}|null>(null),scaleRef=useRef(safeScale);
 const previousView=useRef({page:start,request:pageRequest});
 const rememberZoomPoint=(x:number,y:number)=>{
  const track=windowRef.current?.querySelector('.note-register-track');
  if(!track)return;
  const box=track.getBoundingClientRect();
  zoomAnchor.current={clientX:x,clientY:y,paperX:(x-box.left)/scaleRef.current,paperY:(y-box.top)/scaleRef.current};
 };
 const chooseZoom=(value:typeof zoom)=>{
  if(value===zoom)return;
  const windowElement=windowRef.current,host=windowElement?.closest<HTMLElement>('.note-scroll-canvas');
  if(windowElement&&host){
   const windowBox=windowElement.getBoundingClientRect(),canvasBox=host.getBoundingClientRect();
   rememberZoomPoint(windowBox.left+windowBox.width/2,canvasBox.top+Math.min(canvasBox.height,windowBox.height)/2);
  }
  setZoom(value);
 };
 useLayoutEffect(()=>{
  scaleRef.current=safeScale;
  if(!enabled||!windowRef.current)return;
  const el=windowRef.current,host=el.closest('.note-scroll-canvas') as HTMLElement,anchor=zoomAnchor.current;
  const previous=previousView.current;
  previousView.current={page:start,request:pageRequest};
  if(anchor){
   zoomAnchor.current=null;
   const box=el.querySelector('.note-register-track')?.getBoundingClientRect();
   if(box){
    el.scrollLeft+=box.left+anchor.paperX*safeScale-anchor.clientX;
    host.scrollTop+=box.top+anchor.paperY*safeScale-anchor.clientY;
   }
   if(!addedPage.current)return;
  }
  if(inkPointerPage.current===start&&!addedPage.current&&previous.request===pageRequest){
   inkPointerPage.current=null;
   return;
  }
  inkPointerPage.current=null;
  const pending=addedPage.current;
  const appended=pending?.page===start;
  const animate=appended&&document.documentElement.dataset.reduceMotion!=='true'&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const behavior=animate?'smooth':'instant';
  const pageElements=el.querySelectorAll<HTMLElement>('.note-register-sheet');
  if(!appended&&previous.page===start&&previous.request===pageRequest)return;
  const reveal=()=>{
   if(stacked){
    const sheet=pageElements[start-1];
    if(sheet){
     const viewport=host.getBoundingClientRect(),rect=sheet.getBoundingClientRect();
     const hostScale=viewport.width/host.offsetWidth||1;
     const top=(rect.top-viewport.top)/hostScale+host.scrollTop;
     if(appended||rect.top<viewport.top||rect.bottom>viewport.bottom)host.scrollTo({top:top-8,behavior});
    }
   }else el.scrollTo({left:(start-1)*g.stride*safeScale,behavior});
  };
  if(!appended){reveal();return;}
  editor.view.dom.focus({preventScroll:true});
  if(!animate){addedPage.current=null;reveal();return;}

  // Let the restored viewport paint before starting a smooth scroll.
  const restore=()=>{
   host.scrollTo({top:pending.top,behavior:'instant'});
   el.scrollTo({left:pending.left,behavior:'instant'});
  };
  restore();
  let frame=requestAnimationFrame(()=>{
   restore();
   frame=requestAnimationFrame(()=>{
    addedPage.current=null;
    reveal();
    const motionStyle=getComputedStyle(host);
    const duration=motionDuration(host,"emphasis");
    const easing=motionStyle.getPropertyValue('--ease-emphasized').trim();
    if(!duration||!easing)return;
    const end=Math.min(pageElements.length,stacked?start+1:start);
    for(let i=start-1;i<end;i++){
     pageElements[i].animate(
      [{opacity:.2,transform:'translateY(32px)'},{opacity:1,transform:'translateY(0)'}],
      {duration,easing}
     );
    }
   });
  });
  return()=>cancelAnimationFrame(frame);
 },[start,count,safeScale,enabled,stacked,g.height,g.stride,editor,pageRequest,zoom]);
 useEffect(()=>{const el=windowRef.current;if(!enabled||!el)return;let pinch:{distance:number;scale:number}|null=null,frame=0,pending=scaleRef.current,point={x:0,y:0};
 const distance=(t:TouchList)=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
 const apply=(value:number,x:number,y:number)=>{
  pending=Math.max(.15,Math.min(3,value));
  point={x,y};
  if(!frame)frame=requestAnimationFrame(()=>{
   frame=0;
   if(Math.abs(pending-scaleRef.current)<.0001)return;
   rememberZoomPoint(point.x,point.y);
   setZoom(pending);
  });
 };
 const pointers=new Set<number>();const pointerDown=(e:PointerEvent)=>{if(e.pointerType!=='touch')return;pointers.add(e.pointerId);if(pointers.size>1){for(const pointerId of Array.from(pointers))window.dispatchEvent(new PointerEvent('pointercancel',{pointerId,pointerType:'touch'}));e.stopPropagation();}};const pointerEnd=(e:PointerEvent)=>{pointers.delete(e.pointerId);};
 const begin=(e:TouchEvent)=>{if(e.touches.length===2){e.preventDefault();pinch={distance:distance(e.touches),scale:scaleRef.current};}};
 const move=(e:TouchEvent)=>{if(!pinch||e.touches.length!==2)return;e.preventDefault();e.stopPropagation();apply(pinch.scale*distance(e.touches)/Math.max(1,pinch.distance),(e.touches[0].clientX+e.touches[1].clientX)/2,(e.touches[0].clientY+e.touches[1].clientY)/2);};
 const end=()=>{pinch=null;};const wheel=(e:WheelEvent)=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();apply(scaleRef.current*Math.exp(-e.deltaY*.005),e.clientX,e.clientY);};
 el.addEventListener('pointerdown',pointerDown,true);window.addEventListener('pointerup',pointerEnd);window.addEventListener('pointercancel',pointerEnd);el.addEventListener('touchstart',begin,{passive:false,capture:true});el.addEventListener('touchmove',move,{passive:false,capture:true});el.addEventListener('touchend',end);el.addEventListener('touchcancel',end);el.addEventListener('wheel',wheel,{passive:false});return()=>{cancelAnimationFrame(frame);el.removeEventListener('pointerdown',pointerDown,true);window.removeEventListener('pointerup',pointerEnd);window.removeEventListener('pointercancel',pointerEnd);el.removeEventListener('touchstart',begin,true);el.removeEventListener('touchmove',move,true);el.removeEventListener('touchend',end);el.removeEventListener('touchcancel',end);el.removeEventListener('wheel',wheel);};},[enabled]);
 const go=(next:number)=>{const n=Math.max(1,Math.min(count,next));pageRef.current=n;setPage(n);onPage.current(n);};
 const [appliedRequest,setAppliedRequest]=useState(pageRequest);
 if(appliedRequest!==pageRequest){
  setAppliedRequest(pageRequest);
  if(enabled&&pageRequest)setPage(Math.min(count,Math.max(1,pageRequest.page)));
 }
 useEffect(()=>{pageRef.current=page;onPage.current(page);},[page]);
 function drawOnSheet(event:ReactPointerEvent<HTMLDivElement>){
  if(!enabled||!inkMode||!event.isPrimary||event.button!==0&&event.button!==5)return;
  const target=event.target as Element;
  if(target.closest('.note-ink-canvas,button,input,select,textarea,[role=toolbar]'))return;
  const track=windowRef.current?.querySelector<HTMLElement>('.note-register-track');
  if(!track||!track.contains(target))return;
  const box=track.getBoundingClientRect(),actualScale=box.width/track.offsetWidth||safeScale;
  const x=(event.clientX-box.left)/actualScale,y=(event.clientY-box.top)/actualScale;
  const page=registerPageAt(editor.view.dom,x,y);
  const offset=registerPageOffset(editor.view.dom,page);
  if(page>count||x<offset.x||x>=offset.x+g.width||y<offset.y||y>=offset.y+g.height)return;
  const paper=track.querySelectorAll<HTMLElement>('.note-register-sheet')[page-1]?.getBoundingClientRect();
  if(!paper)return;
  const surface=onPageInk(page);
  if(!surface)return;
  if(page!==pageRef.current){inkPointerPage.current=page;go(page);}
  event.stopPropagation();
  surface.dispatchEvent(new CustomEvent('note-ink-start',{detail:{pointer:event.nativeEvent,paper}}));
 }
 function typeOnBlankSheet(event:MouseEvent<HTMLDivElement>){
  if(!enabled||inkMode||!editor.isEditable||textCountRef.current>=count)return;
  const target=event.target as Element;
  if(target.closest('button,input,select,textarea,a,[contenteditable="false"]'))return;
  const track=windowRef.current?.querySelector<HTMLElement>('.note-register-track');
  if(!track||!track.contains(target))return;
  const box=track.getBoundingClientRect(),actualScale=box.width/track.offsetWidth||safeScale;
  const x=(event.clientX-box.left)/actualScale,y=(event.clientY-box.top)/actualScale;
  const targetPage=registerPageAt(editor.view.dom,x,y);
  if(targetPage<=textCountRef.current||targetPage>count)return;
  const offset=registerPageOffset(editor.view.dom,targetPage);
  if(x<offset.x||x>=offset.x+g.width||y<offset.y||y>=offset.y+g.height)return;
  const nodes=[];
  for(let n=textCountRef.current;n<targetPage;n++)nodes.push(editor.schema.nodes.pageBreak.create(),editor.schema.nodes.paragraph.create());
  const tr=closeHistory(editor.state.tr).insert(editor.state.doc.content.size,nodes);
  tr.setSelection(TextSelection.near(tr.doc.resolve(tr.doc.content.size-1),-1));
  pageRef.current=targetPage;
  setPage(targetPage);
  onPage.current(targetPage);
  editor.view.dispatch(tr);
  editor.view.focus();
 }
 const addPage=()=>{
  if(!editor.isEditable||count>=5000||addedPage.current)return;
  let free=false;
  editor.state.doc.descendants(node=>{if(node.attrs.caPosition&&!node.attrs.pageInk)free=true;});
  const next=count+1,last=Math.min(5000,count+spread),nodes=[];
  let firstNew=editor.state.doc.content.size+1;
  if(free){
   for(let target=next;target<=last;target++)nodes.push(editor.schema.nodes.paragraph.create({
    blockId:'block-'+crypto.randomUUID(),caPosition:JSON.stringify({version:2,page:target,x:g.margin,y:g.margin}),width:80
   }));
  }else{
   for(let target=textCountRef.current+1;target<=last;target++){
    const pageBreak=editor.schema.nodes.pageBreak.create(),paragraph=editor.schema.nodes.paragraph.create();
    if(target<=next)firstNew+=pageBreak.nodeSize+(target<next?paragraph.nodeSize:0);
    nodes.push(pageBreak,paragraph);
   }
  }
  const tr=closeHistory(editor.state.tr).insert(editor.state.doc.content.size,nodes);
  tr.setSelection(TextSelection.near(tr.doc.resolve(firstNew),1));
  const viewport=windowRef.current,canvas=viewport?.closest<HTMLElement>('.note-scroll-canvas');
  addedPage.current={page:next,top:canvas?.scrollTop??0,left:viewport?.scrollLeft??0};
  editor.view.dispatch(tr);
 };
 const lineStep=notebookLineStep(layout);
 const style={'--note-line-step':lineStep+'px','--register-width':g.width+'px','--register-height':g.height+'px','--register-margin':g.margin+'px','--register-inner-width':g.innerWidth+'px','--register-inner-height':g.innerHeight+'px','--register-gap':PAGE_GAP+'px','--register-stride':g.stride+'px','--register-scale':safeScale,'--register-view-width':spreadWidth*safeScale+'px','--register-track-width':(stacked?spreadWidth:count*g.stride-PAGE_GAP)+'px','--register-stack-height':stackHeight+'px'} as CSSProperties;
 return <div ref={root} className={enabled?'note-register':'note-continuous'} data-notebook-lines={enabled&&lineStep>0} data-stacked-register={stacked} data-page-count={count} data-active-page={page} style={style} onPointerDownCapture={drawOnSheet} onClick={event=>{typeOnBlankSheet(event);if(editor.isEditable&&(event.target as Element).closest('td,th'))queueMicrotask(()=>{if(!editor.isDestroyed&&document.activeElement===document.body)editor.view.focus();});}} onDoubleClick={event=>{const el=event.target as HTMLElement;if(!enabled||inkMode||!editor.isEditable||!el.matches('.note-register-sheet,.note-register-track,.note-document'))return;const track=root.current?.querySelector('.note-register-track')?.getBoundingClientRect();if(!track)return;event.preventDefault();const rawX=(event.clientX-track.left)/safeScale,rawY=(event.clientY-track.top)/safeScale,page=Math.min(count,registerPageAt(editor.view.dom,rawX,rawY)),offset=registerPageOffset(editor.view.dom,page),x=Math.max(0,Math.min(g.width-80,rawX-offset.x)),y=Math.max(0,Math.min(g.height-40,rawY-offset.y)),at=editor.state.doc.content.size;const node=editor.schema.nodes.paragraph.create({blockId:'block-'+crypto.randomUUID(),caPosition:JSON.stringify({version:2,page,x:Math.round(x),y:Math.round(y)}),width:Math.max(10,Math.min(50,Math.floor((g.width-x)/g.width*100)))});const tr=closeHistory(editor.state.tr).insert(at,node);tr.setSelection(TextSelection.create(tr.doc,at+1));editor.view.dispatch(tr);editor.view.focus();}}>
 {enabled&&scrollbarHost?createPortal(<div className="note-register-scrollbar" ref={scrollbarRef} role="region"
  aria-label="Scroll register horizontally" tabIndex={0}><div/></div>,scrollbarHost):null}
 {enabled&&navigationHost?createPortal(<nav className="note-register-nav" aria-label="Register pages"><div><button type="button" aria-label="Previous page" disabled={start===1} onClick={()=>go(Math.max(1,start-1))}>‹</button><label>Page<select aria-label="Selected page" value={Math.min(page,count)} onChange={e=>go(Number(e.target.value))}>{Array.from({length:count},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select><span>of {count}</span></label><button type="button" aria-label="Next page" disabled={start+1>count} onClick={()=>go(start+1)}>›</button><button type="button" className="note-register-add" aria-label={stacked?"Add spread":"Add page"} disabled={!editor.isEditable||count>=5000} onClick={addPage}>+</button></div><label><span className="sr-only">Page zoom</span><select aria-label="Page zoom" value={zoom} onChange={e=>chooseZoom(['auto','width','page'].includes(e.target.value)?e.target.value as 'auto'|'width'|'page':Number(e.target.value))}><option value="auto">Automatic</option><option value="width">Fit width</option><option value="page">Fit page</option>{Array.from(new Set([.5,.75,1,1.25,1.5,...(typeof zoom==='number'?[zoom]:[])])).sort((a,b)=>a-b).map(n=><option key={n} value={n}>{Math.round(n*100)}%</option>)}</select><small>{Math.round(safeScale*100)}%</small></label></nav>,navigationHost):null}
 <div ref={windowRef} className="note-register-window"><div className="note-register-track">
 {enabled?<div className="note-register-sheets">{Array.from({length:sheets},(_,i)=>{const n=i+1,paper=n>=paperWindow.first&&n<=paperWindow.last?paperLinesFor(layout,n):null;return <div key={n} className="note-register-sheet" data-active={n===page} onClick={()=>{pageRef.current=n;setPage(n);onPage.current(n);}} style={{left:(stacked?i%2:i)*g.stride,top:stacked?Math.floor(i/2)*(g.height+PAGE_GAP):0}}>{paper&&<><div className="note-register-ruling" data-line-style={paper.style} style={{backgroundImage:paperBackground(paper)}}/>{paper.marginLine?<span className="note-register-margin-line"/>:null}<header className="note-register-heading" aria-hidden="true">
 <span className="note-register-topic">Topic <span>{layout.header||title}</span></span>
 <span className="note-register-date">Date <span/></span>
 {layout.pageNumbers?<span className="note-register-page-number">Page <span>{n}</span></span>:null}
 </header><footer aria-hidden="true"><AssetImage id="brand.horizontal" className="note-register-brand" alt=""/><span>{layout.footer}</span></footer></>}</div>;})}</div>:null}
 <div className="note-register-content">{children}</div>
 </div></div>
 {enabled&&editor.isEditable?<div className="note-register-bottom">
  <button type="button" aria-label={stacked?'Add spread below':'Add page below'} title={stacked?'Add spread below':'Add page below'} disabled={count>=5000} onClick={addPage}>+</button>
 </div>:null}
 </div>;
}
