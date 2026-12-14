'use client';
import {Extension} from '@tiptap/core';
import type {Editor} from '@tiptap/core';
import {Fragment,type Node as PMNode} from '@tiptap/pm/model';
import {Plugin,PluginKey,NodeSelection,TextSelection} from '@tiptap/pm/state';
import {closeHistory} from '@tiptap/pm/history';
import {CellSelection} from '@tiptap/pm/tables';
import {RESIZE_HANDLES,clamp,freePosition,resizeBox,snapBox,type Handle,type Box,type FreePosition} from './manipulation';
import {applyObjectPosition,pagePosition,paperMetrics,fitNumericCells,formatPlacementHeight,notebookPitch,registerPageAt,registerPageOffset,snapFormatY} from './object-placement';
import {pointerGesture,scrollParents} from './pointer-gesture';
const types=['diagram','image','table','account','ink','paragraph'];
type Target={node:PMNode;pos:number;dom:HTMLElement};
function target(editor:Editor):Target|null{
 const selection=editor.state.selection;const anchor=selection instanceof CellSelection?selection.$headCell:selection.$from;
 let node:PMNode|undefined,pos=selection.from;
 if(selection instanceof NodeSelection&&types.includes(selection.node.type.name))node=selection.node;
 else for(let depth=anchor.depth;depth>0;depth--)if(anchor.node(depth).type.name==='table'||anchor.node(depth).type.name==='paragraph'&&anchor.node(depth).attrs.caPosition){node=anchor.node(depth);pos=anchor.before(depth);break;}
 if(node?.type.name==='ink'&&node.attrs.pageInk)return null;
 const dom=node?editor.view.nodeDOM(pos):null;return node&&dom instanceof HTMLElement?{node,pos,dom}:null;
}
function formatTarget(editor:Editor,t:Target):Target{
 const at=editor.state.doc.resolve(t.pos);
 for(let depth=at.depth;depth>0;depth--){
  const node=at.node(depth);
  if(node.type.name!=='account')continue;
  const pos=at.before(depth),dom=editor.view.nodeDOM(pos);
  if(dom instanceof HTMLElement)return {node,pos,dom};
 }
 return t;
}
function geometry(editor:Editor){const root=editor.view.dom,box=root.getBoundingClientRect(),g=paperMetrics(root),scale=box.width/root.offsetWidth||1,rect=new DOMRect(box.left-g.margin*scale,box.top-g.margin*scale,g.width*scale,g.height*scale),register=!!root.closest('.note-register');return {root,rect,width:register?g.width:root.clientWidth,height:register?g.height:root.clientHeight,stride:g.stride,scale,register,pages:Math.min(5000,Number(root.closest<HTMLElement>('.note-register')?.dataset.pageCount)||1)};}
function pageRect(g:ReturnType<typeof geometry>,page:number){
 const offset=registerPageOffset(g.root,page);
 return new DOMRect(g.rect.left+offset.x*g.scale,g.rect.top+offset.y*g.scale,g.rect.width,g.rect.height);
}
function positionAt(editor:Editor,x:number,y:number,width:number,height:number):FreePosition{
 const g=geometry(editor),rawX=(x-g.rect.left)/g.scale,rawY=(y-g.rect.top)/g.scale;
 const page=clamp(registerPageAt(g.root,rawX,rawY),1,g.pages),offset=registerPageOffset(g.root,page);
 return {version:2,page,x:Math.round(clamp(rawX-offset.x,0,g.width-width)),y:Math.round(clamp(rawY-offset.y,0,g.height-(height>=g.height?32:height)))};
}
function intersect(a:DOMRect,b:DOMRect){
 const left=Math.max(a.left,b.left),top=Math.max(a.top,b.top);
 return new DOMRect(left,top,Math.max(0,Math.min(a.right,b.right)-left),Math.max(0,Math.min(a.bottom,b.bottom)-top));
}
function fragments(root:HTMLElement,t:Target){
 const rows=Array.from(t.dom.querySelectorAll('tr'));
 const bodies=rows.length?rows:[t.dom];
 const captions=Array.from(root.querySelectorAll<HTMLElement>('[data-ca-owner]')).filter(el=>el.dataset.caOwner===t.node.attrs.blockId);
 return [...bodies,...captions].flatMap(el=>Array.from(el.getClientRects())).filter(rect=>rect.width>0&&rect.height>0);
}
function objectPage(editor:Editor,t:Target,g:ReturnType<typeof geometry>,boxes:DOMRect[]){
 if(!g.register)return 1;
 const position=pagePosition(t.dom.dataset.notePosition??t.node.attrs.caPosition,g.root);
 if(position)return position.page;
 const pageAt=(x:number,y:number)=>registerPageAt(g.root,(x-g.rect.left)/g.scale,(y-g.rect.top)/g.scale);
 if(!(editor.state.selection instanceof NodeSelection)){
  const caret=editor.view.coordsAtPos(editor.state.selection.head);
  const page=pageAt(caret.left+1,caret.top+1);
  if(boxes.some(box=>{const clipped=intersect(box,pageRect(g,page));return clipped.width>0&&clipped.height>0;}))return page;
 }
 const active=Number(g.root.closest<HTMLElement>('.note-register')?.dataset.activePage)||1;
 if(boxes.some(box=>{const clipped=intersect(box,pageRect(g,active));return clipped.width>0&&clipped.height>0;}))return active;
 return boxes[0]?pageAt(boxes[0].left+1,boxes[0].top+1):1;
}
function visualBox(editor:Editor,t:Target,page?:number){
 const g=geometry(editor),boxes=fragments(g.root,t);
 const selected=g.register?page??objectPage(editor,t,g,boxes):null;
 const visible=selected===null?boxes:boxes.map(box=>intersect(box,pageRect(g,selected))).filter(box=>box.width>0&&box.height>0);
 if(!visible.length)return t.dom.getBoundingClientRect();
 const left=Math.min(...visible.map(box=>box.left)),top=Math.min(...visible.map(box=>box.top));
 return new DOMRect(left,top,Math.max(...visible.map(box=>box.right))-left,Math.max(...visible.map(box=>box.bottom))-top);
}

