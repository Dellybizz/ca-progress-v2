import {noteGestureBenchmark} from './performance-benchmark';
import type {Editor} from '@tiptap/core';
import {closeHistory} from '@tiptap/pm/history';
import {freePosition} from './manipulation';
import {EMPTY_INK,INK_HEIGHT,INK_WIDTH,readInkNode,rememberInkNode,serializeInk,renderInkStroke,type InkPoint,type InkStroke} from './ink-model';

type Sample={x:number;y:number;pressure:number};
type Paper={page:number;sheet:HTMLElement;rect:DOMRect;strokes:InkStroke[];overlay:SVGSVGElement|null;preview:SVGGElement|null;painted:number};
type Brush=Pick<InkStroke,'tool'|'color'|'width'|'brush'>;

/** Clip to each sheet independently so no ink connects through the gutter. */
export function clipPaperSegment(a:Sample,b:Sample,box:Pick<DOMRect,'left'|'top'|'right'|'bottom'>):[Sample,Sample]|null{
 const dx=b.x-a.x,dy=b.y-a.y;
 let enter=0,exit=1;
 for(const [slope,distance] of [[-dx,a.x-box.left],[dx,box.right-a.x],[-dy,a.y-box.top],[dy,box.bottom-a.y]]){
  if(!slope){if(distance<0)return null;continue;}
  const t=distance/slope;
  if(slope<0)enter=Math.max(enter,t);else exit=Math.min(exit,t);
  if(enter>exit)return null;
 }
 const at=(t:number)=>({x:a.x+dx*t,y:a.y+dy*t,pressure:a.pressure+(b.pressure-a.pressure)*t});
 return [at(enter),at(exit)];
}

