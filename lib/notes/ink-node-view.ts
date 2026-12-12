'use client';
import {Node,type Editor,type NodeViewRendererProps} from '@tiptap/core';
import {NodeSelection} from '@tiptap/pm/state';
import {startPageInkGesture} from './page-ink-gesture';
import {closeHistory} from '@tiptap/pm/history';
import {EMPTY_INK,parseInk,validateInk,renderInkStroke,inkIntersectsLasso,eraseInkSegment,expandInkSelection,duplicateInk,alignInk,withBoundInkArrows,isInkShape,inkBounds,INK_BRUSHES,type InkBrush,type InkAlignment,inkHit,transformInk,type InkPoint,type InkStroke,type InkData,INK_POINTS} from './ink-model';

/** A drawing is a document block: strokes retain fixed coordinates as surrounding text reflows. */
export const Ink=Node.create({name:'ink',group:'block',atom:true,draggable:false,
 addAttributes(){return {data:{default:JSON.stringify(EMPTY_INK)},label:{default:'Handwriting'},width:{default:100},pageInk:{default:null}};},
 parseHTML(){return [];}, // Ink is accepted only through the validated structured protocol, never pasted SVG.
 renderHTML({node,HTMLAttributes}){return ['figure',{...HTMLAttributes,class:'note-ink-output'},['figcaption',node.attrs.label],['div','Handwriting · open the structured note to edit']];},
 addNodeView(){return inkNodeView;}
});
type Tool='text'|'pen'|'highlighter'|'eraser'|'lasso'|'line'|'rectangle'|'ellipse';
type BrushPreset=keyof typeof INK_BRUSHES|'custom';
const pageTools=new WeakMap<Editor,{tool:Tool;color:string;width:number;finger:boolean;preset:BrushPreset;custom:InkBrush;eraserMode:string;eraserSize:number}>();
function inkNodeView({node:initial,editor,getPos}:NodeViewRendererProps){
 let errorMessage='';let node=initial,data=parseInk(node.attrs.data),tool:Tool=data.strokes.length?'text':'pen',color='#2563eb',width=3,finger=false,selection=new Set<string>(),active:number|null=null,cancelGesture:(()=>void)|null=null;
 const dom=document.createElement('figure');dom.className='note-ink';dom.contentEditable='false';
 const pageInk=node.attrs.pageInk===true;
 if(pageInk)dom.dataset.notePageInk='true';
 const modeChanged=(drawing:boolean)=>dom.dispatchEvent(new CustomEvent('note-ink-mode',{bubbles:true,detail:drawing}));
 let preset:BrushPreset='pen',custom:InkBrush={...INK_BRUSHES.pen.options};
 let eraserMode='segment',eraserSize=12;
 const remember=()=>{if(pageInk)pageTools.set(editor,{tool,color,width,finger,preset,custom,eraserMode,eraserSize});};
 const brushOptions=()=>preset==='custom'?custom:INK_BRUSHES[preset].options;
 const brushAttributes=()=>({brush:{...brushOptions()}});


 let selected=false;
 const screenWidth=window.matchMedia('(max-width:719px)');
 let resizeToolbar=0;
 const rehomeTools=()=>{cancelAnimationFrame(resizeToolbar);resizeToolbar=requestAnimationFrame(()=>{renderTools();});};
 screenWidth.addEventListener('change',rehomeTools);
 const isPageSurface=()=>pageInk&&!!dom.closest('.note-register');

 const toolbar=document.createElement('div');toolbar.className='note-ink-tools';toolbar.setAttribute('role','toolbar');toolbar.setAttribute('aria-label','Handwriting tools');
 const top=document.createElement('div');top.className='note-ink-heading';
 const label=document.createElement('input');label.value=node.attrs.label;label.maxLength=160;label.setAttribute('aria-label','Drawing label');
 const status=document.createElement('span');status.className='note-ink-status';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
 top.append(label,status);dom.append(top,toolbar);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 1000 600');svg.setAttribute('aria-label','Drawing surface');svg.setAttribute('role','group');svg.setAttribute('tabindex','0');svg.classList.add('note-ink-canvas');if(pageInk)svg.setAttribute('preserveAspectRatio','none');
 const graphic=document.createElementNS(svg.namespaceURI,'g'),overlay=document.createElementNS(svg.namespaceURI,'g');svg.append(graphic,overlay);dom.append(svg);
 const hint=document.createElement('div');hint.className='note-ink-hint';hint.textContent='Anchored drawing · Text scrolls · Draw with pen or mouse · Enable finger drawing for touch';dom.append(hint);
 function selectNode(){const pos=getPos();if(typeof pos==='number'&&(!editor.state.selection.eq(NodeSelection.create(editor.state.doc,pos))))editor.commands.setNodeSelection(pos);}
 function commit(next:InkData,patch:Record<string,unknown>={}){
  try{next={...next,strokes:withBoundInkArrows(next.strokes)};validateInk(next);errorMessage='';const pos=getPos();if(typeof pos!=='number')return false;const tr=closeHistory(editor.state.tr).setNodeMarkup(pos,undefined,{...node.attrs,...patch,data:JSON.stringify(next)});editor.view.dispatch(tr);editor.view.dispatch(closeHistory(editor.state.tr));return true;}
  catch(error){errorMessage=error instanceof Error?error.message:'Drawing could not be saved.';render();return false;}
 }
 label.onchange=()=>commit(data,{label:label.value.trim()||'Handwriting'});
 const icons:Record<string,string>={Select:'M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4',Shrink:'M5 12h14 M12 5v14 M5 12l3-3 M5 12l3 3 M19 12l-3-3 M19 12l-3 3',Enlarge:'M4 12h16 M12 4v16 M4 12l3-3 M4 12l3 3 M20 12l-3-3 M20 12l-3 3',Delete:'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 10v7 M14 10v7',Text:'M4 5h16M12 5v14M8 19h8',Pen:'m4 20 4-1L20 7l-3-3L5 16Z M14 7l3 3',Highlighter:'m5 15 8-8 5 5-8 8H5Z M13 7l2-3 5 5-2 3',Eraser:'m4 14 8-10 8 7-8 9H9Z M8 10l8 7',Lasso:'M18 15c5-6 0-12-7-11S1 13 6 17s12 3 12-1c0-4-7-3-7 1s2 5 5 4',Line:'M4 20 20 4',Rectangle:'M4 5h16v14H4Z',Ellipse:'M20 12a8 6 0 1 1-16 0 8 6 0 1 1 16 0',Undo:'m8 4-5 5 5 5 M3 9h10a7 7 0 0 1 0 14',Redo:'m16 4 5 5-5 5 M21 9h-10a7 7 0 0 0 0 14'};
 function button(name:string,action:()=>void,icon?:string){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',name);b.title=name;if(icon){b.innerHTML=`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[icon]}"/></svg>`;}else b.textContent=name;b.onclick=event=>{event.preventDefault();event.stopPropagation();action();};toolbar.append(b);return b;}
 const tools=new Map<Tool,HTMLButtonElement>();
 for(const [id,name] of [['text','Text'],['pen','Pen'],['highlighter','Highlighter'],['eraser','Eraser'],['lasso','Lasso'],['line','Line'],['rectangle','Rectangle'],['ellipse','Ellipse']] as [Tool,string][]){tools.set(id,button(name,()=>{cancelGesture?.();tool=id;selectNode();remember();if(pageInk)modeChanged(id!=='text');renderTools();},name));}
 const colorLabel=document.createElement('label');colorLabel.className='note-ink-color';colorLabel.title='Ink colour';const colorInput=document.createElement('input');colorInput.type='color';colorInput.value=color;colorInput.setAttribute('aria-label','Ink colour');colorInput.oninput=()=>{color=colorInput.value;remember();};colorLabel.append(colorInput);toolbar.append(colorLabel);
 const size=document.createElement('select');size.setAttribute('aria-label','Stroke width');for(const v of [1,2,3,4,5,6,8,10,12,16,20,24,32]){const o=document.createElement('option');o.value=String(v);o.textContent=v+' px';size.append(o);}size.value=String(width);size.onchange=()=>{width=Number(size.value);remember();};toolbar.append(size);
 const brushPreset=document.createElement('select');
 brushPreset.setAttribute('aria-label','Pen style');
 for(const [key,name] of [...Object.entries(INK_BRUSHES).map(([id,brush])=>[id,brush.name]),['custom','Custom pen']]){
  const option=document.createElement('option');option.value=key;option.textContent=name;brushPreset.append(option);
 }
 toolbar.append(brushPreset);
 const brushSettings=document.createElement('fieldset');
 brushSettings.className='note-custom-brush';
 const legend=document.createElement('legend');legend.textContent='Custom pen';brushSettings.append(legend);
 const sliders=new Map<Exclude<keyof InkBrush,'tip'>,HTMLInputElement>();
 for(const [key,name,max] of [['pressure','Pressure response',1],['smoothing','Smoothing',1],['streamline','Stabilization',1],['taper','Tip taper',32],['angle','Nib angle',180],['opacity','Opacity',1]] as const){
  const label=document.createElement('label');
  const input=document.createElement('input');input.type='range';input.min=key==='opacity'?'.1':'0';input.max=String(max);input.step=max===1?'.05':'1';
  input.oninput=()=>{custom={...custom,[key]:Number(input.value)};remember();};
  label.append(name,input);brushSettings.append(label);sliders.set(key,input);
 }
 const tip=document.createElement('select');
 tip.setAttribute('aria-label','Custom nib');
 for(const [value,label] of [['round','Round'],['chisel','Chisel'],['polyline','Technical'],['graphite','Graphite']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;tip.append(option);
 }
 tip.onchange=()=>{custom={...custom,tip:tip.value as InkBrush['tip']};remember();renderTools();};
 brushSettings.prepend(tip);
 toolbar.append(brushSettings);
 brushPreset.onchange=()=>{
  cancelGesture?.();
  const next=brushPreset.value as BrushPreset;
  if(next==='custom')custom={...brushOptions()};
  else width=INK_BRUSHES[next].width;
  preset=next;tool='pen';selectNode();remember();
  if(pageInk)modeChanged(true);
  renderTools();
 };
 const eraserOptions=document.createElement('select');
 eraserOptions.setAttribute('aria-label','Eraser mode');
 for(const [value,label] of [['segment','Partial eraser'],['stroke','Whole stroke']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;eraserOptions.append(option);
 }
 eraserOptions.onchange=()=>{cancelGesture?.();eraserMode=eraserOptions.value;remember();};
 const eraserWidth=document.createElement('select');
 eraserWidth.setAttribute('aria-label','Eraser size');
 for(const value of [6,12,20,32]){
  const option=document.createElement('option');option.value=String(value);option.textContent=`Eraser ${value} px`;eraserWidth.append(option);
 }
 eraserWidth.onchange=()=>{cancelGesture?.();eraserSize=Number(eraserWidth.value);remember();};
 toolbar.append(eraserOptions,eraserWidth);
 const fingerLabel=document.createElement('label');fingerLabel.className='note-ink-finger';const fingerInput=document.createElement('input');fingerInput.type='checkbox';fingerInput.onchange=()=>{cancelGesture?.();finger=fingerInput.checked;remember();renderTools();};fingerLabel.append(fingerInput,'Finger draw');toolbar.append(fingerLabel);
 const undo=button('Undo ink',()=>{cancelGesture?.();editor.commands.undo();},'Undo'),redo=button('Redo ink',()=>{cancelGesture?.();editor.commands.redo();},'Redo');
 const selectAll=button('Select all ink',()=>{tool='lasso';remember();selection=new Set(data.strokes.map(s=>s.id));renderTools();render();},'Select');
 const smaller=button('Shrink selected ink',()=>resize(.9),'Shrink'),larger=button('Enlarge selected ink',()=>resize(1.1),'Enlarge');
 const remove=button('Delete selected ink',()=>{commit({version:1,strokes:data.strokes.filter(s=>!selection.has(s.id))});selection.clear();render();},'Delete');
 const duplicate=button('Duplicate ink',duplicateSelection);
 const recolor=button('Recolor selected ink',()=>{
  const strokes=data.strokes.map(stroke=>selection.has(stroke.id)?{...stroke,color}:stroke);
  commit({version:1,strokes});
 });
 const group=button('Group ink',()=>setGroup(crypto.randomUUID()));
 const ungroup=button('Ungroup ink',()=>setGroup(undefined));
 const connect=button('Connect shapes',()=>{
  const [from,to]=data.strokes.filter(stroke=>selection.has(stroke.id)&&isInkShape(stroke));
  if(!from||!to)return;
  const arrow:InkStroke={id:crypto.randomUUID(),tool:'arrow',color,width,points:[[0,0,.5],[0,0,.5]],binding:[from.id,to.id]};
  commit({version:1,strokes:[...data.strokes,arrow]});
 });
 for(const control of [duplicate,recolor,group,ungroup,connect])control.style.gridColumn='1/-1';
 const alignment=document.createElement('select');
 alignment.setAttribute('aria-label','Align selected ink');
 for(const [value,label] of [['','Align ink'],['left','Left'],['center','Center'],['right','Right'],['top','Top'],['middle','Middle'],['bottom','Bottom']]){
  const option=document.createElement('option');option.value=value;option.textContent=label;alignment.append(option);
 }
 alignment.onchange=()=>{
  const strokes=alignInk(data.strokes,selection,alignment.value as InkAlignment);
  alignment.value='';
  if(strokes!==data.strokes)commit({version:1,strokes});
 };
 toolbar.append(alignment);
 function duplicateSelection(){
  const copies=duplicateInk(data.strokes,selection,()=>crypto.randomUUID());
  if(copies.length&&commit({version:1,strokes:[...data.strokes,...copies]})){
   selection=new Set(copies.map(stroke=>stroke.id));
   render();
  }
 }
 function setGroup(groupId:string|undefined){
  const strokes=data.strokes.map(stroke=>{
   if(!selection.has(stroke.id))return stroke;
   const next={...stroke};
   if(groupId)next.groupId=groupId;
   else delete next.groupId;
   return next;
  });
  commit({version:1,strokes});
 }
 const widthSelect=document.createElement('select');widthSelect.setAttribute('aria-label','Drawing width');for(const v of [50,75,100]){const o=document.createElement('option');o.value=String(v);o.textContent=v+'%';widthSelect.append(o);}widthSelect.value=String(node.attrs.width);widthSelect.onchange=()=>commit(data,{width:Number(widthSelect.value)});if(!pageInk)toolbar.append(widthSelect);
 button('Delete drawing',()=>{cancelGesture?.();const pos=getPos();if(typeof pos==='number')editor.view.dispatch(closeHistory(editor.state.tr).delete(pos,pos+node.nodeSize));},'Delete');
 function resize(scale:number){if(selection.size)commit({version:1,strokes:transformInk(data.strokes,selection,0,0,scale)});}
 function renderTools(){
  brushPreset.value=preset;size.value=String(width);
  eraserOptions.hidden=eraserWidth.hidden=tool!=='eraser';
  eraserOptions.value=eraserMode;eraserWidth.value=String(eraserSize);
  brushSettings.hidden=tool!=='pen'||preset!=='custom';
  tip.value=custom.tip??'round';
  for(const [key,input] of sliders){
   input.value=String(custom[key]??(key==='angle'?35:1));
   if(key==='angle')input.disabled=tip.value!=='chisel';
  }
  dom.dataset.inkActive=String(selected&&tool!=='text');
  const register=dom.closest<HTMLElement>('.note-register');
  if(pageInk&&register)register.toggleAttribute('data-finger-ink',selected&&tool!=='text'&&finger);
  const studio=editor.view.dom.closest('.note-studio');
  const hosts=studio?.querySelectorAll<HTMLElement>('[data-page-ink-tools]');
  const host=hosts&&Array.from(hosts).find(el=>el.dataset.pageInkTools===(screenWidth.matches?'mobile':'sidebar'));
  const dock=selected&&host&&(isPageSurface()||!screenWidth.matches);
  if(dock&&toolbar.parentElement!==host)host.append(toolbar);
  else if(!dock&&toolbar.parentElement!==dom)top.after(toolbar);
  for(const [id,b] of tools)b.setAttribute('aria-pressed',String(id===tool));svg.style.touchAction=tool==='text'||!finger?'pan-y pinch-zoom':'none';svg.dataset.mode=tool;}
 function renderSelection(){overlay.innerHTML='';const box=inkBounds(data.strokes.filter(s=>selection.has(s.id)));if(box){const rect=document.createElementNS(svg.namespaceURI,'rect');for(const [k,v]of Object.entries({x:box.x-4,y:box.y-4,width:Math.max(8,box.right-box.x+8),height:Math.max(8,box.bottom-box.y+8),fill:'none',stroke:'#2563eb','stroke-width':2,'stroke-dasharray':'6 4'}))rect.setAttribute(k,String(v));overlay.append(rect);}for(const b of [smaller,larger,remove,duplicate,recolor])b.disabled=!selection.size;
 const chosen=data.strokes.filter(stroke=>selection.has(stroke.id));
 const units=new Set(chosen.map(stroke=>stroke.groupId?'group:'+stroke.groupId:'stroke:'+stroke.id));
 group.disabled=units.size<2;
 ungroup.disabled=!chosen.some(stroke=>stroke.groupId);
 alignment.disabled=units.size<2;
 connect.disabled=chosen.length!==2||!chosen.every(isInkShape);}
 function render(){graphic.innerHTML=data.strokes.map(renderInkStroke).join('');label.value=node.attrs.label;dom.style.width=node.attrs.width+'%';widthSelect.value=String(node.attrs.width);selection=new Set([...selection].filter(id=>data.strokes.some(s=>s.id===id)));renderSelection();status.textContent=errorMessage||(data.strokes.length?`${data.strokes.length} strokes${selection.size?' · '+selection.size+' selected':''}`:'Blank drawing');undo.disabled=!editor.can().undo();redo.disabled=!editor.can().redo();selectAll.disabled=!data.strokes.length;}
 function startStroke(e:PointerEvent,paper?:DOMRectReadOnly){
  if(!editor.isEditable||active!==null||isPageSurface()&&!selected||tool==='text'||e.pointerType==='touch'&&!finger||e.button!==0&&e.button!==5)return;
  if(isPageSurface()&&(tool==='pen'||tool==='highlighter')&&e.button!==5){
   e.preventDefault();e.stopPropagation();svg.focus({preventScroll:true});
   cancelGesture=startPageInkGesture(editor,svg,e,{tool,color,width:tool==='highlighter'?Math.min(32,width*3):width,...(tool==='pen'?brushAttributes():{})},()=>{
    cancelGesture=null;active=null;
   },message=>{errorMessage=message;render();},paper);
   if(cancelGesture)active=e.pointerId;
   return;
  }
  // The page can be relaid out as its ink layer is selected. Keep one coordinate space for the stroke.
  const inverse=paper?null:svg.getScreenCTM()?.inverse();
  if(paper?!(paper.width&&paper.height):!inverse)return;
  const point=(event:PointerEvent):InkPoint=>{
   const p=paper
    ? {x:(event.clientX-paper.left)/paper.width*1000,y:(event.clientY-paper.top)/paper.height*600}
    : new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse!);
   return [Math.round(Math.max(0,Math.min(1000,p.x))*100)/100,Math.round(Math.max(0,Math.min(600,p.y))*100)/100,event.pointerType==='pen'?Math.round(Math.max(.05,Math.min(1,event.pressure))*100)/100:.5];
  };
  e.preventDefault();e.stopPropagation();selectNode();svg.focus({preventScroll:true});active=e.pointerId;
  svg.setPointerCapture(e.pointerId);
  const mode=e.button===5?'eraser':tool,start=point(e),original=data.strokes,selectedBox=inkBounds(original.filter(s=>selection.has(s.id))),moving=mode==='lasso'&&selectedBox&&start[0]>=selectedBox.x-8&&start[0]<=selectedBox.right+8&&start[1]>=selectedBox.y-8&&start[1]<=selectedBox.bottom+8;
  const preview=document.createElementNS(svg.namespaceURI,'g');overlay.append(preview);let points:InkPoint[]=[start],next=original,moved=false,frame=0;
  const stroke:InkStroke={id:crypto.randomUUID(),tool:mode==='eraser'||mode==='lasso'?'pen':mode,color,width:mode==='highlighter'?Math.min(32,width*3):width,points,...(mode==='pen'?brushAttributes():{})};
  const paint=()=>{frame=0;if(mode==='eraser'||moving)graphic.innerHTML=withBoundInkArrows(next).map(renderInkStroke).join('');else if(mode==='lasso')preview.innerHTML=`<polyline points="${points.map(p=>p.slice(0,2).join(',')).join(' ')}" fill="#2563eb10" stroke="#2563eb" stroke-width="2" stroke-dasharray="6 4"/>`;else preview.innerHTML=renderInkStroke({...stroke,points});};
  let previousErasePoint=start;
  function sample(event:PointerEvent){moved ||= Math.hypot(event.clientX-e.clientX,event.clientY-e.clientY)>=2;
   if(!moved&&mode!=='eraser')return;
   const p=point(event);
   if(mode==='eraser'){
    const previous=next;
    const radius=eraserSize/2;
    const remaining=previous.flatMap(stroke=>eraserMode==='segment'
     ? eraseInkSegment(stroke,previousErasePoint,p,radius,()=>crypto.randomUUID())
     : inkHit(stroke,p,radius,previousErasePoint)?[]:[stroke]);
    if(remaining.length!==previous.length||remaining.some((stroke,index)=>stroke!==previous[index]))next=remaining;
    previousErasePoint=p;
   }
   else if(moving)next=transformInk(original,selection,p[0]-start[0],p[1]-start[1]);
   else if(['line','rectangle','ellipse'].includes(mode))points=[start,p];
   else if(points.length<4000&&original.reduce((n,s)=>n+s.points.length,0)+points.length<INK_POINTS){const last=points.at(-1)!;if(Math.hypot(p[0]-last[0],p[1]-last[1])>=.6)points.push(p);}
   if(!frame)frame=requestAnimationFrame(paint);
  }
  const move=(event:PointerEvent)=>{if(event.pointerId!==active)return;event.preventDefault();for(const eventPart of event.getCoalescedEvents?.().length?event.getCoalescedEvents():[event])sample(eventPart);};
  const cleanup=()=>{if(frame)cancelAnimationFrame(frame);svg.removeEventListener('pointermove',move);svg.removeEventListener('pointerup',finish);svg.removeEventListener('pointercancel',abort);svg.removeEventListener('lostpointercapture',abort);const id=active;active=null;cancelGesture=null;if(id!==null&&svg.hasPointerCapture(id))svg.releasePointerCapture(id);};
  const abort=(event?:PointerEvent)=>{if(event&&event.pointerId!==active)return;cleanup();render();};
  const finish=(event:PointerEvent)=>{if(event.pointerId!==active)return;sample(event);cleanup();
   if(mode==='eraser'||moving){if(next!==original)commit({version:1,strokes:next});}
   else if(mode==='lasso'){
    const picked=new Set(event.shiftKey?selection:[]);
    for(const s of original)if(points.length>2?inkIntersectsLasso(s,points):inkHit(s,start))picked.add(s.id);
    selection=expandInkSelection(original,picked);
   }
   else if(moved||e.pointerType==='pen'&&['pen','highlighter'].includes(mode)){commit({version:1,strokes:[...original,{...stroke,points}]});}
   render();
  };
  cancelGesture=abort;svg.addEventListener('pointermove',move);svg.addEventListener('pointerup',finish);svg.addEventListener('pointercancel',abort);svg.addEventListener('lostpointercapture',abort);if(mode==='eraser')sample(e);
 }
 svg.onpointerdown=event=>startStroke(event);
 svg.addEventListener('note-ink-start',event=>{
  const {pointer,paper}=(event as CustomEvent<{pointer:PointerEvent;paper:DOMRectReadOnly}>).detail;
  startStroke(pointer,paper);
 });
 svg.onclick=event=>{if(isPageSurface()&&tool!=='text')event.stopPropagation();};
 svg.onkeydown=e=>{
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&['[',']'].includes(e.key)&&['pen','highlighter'].includes(tool)){
   e.preventDefault();e.stopPropagation();
   const index=Math.max(0,size.selectedIndex);
   const next=Math.max(0,Math.min(size.options.length-1,index+(e.key===']'?1:-1)));
   width=Number(size.options[next].value);remember();renderTools();return;
  }
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancelGesture?.();selection.clear();tool='text';remember();if(pageInk)modeChanged(false);renderTools();render();return;}if(e.ctrlKey||e.metaKey){if(e.key.toLowerCase()==='d'&&selection.size){e.preventDefault();e.stopPropagation();duplicateSelection();return;}if(e.key.toLowerCase()==='z'){e.preventDefault();e.stopPropagation();cancelGesture?.();if(e.shiftKey)editor.commands.redo();else editor.commands.undo();}return;}if(!selection.size)return;if(['Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopPropagation();remove.click();}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();const n=e.shiftKey?10:2;commit({version:1,strokes:transformInk(data.strokes,selection,e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0,e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0)});}};
 renderTools();render();
 return {dom,update(next:typeof node){if(next.type!==node.type)return false;cancelGesture?.();node=next;data=parseInk(node.attrs.data);render();return true;},stopEvent(){return true;},ignoreMutation(){return true;},selectNode(){
  selected=true;
  if(isPageSurface()){
   const saved=pageTools.get(editor);
   if(saved){tool=saved.tool;color=saved.color;width=saved.width;finger=saved.finger;preset=saved.preset;custom=saved.custom;eraserMode=saved.eraserMode;eraserSize=saved.eraserSize;}
   if(tool==='text')tool='pen';
   colorInput.value=color;size.value=String(width);fingerInput.checked=finger;
  }
  dom.classList.add('ProseMirror-selectednode');
  renderTools();
 },deselectNode(){
  selected=false;
  dom.classList.remove('ProseMirror-selectednode');
  renderTools();
 },destroy(){cancelGesture?.();screenWidth.removeEventListener('change',rehomeTools);cancelAnimationFrame(resizeToolbar);toolbar.remove();}};
}