function patch(editor:Editor,t:Target,attrs:Record<string,unknown>,heightFactor?:number,rowHeights:number[]=[]){
 if(!editor.isEditable||editor.state.doc.nodeAt(t.pos)!==t.node)return false;let node=t.node;
 if(heightFactor&&['table','account'].includes(node.type.name)){
  let index=0;const scaleRows=(table:PMNode)=>table.copy(Fragment.fromArray(Array.from({length:table.childCount},(_,i)=>{const row=table.child(i);return row.type.create({...row.attrs,caHeight:Math.round(clamp((rowHeights[index++]||Number(row.attrs.caHeight)||32)*heightFactor,24,400))},row.content,row.marks);}))); // Rebuild rows without touching cell IDs or formulas.
  if(node.type.name==='table')node=scaleRows(node);else node=node.copy(Fragment.fromArray(Array.from({length:node.childCount},(_,i)=>scaleRows(node.child(i)))));
 }
 const updated=node.type.create({...node.attrs,...attrs},node.content,node.marks);if(updated.eq(t.node))return false;const tr=closeHistory(editor.state.tr).replaceWith(t.pos,t.pos+t.node.nodeSize,updated);if(editor.state.selection instanceof NodeSelection&&editor.state.selection.from===t.pos)tr.setSelection(NodeSelection.create(tr.doc,t.pos));editor.view.dispatch(tr);return true;
}
export const ObjectManipulation=Extension.create({name:'objectManipulation',addGlobalAttributes(){return [{types,attributes:{caPosition:{default:null,parseHTML:el=>{try{const p=freePosition(el.getAttribute('data-note-position'));return p?JSON.stringify(p):null;}catch{return null;}},renderHTML:a=>a.caPosition?{'data-note-position':a.caPosition}:{}},caAspect:{default:null,renderHTML:()=>({})}}},{types:['table','account'],attributes:{caScale:{default:null,parseHTML:el=>Number(el.getAttribute('data-note-object-scale'))||null,renderHTML:a=>a.caScale?{'data-note-object-scale':String(a.caScale)}:{}}}},{types:['paragraph'],attributes:{width:{default:null,renderHTML:a=>a.width?{style:`width:${a.width}%`}:{}}}},{types:['account'],attributes:{caWidth:{default:null,renderHTML:a=>a.caWidth?{style:`width:${a.caWidth}%`}:{}}}}];},addProseMirrorPlugins(){const editor=this.editor,key=new PluginKey<PMNode|null>();return [new Plugin<PMNode|null>({key,state:{init:()=>null,apply(tr,previous){return tr.docChanged?(tr.getMeta('noteInkContentOnly')?tr.doc:null):previous;}},view(){
 const writeDOM=(action:()=>void)=>{const observer=(editor.view as unknown as {domObserver:{flush:()=>void;stop:()=>void;start:()=>void}}).domObserver;observer.flush();observer.stop();try{action();}finally{observer.start();}};const positionObject=(...args:Parameters<typeof applyObjectPosition>)=>writeDOM(()=>applyObjectPosition(...args));const fitted=new WeakMap<HTMLElement,{node:PMNode;width:number}>();const fitNumbers=(node:PMNode,wrapper:HTMLElement)=>{const table=wrapper.querySelector('table');if(!table)return;const cached=fitted.get(table);if(cached?.node===node&&cached.width===table.clientWidth)return;fitted.set(table,{node,width:table.clientWidth});writeDOM(()=>fitNumericCells(table));};
 // Measure the fixed portal's coordinate space independently of the zoomed paper.
 const portalProbe=document.createElement('div');
 Object.assign(portalProbe.style,{position:'fixed',left:'0',top:'0',width:'100px',height:'100px',visibility:'hidden',pointerEvents:'none'});
 portalProbe.setAttribute('aria-hidden','true');document.body.append(portalProbe);
 let portalScaleX=1,portalScaleY=1;
 const frame=document.createElement('div');frame.className='note-object-selection';frame.hidden=true;frame.contentEditable='false';frame.setAttribute('role','group');frame.setAttribute('aria-label','Object position and size');frame.oncontextmenu=event=>{event.preventDefault();editor.view.dom.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:event.clientX,clientY:event.clientY}));};
 const cellFrame=document.createElement('span');cellFrame.className='note-format-cell-focus';cellFrame.hidden=true;frame.append(cellFrame);
 const bar=document.createElement('section');bar.className='note-manipulation-bar';const output=document.createElement('span');output.className='note-manipulation-measure';output.setAttribute('role','status');
 const button=(label:string,text:string,action?:()=>void)=>{const b=document.createElement('button');b.type='button';b.setAttribute('aria-label',label);b.title=label;b.textContent=text;b.onpointerdown=e=>{if(action){e.preventDefault();e.stopPropagation();}};if(action)b.onclick=e=>{e.preventDefault();e.stopPropagation();action();};bar.append(b);return b;};
 const move=button('Move selected object','â ¿ Move'),placement=button('Toggle free placement','Free position',()=>{const t=target(editor);if(!t)return;const p=pagePosition(t.node.attrs.caPosition,editor.view.dom),g=geometry(editor),r=visualBox(editor,t);const key=['table','account'].includes(t.node.type.name)?'caWidth':'width',percent=p?Math.min(100,Math.round(t.dom.offsetWidth/paperMetrics(g.root).innerWidth*100)):Math.round(t.dom.offsetWidth/g.width*100);patch(editor,t,{caPosition:p?null:JSON.stringify(positionAt(editor,r.left,r.top,t.dom.offsetWidth,r.height/g.scale)),[key]:clamp(percent,key==='caWidth'?25:10,100)});schedule();}),aspect=button('Lock object proportions','Proportions',()=>{const t=target(editor);if(t)patch(editor,t,{caAspect:!(t.node.attrs.caAspect??['image','table','account'].includes(t.node.type.name))});}),snap=button('Snap objects to guides','Snap',()=>{snapping=!snapping;snap.setAttribute('aria-pressed',String(snapping));});
 snap.setAttribute('aria-pressed','false');
 const account=button('Select whole account','Whole account',()=>{const s=editor.state.selection;for(let d=s.$from.depth;d>0;d--)if(s.$from.node(d).type.name==='account'){editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,s.$from.before(d))));break;}});
 bar.append(output);frame.append(bar);document.body.append(frame);let raf=0,disposed=false,cancel:(()=>void)|undefined,active=false,snapping=false,dragPage:number|undefined,lastDoc:PMNode|undefined;
 const guide=document.createElement('div');guide.className='note-object-drop-guide';guide.hidden=true;document.body.append(guide);const vertical=document.createElement('div'),horizontal=document.createElement('div');vertical.className='note-alignment-guide vertical';horizontal.className='note-alignment-guide horizontal';document.body.append(vertical,horizontal);vertical.hidden=horizontal.hidden=true;
 const clearGuides=()=>{guide.hidden=vertical.hidden=horizontal.hidden=true;};
 const allPositions=()=>{const g=geometry(editor);editor.state.doc.descendants((n,pos)=>{if(!types.includes(n.type.name))return;const dom=editor.view.nodeDOM(pos);if(dom instanceof HTMLElement){if(n.type.name==='table')fitNumbers(n,dom);if(n.type.name==='account'){Array.from(dom.querySelectorAll<HTMLElement>('.tableWrapper')).forEach((wrapper,i)=>{const child=n.maybeChild(i);if(child)fitNumbers(child,wrapper);});}if(n.type.name==='account'){Array.from(dom.querySelectorAll('table')).forEach((table,i)=>table.style.zoom=String((Number(n.attrs.caScale)||1)*(Number(n.maybeChild(i)?.attrs.caScale)||1)));}if(n.type.name==='account'&&dom.style.width!==(n.attrs.caWidth??100)+'%')dom.style.width=(n.attrs.caWidth??100)+'%';if(n.attrs.caPosition||dom.dataset.notePosition||['table','account'].includes(n.type.name)&&n.attrs.caWidth!=null)positionObject(dom,n.attrs.caPosition,g.root,g.register,Number(n.attrs[['table','account'].includes(n.type.name)?'caWidth':'width'])||100,Number(n.attrs.caScale)||1);}if(['table','account'].includes(n.type.name))return false;});};
 let positionedDoc:PMNode|undefined,positionedLayout='';
 const update=()=>{raf=0;if(disposed)return;if(!active){
  const root=editor.view.dom,register=root.closest<HTMLElement>('.note-register');
  const layout=register?.getAttribute('style')??String(root.clientWidth);
  if(positionedDoc!==editor.state.doc||positionedLayout!==layout){
   allPositions();
   positionedDoc=editor.state.doc;positionedLayout=layout;
  }
  lastDoc=editor.state.doc;
 }const t=target(editor),canvas=editor.view.dom.closest('.note-scroll-canvas')?.getBoundingClientRect();if(!t||!editor.isEditable||!canvas||t.node.type.name==='paragraph'&&!t.node.textContent.trim()){frame.hidden=true;bar.hidden=true;return;}const isTable=['table','account'].includes(t.node.type.name),whole=editor.state.selection instanceof NodeSelection;
 frame.dataset.selectionScope=isTable?(whole?'format':'cell'):'object';
 grab.hidden=!isTable;
 grab.setAttribute('aria-pressed',String(whole&&isTable));
 const display=isTable?formatTarget(editor,t):t;
 const metrics=geometry(editor),pageNumber=dragPage??objectPage(editor,display,metrics,fragments(metrics.root,display));
 const full=visualBox(editor,display,pageNumber),paper=pageRect(metrics,pageNumber);
 const clipped=metrics.register?intersect(full,paper):full,r=intersect(clipped,canvas);
 if(!r.width||!r.height){frame.hidden=true;bar.hidden=true;return;}frame.hidden=false;bar.hidden=!editor.view.dom.closest('.note-studio')?.hasAttribute('data-context-open');const host=editor.view.dom.closest('.note-studio')?.querySelector<HTMLElement>('.note-editing-dock');const layoutHost=host?.querySelector('[data-context-layout]')??host;if(layoutHost&&bar.parentElement!==layoutHost)layoutHost.append(bar);if(host){const studio=editor.view.dom.closest<HTMLElement>('.note-studio');studio?.style.setProperty('--note-controls-bottom',host.getBoundingClientRect().bottom+'px');const bottom=studio?.querySelector('.note-workspace')?.getBoundingClientRect().bottom??innerHeight;studio?.style.setProperty('--note-panel-bottom',(innerHeight-bottom)+'px');}const portal=portalProbe.getBoundingClientRect();
 portalScaleX=portal.width/100||1;portalScaleY=portal.height/100||1;
 Object.assign(frame.style,{left:(r.left-portal.left)/portalScaleX+'px',top:(r.top-portal.top)/portalScaleY+'px',width:r.width/portalScaleX+'px',height:r.height/portalScaleY+'px'});
  const from=editor.state.selection.$head;
  let cell:Element|null=null;
  if(isTable&&editor.state.selection instanceof TextSelection)for(let depth=from.depth;depth>0;depth--){
   if(!['tableCell','tableHeader'].includes(from.node(depth).type.name))continue;
   const node=editor.view.nodeDOM(from.before(depth));
   if(node instanceof HTMLElement)cell=node;
   break;
  }
  const cellRect=cell&&Array.from(cell.getClientRects())
   .map(rect=>intersect(metrics.register?intersect(rect,paper):rect,canvas))
   .find(rect=>rect.width>0&&rect.height>0);
  cellFrame.hidden=!cellRect;
  if(cellRect)Object.assign(cellFrame.style,{left:(cellRect.left-r.left)/portalScaleX+'px',top:(cellRect.top-r.top)/portalScaleY+'px',width:cellRect.width/portalScaleX+'px',height:cellRect.height/portalScaleY+'px'});
 bar.style.position='relative';bar.style.left='0';bar.style.top='0';const g=geometry(editor),eligible=g.register&&editor.state.doc.resolve(t.pos).depth<=(t.node.type.name==='image'?1:0);placement.disabled=!eligible;placement.setAttribute('aria-pressed',String(!!t.node.attrs.caPosition));placement.textContent=t.node.attrs.caPosition?'Free position':'Inline';placement.title=eligible?'Switch between text flow and free page position':'Free placement needs a top-level object that fits one register page';aspect.setAttribute('aria-pressed',String(t.node.attrs.caAspect??['image','table','account'].includes(t.node.type.name)));account.hidden=!t.dom.closest('.note-account')||t.node.type.name==='account';if(!active)output.textContent=`${Math.round(r.width/g.scale)} Ã— ${Math.round(r.height/g.scale)} px`;
  for(const h of Array.from(frame.querySelectorAll<HTMLButtonElement>('[data-resize]'))){const edge=h.dataset.resize||'',x=edge.includes('w')?r.left:edge.includes('e')?r.right:r.left+r.width/2,y=edge.includes('n')?r.top:edge.includes('s')?r.bottom:r.top+r.height/2;h.setAttribute('aria-label',`Resize ${t.node.type.name==='diagram'?'chart':t.node.type.name} ${edge}`);h.style.left=(x-r.left)/portalScaleX+'px';h.style.top=(y-r.top)/portalScaleY+'px';h.hidden=(!t.node.attrs.caPosition&&editor.state.doc.resolve(t.pos).depth>0&&/[nw]/.test(edge)&&t.node.type.name==='table')||(t.node.type.name==='paragraph'&&['n','s'].includes(edge))||x<canvas.left||x>Math.min(canvas.right,innerWidth)||y<canvas.top||y>Math.min(canvas.bottom,innerHeight);}

  if(!active){frame.querySelectorAll('.note-column-grip').forEach(el=>el.remove());bar.querySelectorAll('.note-row-grip').forEach(el=>el.remove());if(t.node.type.name==='table'){if(whole)columnHandles(t,r);if(!whole)rowHandle(t);}}bar.style.top='0';
 };
 const schedule=()=>{if(!raf&&!disposed)raf=requestAnimationFrame(update);};
 const showGuides=(box:Box&{guideX?:number;guideY?:number},page:number)=>{const g=geometry(editor),paper=pageRect(g,page);vertical.hidden=box.guideX===undefined;horizontal.hidden=box.guideY===undefined;if(box.guideX!==undefined)Object.assign(vertical.style,{left:(paper.left+box.guideX*g.scale)+'px',top:paper.top+'px',height:g.height*g.scale+'px'});if(box.guideY!==undefined)Object.assign(horizontal.style,{left:(paper.left)+'px',top:(paper.top+box.guideY*g.scale)+'px',width:g.width*g.scale+'px'});};
 const resize=(event:PointerEvent,handle:Handle)=>{const t=target(editor);if(!t||!editor.isEditable||event.button!==0)return;cancel?.();const originalDoc=editor.state.doc,g=geometry(editor),r=t.dom.getBoundingClientRect(),graphic=t.dom.querySelector<HTMLElement>('.note-diagram-graphic,.note-object-image'),size={x:0,y:0,width:t.dom.offsetWidth,height:graphic?graphic.getBoundingClientRect().height/g.scale:t.dom.querySelectorAll('tr').length?Math.max(...Array.from(t.dom.querySelectorAll('table')).map(table=>Array.from(table.querySelectorAll('tr')).reduce((n,row)=>n+row.getBoundingClientRect().height/g.scale,0))):r.height/g.scale},width=Number(t.node.attrs[t.node.type.name==='table'||t.node.type.name==='account'?'caWidth':'width'])||100,anchor=g.register&&/[nw]/.test(handle)&&editor.state.doc.resolve(t.pos).depth<=(t.node.type.name==='image'?1:0),p=pagePosition(t.node.attrs.caPosition,editor.view.dom)??(g.register&&editor.state.doc.resolve(t.pos).depth<=(t.node.type.name==='image'?1:0)?positionAt(editor,visualBox(editor,t).left,visualBox(editor,t).top,t.dom.offsetWidth,visualBox(editor,t).height/g.scale):null),baseWidth=anchor&&!t.node.attrs.caPosition?g.width:size.width/width*100,lock=t.node.attrs.caAspect??['image','table','account'].includes(t.node.type.name),initialStyle=t.dom.style.cssText,graphicStyle=graphic?.style.cssText,rows=Array.from(t.dom.querySelectorAll<HTMLTableRowElement>('tr')),rowStyles=rows.map(row=>row.style.height),rowHeights=rows.map(row=>row.getBoundingClientRect().height/g.scale/(parseFloat(getComputedStyle(row.closest('table')!).zoom)||1)),captions=Array.from(g.root.querySelectorAll<HTMLElement>('[data-ca-owner]')).filter(el=>el.dataset.caOwner===t.node.attrs.blockId),captionStyles=captions.map(el=>el.style.cssText);const maxWidth=g.register&&p?Math.min(baseWidth,handle.includes('w')?p.x+size.width:g.width-p.x):baseWidth,maxHeight=g.register&&p?Math.max(1,(handle.includes('n')?p.y+size.height:g.height-p.y)-Math.max(0,r.height/g.scale-size.height)):Math.max(size.height,1600);let next=size;
  positionedDoc=undefined;
  active=true;cancel=pointerGesture(event,frame,{scroll:scrollParents(t.dom),move:point=>{if(editor.state.doc!==originalDoc||!editor.isEditable){cancel?.();return;}next=resizeBox(size,handle,(point.x-event.clientX)/g.scale,(point.y-event.clientY)/g.scale,{minWidth:Math.min(maxWidth,baseWidth*(t.node.type.name==='table'||t.node.type.name==='account'?25:10)/100),minHeight:Math.min(80,maxHeight),maxWidth,maxHeight},(lock||point.shift)&&!point.alt);writeDOM(()=>{t.dom.style.width=clamp(next.width/baseWidth*100,0.1,100)+'%';if(graphic){graphic.style.height=next.height+'px';graphic.dispatchEvent(new Event('ca-fit-graphic'));}else if(!lock&&handle!=='e'&&handle!=='w')rows.forEach((row,i)=>row.style.height=clamp(rowHeights[i]*next.height/size.height,24,400)+'px');positionObject(t.dom,p&&(anchor||t.node.attrs.caPosition)?JSON.stringify({...p,version:2,x:clamp(p.x+next.x,0,g.width-next.width),y:clamp(p.y+next.y,0,g.height-Math.min(next.height,g.height))}):null,g.root,g.register,next.width/baseWidth*100,Number(t.node.attrs.caScale)||1);output.textContent=`${next.width} Ã— ${next.height} px`;});schedule();},finish:(aborted,moved)=>{active=false;cancel=undefined;t.dom.style.cssText=initialStyle;captions.forEach((el,i)=>el.style.cssText=captionStyles[i]);rows.forEach((row,i)=>row.style.height=rowStyles[i]);if(graphic&&graphicStyle!==undefined)graphic.style.cssText=graphicStyle;clearGuides();if(!aborted&&moved&&editor.state.doc===originalDoc&&editor.isEditable){const key=['table','account'].includes(t.node.type.name)?'caWidth':'width',attrs:Record<string,unknown>={[key]:Math.floor(clamp(next.width/baseWidth*100,key==='caWidth'?25:10,100))};if(graphic)attrs.height=t.node.type.name==='image'&&lock&&t.node.attrs.height==null?null:Math.round(next.height);if(p&&(anchor||t.node.attrs.caPosition))attrs.caPosition=JSON.stringify({...p,version:2,x:clamp(p.x+next.x,0,g.width-next.width),y:clamp(p.y+next.y,0,g.height-Math.min(next.height,g.height))});patch(editor,t,attrs,['table','account'].includes(t.node.type.name)&&!lock&&handle!=='e'&&handle!=='w'?next.height/size.height:undefined,rowHeights);}schedule();}});
 };
 for(const corner of RESIZE_HANDLES){const h=document.createElement('button');h.type='button';h.className='note-direct-resize is-'+corner;h.dataset.resize=corner;h.title='Drag to resize Â· Shift locks proportions Â· Alt unlocks';h.onpointerdown=e=>resize(e,corner);h.onkeydown=e=>{if(!e.key.startsWith('Arrow'))return;e.preventDefault();const t=target(editor);if(!t)return;const step=e.shiftKey?10:2,key=['table','account'].includes(t.node.type.name)?'caWidth':'width',attrs:Record<string,unknown>={};if(['ArrowLeft','ArrowRight'].includes(e.key))attrs[key]=clamp((Number(t.node.attrs[key])||100)+(e.key==='ArrowRight'?step:-step),key==='caWidth'?25:10,100);else if(['diagram','image'].includes(t.node.type.name))attrs.height=clamp((Number(t.node.attrs.height)||t.dom.offsetHeight)+(e.key==='ArrowDown'?step*5:-step*5),80,1600);const g=geometry(editor),r=visualBox(editor,t),p=pagePosition(t.node.attrs.caPosition,g.root)??(g.register&&editor.state.doc.resolve(t.pos).depth<=1?positionAt(editor,r.left,r.top,t.dom.offsetWidth,r.height/g.scale):null);if(g.register&&p){const base=t.node.attrs.caPosition?g.width:paperMetrics(g.root).innerWidth;if(attrs[key])attrs[key]=Math.floor(Math.min(Number(attrs[key]),Math.max(key==='caWidth'?25:10,(g.width-p.x)/base*100)));if(attrs.height)attrs.height=Math.min(Number(attrs.height),Math.max(1,g.height-p.y-Math.max(0,r.height/g.scale-(Number(t.node.attrs.height)||r.height/g.scale))));}patch(editor,t,attrs);schedule();};frame.append(h);}
 function columnHandles(t:Target,frameRect:DOMRect){const table=t.dom.querySelector('table'),row=table?.rows[0];if(!row||Array.from(row.cells).some(c=>c.colSpan!==1||c.rowSpan!==1))return;for(let i=0;i<row.cells.length-1;i++){const cell=row.cells[i],c=Array.from(cell.getClientRects()).find(rect=>rect.right>frameRect.left&&rect.right<frameRect.right&&rect.bottom>frameRect.top&&rect.top<frameRect.bottom);if(!c)continue;const h=document.createElement('button');h.type='button';h.className='note-column-grip';h.setAttribute('aria-label',`Resize column ${i+1}`);Object.assign(h.style,{left:(c.right-frameRect.left)/portalScaleX+'px',top:(Math.max(c.top,frameRect.top)-frameRect.top)/portalScaleY+'px',height:(Math.min(c.bottom,frameRect.bottom)-Math.max(c.top,frameRect.top))/portalScaleY+'px'});h.onpointerdown=event=>{if(!editor.isEditable)return;const g=geometry(editor),cols=Array.from(row.cells).map(c=>c.getBoundingClientRect().width/g.scale),start=event.clientX,doc=editor.state.doc,group=table?.querySelector('colgroup');if(!group)return;const widths=Array.from(group.children).map(c=>(c as HTMLElement).style.width);let delta=0;active=true;cancel=pointerGesture(event,frame,{move:p=>{delta=clamp((p.x-start)/g.scale,32-cols[i],cols[i+1]-32);(group.children[i] as HTMLElement).style.width=((cols[i]+delta)/cols.reduce((a,b)=>a+b,0)*100)+'%';(group.children[i+1] as HTMLElement).style.width=((cols[i+1]-delta)/cols.reduce((a,b)=>a+b,0)*100)+'%';output.textContent=`Column ${i+1}: ${Math.round(cols[i]+delta)} px`;},finish:(aborted,moved)=>{active=false;cancel=undefined;widths.forEach((w,j)=>(group.children[j] as HTMLElement).style.width=w);if(!aborted&&moved&&editor.state.doc===doc&&editor.isEditable){const tr=closeHistory(editor.state.tr);t.node.forEach((row,offset)=>row.forEach((cell,at,j)=>{if(j===i||j===i+1)tr.setNodeMarkup(t.pos+2+offset+at,undefined,{...cell.attrs,colwidth:[Math.round(cols[j]+(j===i?delta:-delta))]});}));editor.view.dispatch(tr);}schedule();}});};frame.append(h);}}
 function rowHandle(t:Target){const selection=editor.state.selection;let rowPos=-1,rowIndex=-1;for(let d=selection.$from.depth;d>0;d--)if(selection.$from.node(d).type.name==='tableRow'){rowPos=selection.$from.before(d);rowIndex=selection.$from.index(d-1);break;}const table=t.dom.querySelector('table'),row=table?.rows[rowIndex];if(!row||rowPos<0)return;const rect=row.getBoundingClientRect(),outer=t.dom.getBoundingClientRect(),h=document.createElement('button');h.type='button';h.className='note-row-grip';h.setAttribute('aria-label','Resize selected row');Object.assign(h.style,{left:(rect.right-outer.left+4)+'px',top:(rect.bottom-outer.top-16)+'px',width:'28px'});h.onpointerdown=event=>{if(!editor.isEditable)return;const baseline=editor.state.doc,g=geometry(editor),start=event.clientY,initial=row.style.height,rowZoom=parseFloat(getComputedStyle(table!).zoom)||1,oldHeight=rect.height/g.scale/rowZoom;let height=oldHeight;active=true;cancel=pointerGesture(event,frame,{move:point=>{height=Math.round(clamp(oldHeight+(point.y-start)/g.scale/rowZoom,24,400));row.style.height=height+'px';output.textContent=`Row ${rowIndex+1}: ${height} px`;},finish:(aborted,moved)=>{active=false;cancel=undefined;row.style.height=initial;if(!aborted&&moved&&editor.isEditable&&editor.state.doc===baseline){const current=editor.state.doc.nodeAt(rowPos);if(current?.type.name==='tableRow')editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(rowPos,undefined,{...current.attrs,caHeight:height}));}schedule();}});};h.onkeydown=e=>{if(!['ArrowUp','ArrowDown'].includes(e.key)||!editor.isEditable)return;e.preventDefault();const n=editor.state.doc.nodeAt(rowPos);if(n?.type.name==='tableRow')editor.view.dispatch(closeHistory(editor.state.tr).setNodeMarkup(rowPos,undefined,{...n.attrs,caHeight:Math.round(clamp((Number(n.attrs.caHeight)||row.offsetHeight)+(e.key==='ArrowDown'?4:-4),24,400))}));};bar.insertBefore(h,placement);}
 const historyKey=(event:KeyboardEvent)=>{if((event.ctrlKey||event.metaKey)&&['z','y'].includes(event.key.toLowerCase())){event.preventDefault();event.stopPropagation();if(active)cancel?.();else if(event.key.toLowerCase()==='y'||event.shiftKey)editor.commands.redo();else editor.commands.undo();editor.view.focus();}};frame.addEventListener('keydown',historyKey);bar.addEventListener('keydown',historyKey);
 move.onpointerdown=event=>{
  const selected=target(editor);
  if(!selected||!editor.isEditable||event.button!==0)return;
  cancel?.();
  const t=formatTarget(editor,selected),doc=editor.state.doc,g=geometry(editor),r=visualBox(editor,t);
  const existing=pagePosition(t.node.attrs.caPosition,g.root),isTable=['table','account'].includes(t.node.type.name);
  const row=t.node.type.name==='table'?t.dom.querySelector('tr'):null;
  const width=row?.getBoundingClientRect().width?row.getBoundingClientRect().width/g.scale:t.dom.offsetWidth;
  const height=r.height/g.scale,key=isTable?'caWidth':'width';
  const natural=formatPlacementHeight(t.dom,g.root);
  const canPlace=g.register&&natural.natural+natural.caption<=g.height&&doc.resolve(t.pos).depth<=(t.node.type.name==='image'?1:0);
  const p=existing??(canPlace?positionAt(editor,r.left,r.top,width,height):null);
  const percent=existing&&freePosition(t.node.attrs.caPosition)?.version!==1?Number(t.node.attrs[key])||100:Math.round(clamp(width/g.width*100,isTable?25:10,100));
  const origin=p?pageRect(g,p.page):null;
  const offsetX=origin?(event.clientX-origin.left)/g.scale-p!.x:0,offsetY=origin?(event.clientY-origin.top)/g.scale-p!.y:0;
  const original=t.dom.style.cssText;
  let next=p,drop=-1;
  lastDoc=doc;
  positionedDoc=undefined;
  active=true;
  cancel=pointerGesture(event,event.currentTarget===grab?grab:frame,{
   scroll:scrollParents(t.dom),threshold:event.pointerType==='touch'?6:3,
   move:point=>{
    if(editor.state.doc!==doc||!editor.isEditable){cancel?.();return;}
    if(!p){
     const at=editor.view.posAtCoords({left:point.x,top:point.y});
     if(!at)return;
     const resolved=doc.resolve(at.pos);
     const dom=resolved.depth?editor.view.nodeDOM(resolved.before(1)) as HTMLElement:null;
     const bounds=dom?.getBoundingClientRect();
     drop=resolved.depth?(bounds&&point.y<bounds.top+bounds.height/2?resolved.before(1):resolved.after(1)):at.pos;
     const box=editor.view.coordsAtPos(drop);
     const current=geometry(editor),page=registerPageAt(current.root,(point.x-current.rect.left)/current.scale,(point.y-current.rect.top)/current.scale),paper=pageRect(current,page);
     Object.assign(guide.style,{left:paper.left+'px',top:box.top+'px',width:Math.min(paper.width,innerWidth-24)+'px'});
     guide.hidden=false;
     output.textContent='Release at the blue insertion line';
     return;
    }
    const current=geometry(editor),rawX=(point.x-current.rect.left)/current.scale,rawY=(point.y-current.rect.top)/current.scale;
    const page=clamp(registerPageAt(current.root,rawX,rawY),1,current.pages),pageOffset=registerPageOffset(current.root,page);
    const maxX=Math.max(0,current.width-width),maxY=Math.max(0,current.height-height);
    let x=clamp(rawX-pageOffset.x-offsetX,0,maxX),y=clamp(rawY-pageOffset.y-offsetY,0,maxY);
    if(snapping&&!point.alt){
     const others:Box[]=[];
     doc.descendants((node,pos)=>{
      if(pos===t.pos||node.attrs.pageInk)return false;
      if(!types.includes(node.type.name)||node.type.name==='paragraph'&&!node.attrs.caPosition)return;
      const dom=editor.view.nodeDOM(pos);
      if(dom instanceof HTMLElement){
       const bounds=dom.getBoundingClientRect(),at=pagePosition(node.attrs.caPosition,current.root)??positionAt(editor,bounds.left,bounds.top,dom.offsetWidth,dom.offsetHeight);
       if(at.page===page)others.push({x:at.x,y:at.y,width:dom.offsetWidth,height:dom.offsetHeight});
      }
      if(['table','account'].includes(node.type.name))return false;
     });
     const snapped=snapBox({x,y,width,height},others,{width:current.width,height:current.height},6/current.scale);
     showGuides(snapped,page);
     x=clamp(snapped.x,0,maxX);
     y=isTable?snapFormatY(current.root,snapped.y,maxY):clamp(snapped.y,0,maxY);
    }else clearGuides();
    next={version:2,page,x:Math.round(x),y:Math.round(y)};
    dragPage=page;
    positionObject(t.dom,JSON.stringify(next),current.root,true,percent,Number(t.node.attrs.caScale)||1);
    output.textContent=`Page ${page} · ${next.x}, ${next.y} px`;
    schedule();
   },
   finish:(aborted,moved)=>{
    active=false;cancel=undefined;dragPage=undefined;t.dom.style.cssText=original;clearGuides();
    if(!aborted&&moved&&editor.state.doc===doc&&editor.isEditable){
     if(p&&next)patch(editor,t,{caPosition:JSON.stringify(next),...(!existing||freePosition(t.node.attrs.caPosition)?.version===1?{[key]:percent}:{})});
     else if(drop>=0&&(drop<t.pos||drop>t.pos+t.node.nodeSize)){
      const tr=closeHistory(editor.state.tr).delete(t.pos,t.pos+t.node.nodeSize),at=tr.mapping.map(drop),node=t.node.isInline?editor.schema.nodes.paragraph.create(null,t.node):t.node;
      tr.insert(at,node);tr.setSelection(TextSelection.near(tr.doc.resolve(at)));editor.view.dispatch(tr);
     }
    }
    schedule();
   }
  });
 };
 const grab=document.createElement('button');grab.type='button';grab.className='note-format-grab';grab.setAttribute('aria-label','Drag selected format');grab.title='Drag format to any page position';grab.onpointerdown=event=>{if(event.button!==0)return;selectWholeFormat();move.onpointerdown?.call(move,event);};frame.append(grab);
 grab.title='Click to select the whole format. Drag to move it.';
 const selectWholeFormat=()=>{
  const t=target(editor);
  if(!t)return;
  const format=formatTarget(editor,t);
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,format.pos)));
  editor.view.focus();schedule();
 };
 grab.onclick=event=>{event.preventDefault();event.stopPropagation();selectWholeFormat();};
 grab.onkeydown=event=>move.onkeydown?.call(move,event);
 const selectFormatEdge=(event:MouseEvent)=>{
  const element=event.target;
  if(!(element instanceof Element)||!editor.isEditable||event.button!==0||event.defaultPrevented)return;
  const wrapper=element.closest<HTMLElement>('.note-account')??element.closest<HTMLElement>('.tableWrapper[data-ca-format-kind]');
  const caption=element.closest<HTMLElement>('[data-ca-owner]');
  const owner=caption?.dataset.caOwner;
  const body=wrapper??(owner?editor.view.dom.querySelector<HTMLElement>('#'+CSS.escape(owner))?.closest<HTMLElement>('.tableWrapper,.note-account'):null);
  if(!body)return;
  const bounds=(caption??body).getBoundingClientRect();
  if(event.clientX>bounds.left+7&&event.clientX<bounds.right-7)return;
  let position:number|undefined;
  editor.state.doc.descendants((node,pos)=>{
   if(position!==undefined)return false;
   if((node.type.name==='table'||node.type.name==='account')&&editor.view.nodeDOM(pos)===body){position=pos;return false;}
  });
  if(position===undefined)return;
  event.preventDefault();
  editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc,position)));
  editor.view.focus();schedule();
 };
 editor.view.dom.addEventListener('click',selectFormatEdge);


 const moveWithArrow=(event:KeyboardEvent,wholeOnly=false)=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key)||event.altKey||event.ctrlKey||event.metaKey||!editor.isEditable)return;
  const t=target(editor),whole=editor.state.selection instanceof NodeSelection;
  if(!t||wholeOnly&&(!whole||!['table','account'].includes(t.node.type.name)))return;
  const g=geometry(editor);
  if(!g.register)return;
  const existing=pagePosition(t.node.attrs.caPosition,g.root),box=visualBox(editor,t);
  const p=existing??positionAt(editor,box.left,box.top,t.dom.offsetWidth,box.height/g.scale);
  event.preventDefault();
  event.stopPropagation();
  const step=event.shiftKey?20:5,pitch=['table','account'].includes(t.node.type.name)?notebookPitch(g.root):0;
  const vertical=event.key==='ArrowDown'?1:event.key==='ArrowUp'?-1:0;
  const horizontal=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
  const {maxY}=formatPlacementHeight(t.dom,g.root);
  const y=pitch&&vertical?snapFormatY(g.root,snapFormatY(g.root,p.y,maxY)+vertical*pitch*(event.shiftKey?4:1),maxY):clamp(p.y+vertical*step,0,maxY);
  const attrs:Record<string,unknown>={caPosition:JSON.stringify({...p,x:Math.round(clamp(p.x+horizontal*step,0,Math.max(0,g.width-t.dom.offsetWidth))),y:Math.round(y)})};
  if(!existing)attrs[['table','account'].includes(t.node.type.name)?'caWidth':'width']=Math.round(clamp(t.dom.offsetWidth/g.width*100,10,100));
  patch(editor,t,attrs);
 };
 move.onkeydown=event=>moveWithArrow(event);
 const selectedFormatArrow=(event:KeyboardEvent)=>moveWithArrow(event,true);
 editor.view.dom.addEventListener('keydown',selectedFormatArrow,true);
 const observer=new ResizeObserver(()=>{positionedDoc=undefined;schedule();});observer.observe(editor.view.dom);window.addEventListener('scroll',schedule,true);window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);schedule();
 return {update(view,previous){if(active&&view.state.doc!==lastDoc)cancel?.();if(positionedDoc===previous.doc&&key.getState(view.state)===view.state.doc)positionedDoc=view.state.doc;schedule();},destroy(){disposed=true;cancel?.();cancelAnimationFrame(raf);observer.disconnect();editor.view.dom.removeEventListener('click',selectFormatEdge);editor.view.dom.removeEventListener('keydown',selectedFormatArrow,true);window.removeEventListener('scroll',schedule,true);window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);portalProbe.remove();frame.remove();bar.remove();guide.remove();vertical.remove();horizontal.remove();}};
 }})];}});