export function startPageInkGesture(editor:Editor,surface:SVGSVGElement,event:PointerEvent,brush:Brush,
 finish:()=>void,report:(message:string)=>void,paperAtStart?:DOMRectReadOnly){
 const track=surface.closest('.note-register-track');
 const canvas=track?.closest('.note-scroll-canvas')?.getBoundingClientRect();
 if(!track||!canvas)return null;
 const sheets=track.querySelector('.note-register-sheets')?.children;
 const firstSheet=sheets?.[0] as HTMLElement|undefined;
 if(!sheets||!firstSheet)return null;
 const register=track.closest<HTMLElement>('.note-register');
 const stacked=register?.dataset.stackedRegister==='true';
 const firstBox=firstSheet.getBoundingClientRect();
 const width=Number.parseFloat(register?.style.getPropertyValue('--register-width')??'');
 const gap=Number.parseFloat(register?.style.getPropertyValue('--register-gap')??'')*firstBox.width/width||0;
 const stride=(stacked?firstBox.height:firstBox.width)+gap;
 if(!stride)return null;
 const firstIndex=Math.max(0,Math.floor((stacked?canvas.top-firstBox.top:canvas.left-firstBox.left)/stride))*(stacked?2:1);
 const lastIndex=Math.min(sheets.length,Math.ceil((stacked?canvas.bottom-firstBox.top:canvas.right-firstBox.left)/stride)*(stacked?2:1));
 const papers:Paper[]=[];
 for(let index=firstIndex;index<lastIndex;index++){
  const sheet=sheets[index] as HTMLElement,rect=sheet.getBoundingClientRect();
  if(rect.bottom>canvas.top&&rect.top<canvas.bottom&&rect.right>canvas.left&&rect.left<canvas.right){
   papers.push({page:index+1,sheet,rect,strokes:[],overlay:null,preview:null,painted:0});
  }
 }
 const sample=(e:PointerEvent)=>({x:e.clientX,y:e.clientY,pressure:e.pointerType==='pen'?Math.round(Math.max(.05,e.pressure)*100)/100:.5});
 const first=sample(event);
 const trace=noteGestureBenchmark(editor,brush.tool,event.pointerType,0);
 const startPaper=papers.find(({rect})=>first.x>=rect.left&&first.x<=rect.right&&first.y>=rect.top&&first.y<=rect.bottom);
 if(startPaper&&paperAtStart)startPaper.rect=DOMRect.fromRect(paperAtStart);
 let previous=first,frame=0,moved=false,done=false;
 const doc=editor.state.doc,dirty=new Set<Paper>();
 const position=(point:Sample,rect:DOMRect):InkPoint=>[
  Math.round(Math.max(0,Math.min(1,(point.x-rect.left)/rect.width))*INK_WIDTH*100)/100,
  Math.round(Math.max(0,Math.min(1,(point.y-rect.top)/rect.height))*INK_HEIGHT*100)/100,
  point.pressure
 ];
 const paint=()=>{
  const began=performance.now();
  frame=0;
  for(const paper of dirty){
   if(!paper.overlay){
    const overlay=document.createElementNS('http://www.w3.org/2000/svg','svg');
    overlay.setAttribute('viewBox',`0 0 ${INK_WIDTH} ${INK_HEIGHT}`);
    overlay.setAttribute('preserveAspectRatio','none');
    overlay.setAttribute('aria-hidden','true');
    overlay.classList.add('note-page-stroke-preview');
    paper.sheet.append(overlay);
    paper.overlay=overlay;
    paper.preview=document.createElementNS('http://www.w3.org/2000/svg','g');
    overlay.append(paper.preview);
   }
   const active=paper.strokes.length-1;
   for(;paper.painted<active;paper.painted++){
    paper.preview!.insertAdjacentHTML('beforebegin',renderInkStroke(paper.strokes[paper.painted]));
   }
   const markup=renderInkStroke(paper.strokes[active]);
   trace.render(markup.length,0);
   paper.preview!.innerHTML=markup;
  }
  dirty.clear();
  trace.paint(performance.now()-began);
 };
 const add=(a:Sample,b:Sample)=>{
  for(const paper of papers){
   const clip=clipPaperSegment(a,b,paper.rect);
   if(!clip)continue;
   const start=position(clip[0],paper.rect),end=position(clip[1],paper.rect);
   const last=paper.strokes.at(-1),lastPoint=last?.points.at(-1);
   if(last&&last.points.length<4000&&lastPoint?.[0]===start[0]&&lastPoint[1]===start[1]){
    if(start[0]!==end[0]||start[1]!==end[1])last.points.push(end);
   }else paper.strokes.push({...brush,id:crypto.randomUUID(),points:start[0]===end[0]&&start[1]===end[1]?[start]:[start,end]});
   dirty.add(paper);
  }
  if(dirty.size&&!frame)frame=requestAnimationFrame(paint);
 };
 const record=(next:Sample)=>{
  trace.sample();
  if(!moved&&Math.hypot(next.x-first.x,next.y-first.y)<2)return;
  moved=true;
  add(previous,next);
  previous=next;
 };
 const cleanup=()=>{
  if(done)return;
  done=true;
  cancelAnimationFrame(frame);
  surface.removeEventListener('pointermove',move);
  surface.removeEventListener('pointerup',up);
  surface.removeEventListener('pointercancel',cancel);
  surface.removeEventListener('lostpointercapture',cancel);
  if(surface.hasPointerCapture(event.pointerId))surface.releasePointerCapture(event.pointerId);
  for(const page of papers)page.overlay?.remove();
  finish();
 };
 const cancel=(e?:PointerEvent)=>{
  if(!done&&(!e||e.pointerId===event.pointerId)){cleanup();trace.end('cancelled',0,0);}
 };
 const move=(e:PointerEvent)=>{
  if(e.pointerId!==event.pointerId)return;
  if(e.pointerType==='mouse'&&(e.buttons&1)===0){cancel(e);return;}
  e.preventDefault();
  const samples=e.getCoalescedEvents?.();
  for(const part of samples?.length?samples:[e])record(sample(part));
 };
 const up=(e:PointerEvent)=>{
  if(e.pointerId!==event.pointerId)return;
  const began=performance.now();let outcome='unchanged';
  record(sample(e));
  if(!moved&&event.pointerType==='pen')add(first,first);
  cleanup();
  if(editor.state.doc!==doc||!editor.isEditable){trace.end('cancelled',0,0);return;}
  try{
   const existing=new Map<number,{offset:number;node:typeof doc}>();
   doc.forEach((node,offset)=>{
    if(node.type.name!=='ink'||!node.attrs.pageInk)return;
    const position=freePosition(node.attrs.caPosition);
    if(position)existing.set(position.page,{node,offset});
   });
   const tr=closeHistory(editor.state.tr);
   let addedLayer=false;
   for(const paper of papers){
    if(!paper.strokes.length)continue;
    const current=existing.get(paper.page),data=current?readInkNode(current.node):EMPTY_INK;
    const next={version:1 as const,strokes:[...data.strokes,...paper.strokes]};
    const encodeStart=performance.now();
    const payload=serializeInk(next);trace.phase('serialization',performance.now()-encodeStart);
    const position=current?tr.mapping.map(current.offset):tr.doc.content.size;
    if(current)tr.setNodeMarkup(position,undefined,{...current.node.attrs,data:payload});
    else {
     addedLayer=true;
     tr.insert(position,editor.schema.nodes.ink.create({
      pageInk:true,caPosition:JSON.stringify({version:2,page:paper.page,x:0,y:0}),data:payload
     }));
    }
    const revised=tr.doc.nodeAt(position);
    if(revised)rememberInkNode(revised,next);
   }
   if(tr.docChanged){outcome='committed';if(!addedLayer)tr.setMeta('noteInkContentOnly',true);editor.view.dispatch(tr);editor.view.dispatch(closeHistory(editor.state.tr));}
  }catch(error){outcome='rejected';report(error instanceof Error?error.message:'Could not save the stroke.');}
  finally{trace.end(outcome,performance.now()-began,papers.reduce((total,paper)=>total+paper.strokes.length,0));}
 };
 try{surface.setPointerCapture(event.pointerId);}catch{return null;}
 surface.addEventListener('pointermove',move);
 surface.addEventListener('pointerup',up);
 surface.addEventListener('pointercancel',cancel);
 surface.addEventListener('lostpointercapture',cancel);
 return cancel;
}
