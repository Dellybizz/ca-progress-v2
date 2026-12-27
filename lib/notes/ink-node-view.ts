'use client';
import { viewportAtMost } from "@/lib/design/responsive";
import {Node,type Editor,type NodeViewRendererProps} from '@tiptap/core';
import {NodeSelection} from '@tiptap/pm/state';
import {noteBenchmarkPhase,noteGestureBenchmark} from './performance-benchmark';
import {startPageInkGesture} from './page-ink-gesture';
import {closeHistory} from '@tiptap/pm/history';
import {EMPTY_INK,readInkNode,rememberInkNode,serializeInk,renderCommittedInkStroke,renderInkStroke,inkIntersectsLasso,indexInkForEraser,prepareInkEraser,fullyErasedInk,paintedInkBounds,renderInkMask,expandInkSelection,duplicateInk,alignInk,withBoundInkArrows,isInkShape,inkBounds,INK_BRUSHES,type InkAlignment,inkHit,transformInk,type InkPoint,type InkStroke,type InkData} from './ink-model';

/** A drawing is a document block: strokes retain fixed coordinates as surrounding text reflows. */
export const Ink=Node.create({name:'ink',group:'block',atom:true,draggable:false,
 addAttributes(){return {data:{default:JSON.stringify(EMPTY_INK)},label:{default:'Handwriting'},width:{default:100},pageInk:{default:null}};},
 parseHTML(){return [];}, // Ink is accepted only through the validated structured protocol, never pasted SVG.
 renderHTML({node,HTMLAttributes}){return ['figure',{...HTMLAttributes,class:'note-ink-output'},['figcaption',node.attrs.label],['div','Handwriting · open the structured note to edit']];},
 addNodeView(){return props=>props.node.attrs.pageInk&&typeof IntersectionObserver!=='undefined'?pageInkNodeView(props):inkNodeView(props);}
});
type Tool='text'|'pen'|'highlighter'|'eraser'|'lasso'|'line'|'rectangle'|'ellipse';
type BrushPreset=keyof typeof INK_BRUSHES;
const pageTools=new WeakMap<Editor,{tool:Tool;color:string;width:number;finger:boolean;preset:BrushPreset;eraserSize:number}>();
const pageInkObservers=new WeakMap<Editor,{observer:IntersectionObserver;callbacks:WeakMap<Element,(visible:boolean)=>void>}>();
function pageInkNodeView(props:NodeViewRendererProps){
 const dom=document.createElement('figure');
 dom.className='note-ink';
 dom.dataset.notePageInk='true';
 dom.contentEditable='false';
 const placeholder=document.createElement('div');
 placeholder.className='note-ink-placeholder';
 dom.append(placeholder);
 let node=props.node,inner:ReturnType<typeof inkNodeView>|null=null,selected=false,nearby=false;
 const mount=()=>inner??(inner=inkNodeView({...props,node},dom));
 const reconcile=()=>{
  if(nearby||selected)mount();
  else if(inner){inner.destroy();inner=null;dom.replaceChildren(placeholder);}
 };
 let track=pageInkObservers.get(props.editor);
 if(!track){
  const callbacks=new WeakMap<Element,(visible:boolean)=>void>();
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)callbacks.get(entry.target)?.(entry.isIntersecting);
  },{rootMargin:'200px'});
  track={callbacks,observer};pageInkObservers.set(props.editor,track);
 }
 track.callbacks.set(dom,visible=>{nearby=visible;reconcile();});
 track.observer.observe(dom);
 return {
  dom,stopEvent:()=>true,ignoreMutation:()=>true,
  update(next:typeof node){
   if(next.type!==node.type||next.attrs.pageInk!==node.attrs.pageInk)return false;
   node=next;
   return inner?.update(next)??true;
  },
  selectNode(){selected=true;mount().selectNode();},
  deselectNode(){inner?.deselectNode();selected=false;reconcile();},
  destroy(){track.observer.unobserve(dom);track.callbacks.delete(dom);inner?.destroy();},
 };
}
function inkNodeView({node:initial,editor,view,getPos}:NodeViewRendererProps,root?:HTMLElement){
 let errorMessage='';let node=initial,data=readInkNode(node),tool:Tool=data.strokes.length?'text':'pen',color='#2563eb',width=3,finger=false,selection=new Set<string>(),active:number|null=null,cancelGesture:(()=>void)|null=null;
 const dom=root??document.createElement('figure');dom.replaceChildren();dom.className='note-ink';dom.contentEditable='false';
 const pageInk=node.attrs.pageInk===true;
 if(pageInk)dom.dataset.notePageInk='true';
 const modeChanged=(drawing:boolean)=>dom.dispatchEvent(new CustomEvent('note-ink-mode',{bubbles:true,detail:drawing}));
 let preset:BrushPreset='pen';
 let eraserSize=12;
 const remember=()=>{if(pageInk)pageTools.set(editor,{tool,color,width,finger,preset,eraserSize});};
 const brushAttributes=()=>({brush:{...INK_BRUSHES[preset].options}});


 let selected=false;
 const screenWidth=window.matchMedia(viewportAtMost("tablet-prev"));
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
 function selectNode(){const pos=getPos();if(typeof pos==='number'&&(!editor.state.selection.eq(NodeSelection.create(editor.state.doc,pos))))editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,pos)).setMeta('notePageInkSelection',pageInk));}
 function commit(next:InkData,patch:Record<string,unknown>={}){
  try{const serializeStart=performance.now();next={...next,strokes:withBoundInkArrows(next.strokes)};const payload=serializeInk(next);noteBenchmarkPhase(editor,'ink serialization',performance.now()-serializeStart,{bytes:payload.length,strokes:next.strokes.length});errorMessage='';const pos=getPos();if(typeof pos!=='number')return false;const tr=closeHistory(editor.state.tr).setNodeMarkup(pos,undefined,{...node.attrs,...patch,data:payload});const revised=tr.doc.nodeAt(pos);if(revised)rememberInkNode(revised,next);if(pageInk)tr.setMeta('noteInkContentOnly',true);const dispatchStart=performance.now();editor.view.dispatch(tr);editor.view.dispatch(closeHistory(editor.state.tr));noteBenchmarkPhase(editor,'ink transaction',performance.now()-dispatchStart);return true;}
  catch(error){errorMessage=error instanceof Error?error.message:'Drawing could not be saved.';render();return false;}
 }
 label.onchange=()=>commit(data,{label:label.value.trim()||'Handwriting'});
 const icons:Record<string,string>={Select:'M4 8V4h4 M16 4h4v4 M20 16v4h-4 M8 20H4v-4',Shrink:'M5 12h14 M12 5v14 M5 12l3-3 M5 12l3 3 M19 12l-3-3 M19 12l-3 3',Enlarge:'M4 12h16 M12 4v16 M4 12l3-3 M4 12l3 3 M20 12l-3-3 M20 12l-3 3',Delete:'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 10v7 M14 10v7',Text:'M4 5h16M12 5v14M8 19h8',Pen:'m4 20 4-1L20 7l-3-3L5 16Z M14 7l3 3',Highlighter:'m5 15 8-8 5 5-8 8H5Z M13 7l2-3 5 5-2 3',Eraser:'m4 14 8-10 8 7-8 9H9Z M8 10l8 7',Lasso:'M18 15c5-6 0-12-7-11S1 13 6 17s12 3 12-1c0-4-7-3-7 1s2 5 5 4',Line:'M4 20 20 4',Rectangle:'M4 5h16v14H4Z',Ellipse:'M20 12a8 6 0 1 1-16 0 8 6 0 1 1 16 0',Undo:'m8 4-5 5 5 5 M3 9h10a7 7 0 0 1 0 14',Redo:'m16 4 5 5-5 5 M21 9h-10a7 7 0 0 0 0 14'};
 function button(name:string,action:()=>void,icon?:string){const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',name);b.title=name;if(icon){b.innerHTML=`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[icon]}"/></svg>`;}else b.textContent=name;b.onclick=event=>{event.preventDefault();event.stopPropagation();action();};toolbar.append(b);return b;}
 const tools=new Map<Tool,HTMLButtonElement>();
 for(const [id,name] of [['text','Text'],['pen','Pen'],['highlighter','Highlighter'],['eraser','Eraser'],['lasso','Lasso'],['line','Line'],['rectangle','Rectangle'],['ellipse','Ellipse']] as [Tool,string][]){tools.set(id,button(name,()=>{cancelGesture?.();tool=id;selectNode();remember();if(pageInk)modeChanged(id!=='text');renderTools();},name));}
 const colorLabel=document.createElement('label');colorLabel.className='note-ink-color';colorLabel.title='Ink colour';const colorInput=document.createElement('input');colorInput.type='color';colorInput.value=color;colorInput.setAttribute('aria-label','Ink colour');colorInput.oninput=()=>{color=colorInput.value;remember();};colorLabel.append(colorInput);toolbar.append(colorLabel);
 const sizeControl=document.createElement('div');
 sizeControl.className='note-ink-size';
 const sizeSlider=document.createElement('input'),sizeNumber=document.createElement('input');
 sizeSlider.type='range';sizeNumber.type='number';
 sizeSlider.setAttribute('aria-label','Tool size slider');
 sizeNumber.setAttribute('aria-label','Tool size in pixels');
 for(const input of [sizeSlider,sizeNumber]){input.min='1';input.max='32';input.step='1';}
 const sizeValue=()=>tool==='eraser'?eraserSize:width;
 const syncSize=()=>{sizeSlider.value=sizeNumber.value=String(sizeValue());};
 const setSize=(value:number)=>{
  if(!Number.isFinite(value))return;
  const next=Math.max(1,Math.min(32,Math.round(value)));
  if(tool==='eraser')eraserSize=next;else width=next;
  remember();
 };
 sizeSlider.oninput=()=>{setSize(sizeSlider.valueAsNumber);syncSize();};
 sizeNumber.oninput=()=>{
  const value=sizeNumber.valueAsNumber;
  if(value>=1&&value<=32){setSize(value);sizeSlider.value=String(sizeValue());}
 };
 sizeNumber.onchange=()=>{setSize(sizeNumber.valueAsNumber);syncSize();};
 sizeNumber.onblur=syncSize;
 sizeControl.append(sizeNumber,sizeSlider);toolbar.append(sizeControl);
 const brushPreset=document.createElement('select');
 brushPreset.setAttribute('aria-label','Pen style');
 for(const [key,name] of Object.entries(INK_BRUSHES).map(([id,brush])=>[id,brush.name])){
  const option=document.createElement('option');option.value=key;option.textContent=name;brushPreset.append(option);
 }
 sizeControl.before(brushPreset);
 brushPreset.onchange=()=>{
  cancelGesture?.();
  const next=brushPreset.value as BrushPreset;
  width=INK_BRUSHES[next].width;
  preset=next;tool='pen';selectNode();remember();
  if(pageInk)modeChanged(true);
  renderTools();
 };
 const fingerLabel=document.createElement('label');fingerLabel.className='note-ink-finger';const fingerInput=document.createElement('input');fingerInput.type='checkbox';fingerInput.onchange=()=>{cancelGesture?.();finger=fingerInput.checked;remember();renderTools();};fingerLabel.append(fingerInput,'Finger draw');toolbar.append(fingerLabel);
 const undo=button('Undo ink',()=>{cancelGesture?.();editor.commands.undo();},'Undo'),redo=button('Redo ink',()=>{cancelGesture?.();editor.commands.redo();},'Redo');
 const selectAll=button('Select all ink',()=>{tool='lasso';remember();selection=new Set(data.strokes.map(s=>s.id));renderTools();render();},'Select');
 const smaller=button('Shrink selected ink',()=>resize(.9),'Shrink'),larger=button('Enlarge selected ink',()=>resize(1.1),'Enlarge');
 const remove=button('Delete selected ink',()=>{commit({version:1,strokes:data.strokes.filter(s=>!selection.has(s.id))});selection.clear();render();},'Delete');
 icons.Duplicate='M8 8h12v12H8z M4 16V4h12';
 const duplicate=button('Duplicate ink',duplicateSelection,'Duplicate');
 const group=button('Group ink',()=>{menu.hidePopover();setGroup(crypto.randomUUID());});
 const ungroup=button('Ungroup ink',()=>{menu.hidePopover();setGroup(undefined);});
 icons.Group='M3 3h6v6H3z M15 15h6v6h-6z M9 6h9v9 M6 9v9h9';
 icons.Ungroup='M3 3h6v6H3z M15 15h6v6h-6z M15 3h6v6 M3 15v6h6';
 const groupIcon=button('Group selected ink',()=>setGroup(crypto.randomUUID()),'Group');
 const ungroupIcon=button('Ungroup selected ink',()=>setGroup(undefined),'Ungroup');
 const menu=document.createElement('div');
 menu.className='note-ink-context-menu';
 menu.setAttribute('popover','auto');
 menu.setAttribute('role','group');
 menu.setAttribute('aria-label','Selected ink options');
 menu.append(group,ungroup);
 colorInput.onchange=()=>{
  if(!editor.isEditable||!selection.size)return;
  const value=colorInput.value;
  commit({version:1,strokes:data.strokes.map(stroke=>selection.has(stroke.id)?{...stroke,color:value}:stroke)});
 };
 const connect=button('Connect shapes',()=>{
  const [from,to]=data.strokes.filter(stroke=>selection.has(stroke.id)&&isInkShape(stroke));
  if(!from||!to)return;
  const arrow:InkStroke={id:crypto.randomUUID(),tool:'arrow',color,width,points:[[0,0,.5],[0,0,.5]],binding:[from.id,to.id]};
  commit({version:1,strokes:[...data.strokes,arrow]});
 });
 for(const control of [connect])control.style.gridColumn='1/-1';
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
  brushPreset.value=preset;
  sizeControl.hidden=tool==='text'||tool==='lasso';
  syncSize();
  dom.dataset.inkActive=String(selected&&tool!=='text');
  const register=dom.closest<HTMLElement>('.note-register');
  if(pageInk&&register)register.toggleAttribute('data-finger-ink',selected&&tool!=='text'&&finger);
  // The NodeView receives ProseMirror's view before TipTap exposes editor.view.
  const studio=view.dom.closest('.note-studio');
  const hosts=studio?.querySelectorAll<HTMLElement>('[data-page-ink-tools]');
  const host=hosts&&Array.from(hosts).find(el=>el.dataset.pageInkTools===(screenWidth.matches?'mobile':'sidebar'));
  const dock=selected&&host&&(isPageSurface()||!screenWidth.matches);
  if(dock&&toolbar.parentElement!==host)host.append(toolbar);
  else if(!dock&&toolbar.parentElement!==dom)top.after(toolbar);
  for(const [id,b] of tools)b.setAttribute('aria-pressed',String(id===tool));svg.style.touchAction=tool==='text'||!finger?'pan-y pinch-zoom':'none';svg.dataset.mode=tool;if(tool!=='pen'&&tool!=='eraser')hideTip();}
 function renderSelection(){overlay.innerHTML='';const box=inkBounds(data.strokes.filter(s=>selection.has(s.id)));if(box){const rect=document.createElementNS(svg.namespaceURI,'rect');for(const [k,v]of Object.entries({x:box.x-4,y:box.y-4,width:Math.max(8,box.right-box.x+8),height:Math.max(8,box.bottom-box.y+8),fill:'none',stroke:'#2563eb','stroke-width':2,'stroke-dasharray':'6 4'}))rect.setAttribute(k,String(v));overlay.append(rect);}for(const b of [smaller,larger,remove,duplicate])b.disabled=!selection.size;
 const chosen=data.strokes.filter(stroke=>selection.has(stroke.id));
 if(chosen.length&&chosen.every(stroke=>stroke.color===chosen[0].color))colorInput.value=chosen[0].color;
 else colorInput.value=color;
 const units=new Set(chosen.map(stroke=>stroke.groupId?'group:'+stroke.groupId:'stroke:'+stroke.id));
 groupIcon.disabled=group.disabled=units.size<2;
 ungroupIcon.disabled=ungroup.disabled=!chosen.some(stroke=>stroke.groupId);
 alignment.disabled=units.size<2;
 connect.disabled=chosen.length!==2||!chosen.every(isInkShape);}
 let visible=!!root||!pageInk||typeof IntersectionObserver==='undefined';
 const definitions=document.createElementNS(svg.namespaceURI,'defs');
 svg.prepend(definitions);
 type Cuts=NonNullable<InkStroke['cuts']>;
 type MaskBounds=ReturnType<typeof paintedInkBounds>;
 type LiveMask={element:Element;users:number;bounds?:MaskBounds};
 type PaintedStroke={stroke:InkStroke;element:Element;cuts?:Cuts};
 const masks=new Map<Cuts,LiveMask>();
 const painted=new Map<string,PaintedStroke>();
 function releaseMask(cuts: Cuts|undefined){
  if(!cuts)return;
  const mask=masks.get(cuts);
  if(mask&&--mask.users===0){mask.element.remove();masks.delete(cuts);}
 }
 function updateMask(entry:PaintedStroke,stroke:InkStroke){
  const cuts=stroke.cuts?.length?stroke.cuts:undefined;
  if(entry.cuts===cuts)return 0;
  let bytes=0;
  releaseMask(entry.cuts);
  entry.cuts=cuts;
  if(!cuts){entry.element.removeAttribute('mask');return 0;}
  let mask=masks.get(cuts);
  // Restrict the raster surface and its path to ink sharing this cut list.
  const ink=paintedInkBounds(stroke),used=mask?.bounds;
  const bounds={
   x:Math.min(used?.x??Infinity,Math.floor(ink.x)-2),
   y:Math.min(used?.y??Infinity,Math.floor(ink.y)-2),
   right:Math.max(used?.right??-Infinity,Math.ceil(ink.right)+2),
   bottom:Math.max(used?.bottom??-Infinity,Math.ceil(ink.bottom)+2),
  };
  if(!mask){
   const id='note-live-mask-'+crypto.randomUUID();
   const markup=renderInkMask(cuts,id,bounds);
   bytes=markup.length;
   definitions.insertAdjacentHTML('beforeend',markup);
   mask={element:definitions.lastElementChild!,users:0,bounds};
   masks.set(cuts,mask);
  }else if(!used||used.x!==bounds.x||used.y!==bounds.y||used.right!==bounds.right||used.bottom!==bounds.bottom){
   const previous=mask.element.previousElementSibling;
   const markup=renderInkMask(cuts,mask.element.id,bounds);
   bytes=markup.length;
   mask.element.outerHTML=markup;
   mask.element=(previous?previous.nextElementSibling:definitions.firstElementChild)!;
   mask.bounds=bounds;
  }
  mask.users++;
  entry.element.setAttribute('mask',`url(#${mask.element.id})`);
  return bytes;
 }
 function paintStrokes(strokes:InkStroke[]){
  const began=performance.now();let svgBytes=0,changed=0;
  const ids=new Set(strokes.map(stroke=>stroke.id));
  for(const [id,entry] of painted){
   if(!ids.has(id)){releaseMask(entry.cuts);entry.element.remove();painted.delete(id);}
  }
  let previous:Element|null=null;
  for(const stroke of strokes){
   let entry=painted.get(stroke.id);
   const old=entry?.stroke;
   if(!entry||!old||old.points!==stroke.points||old.color!==stroke.color||
      old.tool!==stroke.tool||old.width!==stroke.width||old.brush!==stroke.brush){
    const placeholder=document.createElementNS(svg.namespaceURI,'g');
    if(entry){releaseMask(entry.cuts);entry.element.replaceWith(placeholder);}
    else graphic.insertBefore(placeholder,previous?previous.nextSibling:graphic.firstChild);
    const before=placeholder.previousElementSibling;
    const markup=renderCommittedInkStroke({...stroke,cuts:undefined});
    svgBytes+=markup.length;changed++;
    placeholder.outerHTML=markup;
    const element=(before?before.nextElementSibling:graphic.firstElementChild)!;
    entry={stroke,element};
    painted.set(stroke.id,entry);
   }
   svgBytes+=updateMask(entry,stroke);
   entry.stroke=stroke;
   const expected:Element|null=previous?previous.nextElementSibling:graphic.firstElementChild;
   if(entry.element!==expected)graphic.insertBefore(entry.element,expected);
   previous=entry.element;
  }
  if(changed||svgBytes)noteBenchmarkPhase(editor,'paint committed ink',performance.now()-began,{strokes:strokes.length,masks:masks.size,changed,svgBytes});
 }
 const renderGraphic=()=>paintStrokes(visible||selected?data.strokes:[]);
 const visibility=!root&&pageInk&&typeof IntersectionObserver!=='undefined'?new IntersectionObserver(([entry])=>{
  if(visible===entry.isIntersecting)return;
  visible=entry.isIntersecting;
  if(active===null)renderGraphic();
 },{rootMargin:'200px'}):null;
 visibility?.observe(dom);
 function render(){renderGraphic();label.value=node.attrs.label;if(!pageInk||dom.style.position!=='absolute')dom.style.width=node.attrs.width+'%';widthSelect.value=String(node.attrs.width);selection=new Set([...selection].filter(id=>data.strokes.some(s=>s.id===id)));renderSelection();dom.toggleAttribute('data-ink-error',Boolean(errorMessage));status.textContent=errorMessage||(data.strokes.length?`${data.strokes.length} strokes${selection.size?' · '+selection.size+' selected':''}`:'Blank drawing');undo.disabled=!editor.can().undo();redo.disabled=!editor.can().redo();selectAll.disabled=!data.strokes.length;}
 let eraserIndex:{strokes:InkStroke[];find:ReturnType<typeof indexInkForEraser>}|undefined;
 function candidatesFor(strokes:InkStroke[]){
  const previous=eraserIndex?.strokes;
  if(eraserIndex&&previous?.length===strokes.length&&strokes.every((stroke,index)=>{
   const old=previous[index];
   return old.points===stroke.points&&old.tool===stroke.tool&&old.width===stroke.width&&old.brush===stroke.brush;
  }))return eraserIndex.find;
  const find=indexInkForEraser(strokes);
  eraserIndex={strokes,find};
  return find;
 }
 function startStroke(e:PointerEvent,paper?:DOMRectReadOnly){
  if(!editor.isEditable||active!==null||isPageSurface()&&!selected||tool==='text'||e.pointerType==='touch'&&!finger||e.button!==0&&e.button!==5)return;
  if(isPageSurface()&&(tool==='pen'||tool==='highlighter')&&e.button!==5){
   e.preventDefault();e.stopPropagation();svg.focus({preventScroll:true});
   cancelGesture=startPageInkGesture(editor,svg,e,{tool,color,width,...(tool==='pen'?brushAttributes():{})},()=>{
    cancelGesture=null;active=null;
   },message=>{errorMessage=message;render();},paper);
   if(cancelGesture)active=e.pointerId;
   return;
  }
  // The page can be relaid out as its ink layer is selected. Keep one coordinate space for the stroke.
  const inverse=paper?null:svg.getScreenCTM()?.inverse();
  if(paper?!(paper.width&&paper.height):!inverse)return;
  const mode=e.button===5?'eraser':tool;
  const point=(event:PointerEvent):InkPoint=>{
   const p=paper
    ? {x:(event.clientX-paper.left)/paper.width*1000,y:(event.clientY-paper.top)/paper.height*600}
    : new DOMPoint(event.clientX,event.clientY).matrixTransform(inverse!);
   const min=mode==='eraser'?-4000:0;
   return [Math.round(Math.max(min,Math.min(mode==='eraser'?4000:1000,p.x))*100)/100,Math.round(Math.max(min,Math.min(mode==='eraser'?4000:600,p.y))*100)/100,event.pointerType==='pen'?Math.round(Math.max(.05,Math.min(1,event.pressure))*100)/100:.5];
  };
  e.preventDefault();e.stopPropagation();selectNode();svg.focus({preventScroll:true});active=e.pointerId;
  svg.setPointerCapture(e.pointerId);
  const start=point(e),original=data.strokes,selectedBox=inkBounds(original.filter(s=>selection.has(s.id))),moving=mode==='lasso'&&selectedBox&&start[0]>=selectedBox.x-8&&start[0]<=selectedBox.right+8&&start[1]>=selectedBox.y-8&&start[1]<=selectedBox.bottom+8;
  const trace=noteGestureBenchmark(editor,mode,e.pointerType,original.length);
  const continuations:InkStroke[]=[];
  const preview=document.createElementNS(svg.namespaceURI,'g');overlay.append(preview);
  let paintedContinuations=0;let points:InkPoint[]=[start],next=original,moved=false,frame=0;
  const stroke:InkStroke={id:crypto.randomUUID(),tool:mode==='eraser'||mode==='lasso'?'pen':mode,color,width,points,...(mode==='pen'?brushAttributes():{})};
  let previousErasePoint=start;
  const pendingErasePoints:InkPoint[]=[];
  const aspect=paper?paper.width*600/(paper.height*1000)
   : Math.hypot(inverse!.c,inverse!.d)/Math.hypot(inverse!.a,inverse!.b);
  const eraseAspect=Math.max(.01,Math.min(8,Math.round(aspect*10000)/10000));
  const touchedInk=new Set<number>();
  let previewMask:Element|undefined;
  function paintErasePreview(from:InkPoint,points:InkPoint[]){
   if(!previewMask){
    const id='note-eraser-preview-'+crypto.randomUUID();
    definitions.insertAdjacentHTML('beforeend',renderInkMask([],id));
    previewMask=definitions.lastElementChild!;
    graphic.setAttribute('mask',`url(#${id})`);
   }
   const coordinate=([x,y]:InkPoint)=>`${x} ${y/eraseAspect}`;
   const path=document.createElementNS(svg.namespaceURI,'path');
   const d=`M${coordinate(from)}${points.map(p=>`L${coordinate(p)}`).join('')}`;
   path.setAttribute('d',d);
   path.setAttribute('transform',`scale(1 ${eraseAspect})`);
   path.setAttribute('stroke','black');
   path.setAttribute('stroke-width',String(eraserSize));
   path.setAttribute('stroke-linecap','round');
   path.setAttribute('stroke-linejoin','round');
   path.setAttribute('fill','none');
   previewMask.append(path);
   trace.render(d.length,1);
  }
  function clearErasePreview(){
   if(!previewMask)return;
   graphic.removeAttribute('mask');
   previewMask.remove();
   previewMask=undefined;
  }
  let findCandidates:ReturnType<typeof indexInkForEraser>|undefined;
  const flushErase=(previewMasks=false)=>{
   if(!pendingErasePoints.length)return;
   if(!findCandidates){
    const began=performance.now();findCandidates=candidatesFor(original);
    trace.phase('index lookup',performance.now()-began);
   }
   const hitStart=performance.now();
   const radius=eraserSize/2;
   const reach=radius*Math.max(1,eraseAspect);
   const batchStart=previousErasePoint;
   let changed=false;
   for(const p of pendingErasePoints){
    const erase=prepareInkEraser(previousErasePoint,p,radius,0,eraseAspect);
    const candidates=findCandidates(previousErasePoint,p,reach);trace.candidates(candidates.size);
    for(const index of candidates){
     const stroke=erase(next[index]);
     if(stroke.cuts?.length)touchedInk.add(index);
     if(stroke===next[index])continue;
     if(next===original)next=original.slice();
     next[index]=stroke;
     changed=true;
    }
    previousErasePoint=p;
   }
   trace.phase('hit testing',performance.now()-hitStart);
   if(previewMasks&&changed){
    const maskStart=performance.now();
    paintErasePreview(batchStart,pendingErasePoints);
    trace.phase('mask drawing',performance.now()-maskStart);
   }
   pendingErasePoints.length=0;
  };
  const paint=()=>{
   const began=performance.now();
   frame=0;
   if(mode==='eraser'){
    flushErase(true);
   }else if(moving)paintStrokes(withBoundInkArrows(next));
   else if(mode==='lasso')preview.innerHTML=`<polyline points="${points.map(p=>p.slice(0,2).join(',')).join(' ')}" fill="#2563eb10" stroke="#2563eb" stroke-width="2" stroke-dasharray="6 4"/>`;
   else {
    for(;paintedContinuations<continuations.length;paintedContinuations++){
     preview.insertAdjacentHTML('beforebegin',renderInkStroke(continuations[paintedContinuations]));
    }
    preview.innerHTML=renderInkStroke({...stroke,points});
   }
   trace.paint(performance.now()-began);
  };
  function sample(event:PointerEvent){trace.sample();moved ||= Math.hypot(event.clientX-e.clientX,event.clientY-e.clientY)>=2;
   if(!moved&&mode!=='eraser')return;
   const p=point(event);
   if(mode==='eraser'){
    const last=pendingErasePoints.at(-1)??previousErasePoint;
    if((!moved&&!pendingErasePoints.length&&next===original)||last[0]!==p[0]||last[1]!==p[1])pendingErasePoints.push(p);
   }
   else if(moving)next=transformInk(original,selection,p[0]-start[0],p[1]-start[1]);
   else if(['line','rectangle','ellipse'].includes(mode))points=[start,p];
   else {const last=points.at(-1)!;if(Math.hypot(p[0]-last[0],p[1]-last[1])>=.6){
    if(points.length===4000&&(mode==='pen'||mode==='highlighter')){
     continuations.push({...stroke,id:crypto.randomUUID(),points});points=[last];
    }
    if(points.length<4000)points.push(p);
   }}
   if(!frame)frame=requestAnimationFrame(paint);
  }
  const move=(event:PointerEvent)=>{if(event.pointerId!==active)return;event.preventDefault();for(const eventPart of event.getCoalescedEvents?.().length?event.getCoalescedEvents():[event])sample(eventPart);};
  const cleanup=()=>{clearErasePreview();if(frame)cancelAnimationFrame(frame);svg.removeEventListener('pointermove',move);svg.removeEventListener('pointerup',finish);svg.removeEventListener('pointercancel',abort);svg.removeEventListener('lostpointercapture',abort);const id=active;active=null;cancelGesture=null;if(id!==null&&svg.hasPointerCapture(id))svg.releasePointerCapture(id);};
  const abort=(event?:PointerEvent)=>{if(event&&event.pointerId!==active)return;cleanup();render();trace.end('cancelled',0,original.length);};
  const finish=(event:PointerEvent)=>{if(event.pointerId!==active)return;const began=performance.now();let outcome='unchanged';sample(event);cleanup();
   try{if(mode==='eraser'||moving){
    if(mode==='eraser'){
     flushErase();
     const removed=new Set<InkStroke['id']>();
     for(const index of touchedInk)if(fullyErasedInk(next[index]))removed.add(next[index].id);
     if(removed.size)next=next.filter(stroke=>!removed.has(stroke.id));
    }
    if(next!==original){outcome=commit({version:1,strokes:next})?'committed':'rejected';if(outcome==='committed')return;}
   }
   else if(mode==='lasso'){
    const picked=new Set(event.shiftKey?selection:[]);
    for(const s of original)if(points.length>2?inkIntersectsLasso(s,points):inkHit(s,start))picked.add(s.id);
    selection=expandInkSelection(original,picked);
   }
   else if(moved||e.pointerType==='pen'&&['pen','highlighter'].includes(mode)){next=[...original,...continuations,{...stroke,points}];outcome=commit({version:1,strokes:next})?'committed':'rejected';if(outcome==='committed')return;}
   render();
   }finally{trace.end(outcome,performance.now()-began,outcome==='committed'?next.length:original.length);}
  };
  cancelGesture=abort;svg.addEventListener('pointermove',move);svg.addEventListener('pointerup',finish);svg.addEventListener('pointercancel',abort);svg.addEventListener('lostpointercapture',abort);if(mode==='eraser')sample(e);
 }
 // Use the drawing's screen transform so page zoom affects the cursor and ink identically.
 const cursor=document.createElementNS('http://www.w3.org/2000/svg','ellipse');
 cursor.classList.add('note-ink-tip');
 cursor.setAttribute('aria-hidden','true');
 const hideTip=()=>{cursor.remove();svg.style.cursor='';};
 function showTip(event:PointerEvent){
  const mode=event.buttons&32?'eraser':tool;
  if(!editor.isEditable||event.pointerType==='touch'||(mode!=='pen'&&mode!=='eraser')||isPageSurface()&&!selected){
   hideTip();return;
  }
  const matrix=svg.getScreenCTM();
  if(!matrix)return;
  const center=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
  const radius=(mode==='eraser'?eraserSize:width)/2;
  const verticalScale=Math.hypot(matrix.c,matrix.d);
  if(!verticalScale||!Number.isFinite(center.x)||!Number.isFinite(center.y))return;
  cursor.setAttribute('data-filled',String(mode==='eraser'));
  cursor.setAttribute('cx',String(center.x));
  cursor.setAttribute('cy',String(center.y));
  cursor.setAttribute('rx',String(radius));
  cursor.setAttribute('ry',String(radius*Math.hypot(matrix.a,matrix.b)/verticalScale));
  if(!cursor.isConnected)svg.append(cursor);
  svg.style.cursor='none';
 }
 svg.addEventListener('pointermove',showTip);
 svg.addEventListener('pointerenter',showTip);
 svg.addEventListener('pointerleave',hideTip);
 svg.addEventListener('pointercancel',hideTip);
 svg.onpointerdown=event=>{showTip(event);startStroke(event);};
 svg.addEventListener('note-ink-start',event=>{
  const {pointer,paper}=(event as CustomEvent<{pointer:PointerEvent;paper:DOMRectReadOnly}>).detail;
  startStroke(pointer,paper);
 });
 function showInkMenu(x:number,y:number){
  if(!editor.isEditable||!selection.size)return;
  if(!menu.isConnected)document.body.append(menu);
  menu.style.left=Math.max(8,Math.min(x,innerWidth-148))+'px';
  menu.style.top=Math.max(8,Math.min(y,innerHeight-100))+'px';
  menu.showPopover();
  (group.disabled?ungroup:group).focus({preventScroll:true});
 }
 svg.oncontextmenu=event=>{
  if(!selection.size||!editor.isEditable)return;
  event.preventDefault();event.stopPropagation();showInkMenu(event.clientX,event.clientY);
 };
 svg.onclick=event=>{if(isPageSurface()&&tool!=='text')event.stopPropagation();};
 svg.onkeydown=e=>{
  if(selection.size&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){
   e.preventDefault();e.stopPropagation();
   const box=overlay.getBoundingClientRect();
   showInkMenu(box.right,box.bottom);return;
  }
  if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&['[',']'].includes(e.key)&&tool!=='text'&&tool!=='lasso'){
   e.preventDefault();e.stopPropagation();
   setSize(sizeValue()+(e.key===']'?1:-1));syncSize();return;
  }
  if(e.key==='Escape'){e.preventDefault();e.stopPropagation();cancelGesture?.();selection.clear();tool='text';remember();if(pageInk)modeChanged(false);renderTools();render();return;}if(e.ctrlKey||e.metaKey){if(e.key.toLowerCase()==='d'&&selection.size){e.preventDefault();e.stopPropagation();duplicateSelection();return;}if(e.key.toLowerCase()==='z'){e.preventDefault();e.stopPropagation();cancelGesture?.();if(e.shiftKey)editor.commands.redo();else editor.commands.undo();}return;}if(!selection.size)return;if(['Delete','Backspace'].includes(e.key)){e.preventDefault();e.stopPropagation();remove.click();}else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();e.stopPropagation();const n=e.shiftKey?10:2;commit({version:1,strokes:transformInk(data.strokes,selection,e.key==='ArrowLeft'?-n:e.key==='ArrowRight'?n:0,e.key==='ArrowUp'?-n:e.key==='ArrowDown'?n:0)});}};
 renderTools();render();
 return {dom,update(next:typeof node){if(next.type!==node.type)return false;cancelGesture?.();const changed=next.attrs.data!==node.attrs.data;node=next;if(changed)data=readInkNode(node);render();return true;},stopEvent(){return true;},ignoreMutation(){return true;},selectNode(){
  selected=true;
  if(isPageSurface()){
   const saved=pageTools.get(editor);
   if(saved){tool=saved.tool;color=saved.color;width=saved.width;finger=saved.finger;preset=saved.preset;eraserSize=saved.eraserSize;}
   if(tool==='text')tool='pen';
   colorInput.value=color;fingerInput.checked=finger;
  }
  dom.classList.add('ProseMirror-selectednode');
  renderGraphic();renderTools();
 },deselectNode(){
  menu.hidePopover();
  selected=false;
  hideTip();
  dom.classList.remove('ProseMirror-selectednode');
  renderGraphic();renderTools();
 },destroy(){hideTip();visibility?.disconnect();menu.remove();cancelGesture?.();screenWidth.removeEventListener('change',rehomeTools);cancelAnimationFrame(resizeToolbar);toolbar.remove();}};
}
