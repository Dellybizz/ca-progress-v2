'use client';
import { viewportAtMost } from "@/lib/design/responsive";
import {useCallback,useEffect,useRef,useState} from 'react';
import {useBrowserPreference} from './browser-preferences';
import {useEditorState,type Editor} from '@tiptap/react';
import {Fragment,type Node as NoteNode} from '@tiptap/pm/model';
import {closeHistory} from '@tiptap/pm/history';
import {Icon} from '@/components/ui/icon';
import {SortableGroup, SortableRow} from '@/components/ui/sortable';
import type {ReactNode} from 'react';
import {paperBackground,paperLinesFor} from '@/lib/notes/page-paper';
import {paperMetrics,registerPageAt,registerPageOffset} from '@/lib/notes/object-placement';
import {notePageSize,type NoteLayout} from '@/lib/notes/structured-document';

type PageMark={x:number;y:number;width:number;height:number;text:string;block:boolean};
function previewPages(root:HTMLElement){
 const pages:Record<number,PageMark[]>={},box=root.getBoundingClientRect(),g=paperMetrics(root);
 const scale=box.width/root.offsetWidth||1;
 for(const child of Array.from(root.children)){
  if(child.matches('.ProseMirror-widget,.note-page-break'))continue;
  const rows=child.querySelectorAll('tr');
  for(const item of rows.length?Array.from(rows):[child]){
   const text=item.textContent?.trim().replace(/\s+/g,' ').slice(0,180)??'';
   const block=item.matches('tr,figure,.note-image,.note-ink')||!!item.querySelector('img,svg');
   if(!text&&!block)continue;
   for(const rect of item.getClientRects()){
    if(!rect.width||!rect.height)continue;
    const left=(rect.left-box.left)/scale+g.margin,top=(rect.top-box.top)/scale+g.margin;
    const page=registerPageAt(root,left,top),offset=registerPageOffset(root,page);
    (pages[page]??=[]).push({x:(left-offset.x)/g.width*100,y:(top-offset.y)/g.height*100,
     width:rect.width/scale/g.width*100,height:rect.height/scale/g.height*100,text,block});
   }
  }
 }
 return pages;
}


type Entry={id:string;label:string;text:string;pos:number;level:number;end:number;children:Entry[]};
type View='Outline'|'Pages'|'Bookmarks';
type Preferences={collapsed:string[];bookmarks:string[];active:string;page:number;points:boolean;hidden:string[];labels:Record<string,string>};
const defaults:Preferences={collapsed:[],bookmarks:[],active:'',page:1,points:false,hidden:[],labels:{}};

function decodePreferences(raw:string):Preferences{const value=JSON.parse(raw);return value&&Array.isArray(value.collapsed)&&Array.isArray(value.bookmarks)?{...defaults,...value}:defaults;}

function outline(doc:NoteNode,points:boolean){
 const entries:Entry[]=[],headings:Entry[]=[],captions=new Map<string,Entry>();
 doc.forEach((node,pos)=>{
  const type=node.type.name;
  const isHeading=type==='heading'&&!node.attrs.caOwner;
  const isCaption=type==='heading'&&node.attrs.caCaption==='title';
  const labels:Record<string,string>={table:'Table',account:'Accounting format',workingNote:'Working note',diagram:'Diagram',image:'Image',attachment:'Attachment',bulletList:'Bullet points',orderedList:'Numbered points',taskList:'Checklist'};
  if(!isHeading&&!isCaption&&!labels[type])return;
  let label=String(node.attrs.title||node.attrs.alt||node.attrs.caption||(isHeading||isCaption?node.textContent:labels[type]));
  if(type==='workingNote'&&node.attrs.number)label='WN '+node.attrs.number+' · '+label;
  if(isHeading)while(headings.length&&headings.at(-1)!.level>=Number(node.attrs.level))headings.pop()!.end=pos;
  const entry:Entry={id:(isCaption?node.attrs.caOwner:node.attrs.blockId)||type+'-'+pos,label:label.trim()||'Untitled heading',text:node.textContent,pos,end:isHeading?doc.content.size:pos+node.nodeSize,level:Number(node.attrs.level)||0,children:[]};
  if(isCaption)captions.set(entry.id,entry);
  const caption=captions.get(node.attrs.blockId);
  if((type==='account'||type==='table')&&caption){caption.end=pos+node.nodeSize;caption.text+=' '+node.textContent;return;}
  (headings.at(-1)?.children??entries).push(entry);
  if(isHeading)headings.push(entry);
  if(points&&['bulletList','orderedList','taskList'].includes(type)){
   node.forEach((item,offset)=>entry.children.push({id:item.attrs.blockId||entry.id+'-'+offset,label:item.firstChild?.textContent||'Point',text:item.textContent,pos:pos+offset+1,end:pos+offset+1+item.nodeSize,level:0,children:[]}));
  }
 });
 return entries;
}
function entriesFor(entries:Entry[]):Entry[]{return entries.flatMap(entry=>[entry,...entriesFor(entry.children)]);}

export function NotesNavigator({editor,layout,noteKey,expanded,onToggle,onInsert,activePage,onPage}:{editor:Editor;layout:NoteLayout;noteKey:string;expanded:boolean;onToggle:()=>void;onInsert:(position?:number)=>void;activePage:number;onPage:(page:number)=>void}){
 const [tab,setTab]=useState<View>('Outline'),[query,setQuery]=useState(''),[count,setCount]=useState(0);
 const paperSize=notePageSize(layout);
 const [previews,setPreviews]=useState<Record<number,PageMark[]>>({});
 const pagesPanel=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!expanded||tab!=='Pages'||!count)return;
  const root=editor.view.dom;
  let frame=0;
  const schedule=()=>{
   if(frame)return;
   frame=requestAnimationFrame(()=>{frame=0;setPreviews(previewPages(root));});
  };
  const observer=new ResizeObserver(schedule);
  observer.observe(root);
  editor.on('update',schedule);
  schedule();
  return()=>{observer.disconnect();editor.off('update',schedule);cancelAnimationFrame(frame);};
 },[count,editor,expanded,layout,tab]);
 useEffect(()=>{
  if(expanded&&tab==='Pages')pagesPanel.current?.querySelector('[aria-current="page"]')?.scrollIntoView({block:'nearest'});
 },[activePage,expanded,tab]);
 const [focused,setFocused]=useState(''),[showHidden,setShowHidden]=useState(false);
 const highlight=useRef<number|undefined>(undefined);
 const storage='ca-progress:notes-navigator:'+noteKey;
 const [prefs,setPrefs]=useBrowserPreference(storage,defaults,decodePreferences);
 const document=useEditorState({editor,selector:({editor})=>editor.state.doc});
 const tree=outline(document,prefs.points),all=entriesFor(tree);
 useEffect(()=>{try{const saved=decodePreferences(localStorage.getItem(storage)??'null');if(saved.page>1)onPage(saved.page);}catch{}
 // Restore the saved location only when this note changes.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[storage]);
 useEffect(()=>{
  const root=editor.view.dom.closest('.note-workspace');
  if(!root)return;
  const update=()=>setCount(Number(root.querySelector('.note-register')?.getAttribute('data-page-count'))||0);
  const observer=new MutationObserver(update);
  observer.observe(root,{subtree:true,attributes:true,attributeFilter:['data-page-count'],childList:true});
  update();
  return ()=>{observer.disconnect();window.clearTimeout(highlight.current);};
 },[editor]);
 const remember=useCallback((next:Preferences)=>setPrefs({...next,page:activePage>0?activePage:next.page}),[setPrefs,activePage]);
 const previousPage=useRef({storage,page:activePage});
 useEffect(()=>{
  if(previousPage.current.storage!==storage){previousPage.current={storage,page:activePage};return;}
  if(previousPage.current.page===activePage)return;
  previousPage.current.page=activePage;
  if(activePage>0)try{const saved=decodePreferences(localStorage.getItem(storage)??'null');localStorage.setItem(storage,JSON.stringify({...saved,page:activePage}));}catch{}
 },[activePage,storage]);
 useEffect(()=>{
  const canvas=editor.view.dom.closest('.note-scroll-canvas');
  if(!canvas)return;
  let frame=0;
  const follow=()=>{
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    if(highlight.current!==undefined)return;
    const area=canvas.getBoundingClientRect();
    const visible=all.find(item=>{
     const el=editor.view.nodeDOM(item.pos);
     if(!(el instanceof HTMLElement))return false;
     return Array.from(el.getClientRects()).some(rect=>rect.bottom>area.top&&rect.top<area.bottom&&rect.right>area.left&&rect.left<area.right);
    });
    if(visible&&visible.id!==prefs.active)remember({...prefs,active:visible.id});
   });
  };
  canvas.addEventListener('scroll',follow,true);
  return()=>{cancelAnimationFrame(frame);canvas.removeEventListener('scroll',follow,true);};
 },[all,editor,prefs,remember]);
 function jump(entry:Entry){
  if(focused&&focused!==entry.id)setFocused('');
  const dom=editor.view.nodeDOM(entry.pos);
  if(!(dom instanceof HTMLElement))return;
  remember({...prefs,active:entry.id});
  const register=dom.closest<HTMLElement>('.note-register');
  const track=register?.querySelector('.note-register-track');
  if(track){
   const width=parseFloat(register!.style.getPropertyValue('--register-stride'));
   const scale=parseFloat(register!.style.getPropertyValue('--register-scale'));
   if(width&&scale){const box=dom.getBoundingClientRect(),origin=track.getBoundingClientRect();onPage(registerPageAt(editor.view.dom,(box.left-origin.left)/scale,(box.top-origin.top)/scale));}
  }
  editor.view.dom.querySelector('.note-navigator-highlight')?.classList.remove('note-navigator-highlight');
  dom.classList.add('note-navigator-highlight');
  window.clearTimeout(highlight.current);
  highlight.current=window.setTimeout(()=>{dom.classList.remove('note-navigator-highlight');highlight.current=undefined;},1200);
  requestAnimationFrame(()=>dom.scrollIntoView({block:'nearest',inline:'nearest'}));
  if(window.matchMedia(viewportAtMost("tablet-prev")).matches)onToggle();
 }
 useEffect(()=>{
  if(!focused)return;
  const entry=all.find(item=>item.id===focused);
  if(!entry)return;
  const hidden:HTMLElement[]=[];
  document.forEach((_node,pos)=>{
   if(pos>=entry.pos&&pos<entry.end)return;
   const dom=editor.view.nodeDOM(pos);
   if(dom instanceof HTMLElement){dom.classList.add('note-navigator-focus-hidden');hidden.push(dom);}
  });
  return()=>hidden.forEach(dom=>dom.classList.remove('note-navigator-focus-hidden'));
 },[all,document,editor,focused]);
 function changeLevel(entry:Entry,direction:-1|1){
  const {state,view}=editor;
  const headings:{pos:number;node:NoteNode}[]=[];
  state.doc.forEach((node,pos)=>{
   if(pos>=entry.pos&&pos<entry.end&&node.type.name==='heading'&&!node.attrs.caOwner)headings.push({node,pos});
  });
  if(headings.some(({node})=>node.attrs.level+direction<1||node.attrs.level+direction>6))return;
  const transaction=closeHistory(state.tr);
  for(const {node,pos} of headings)transaction.setNodeMarkup(pos,undefined,{...node.attrs,level:node.attrs.level+direction});
  if(transaction.docChanged)view.dispatch(transaction);
 }
 function addHeading(entry:Entry,child:boolean){
  const {state,view}=editor;
  const level=Math.min(6,Math.max(1,entry.level+(child?1:0)));
  const heading=state.schema.nodes.heading.create({level,blockId:'block-'+crypto.randomUUID()},state.schema.text(child?'New section':'New heading'));
  view.dispatch(closeHistory(state.tr).insert(entry.end,heading));
 }
 function move(entry:Entry,neighbor:Entry,direction:-1|1){
  const {state,view}=editor;
  const first=direction<0?neighbor:entry,second=direction<0?entry:neighbor;
  if(first.end>second.pos||state.doc.resolve(first.pos).depth!==0||state.doc.resolve(second.pos).depth!==0)return;
  const earlier=state.doc.slice(first.pos,first.end).content;
  const between=state.doc.slice(first.end,second.pos).content;
  const later=state.doc.slice(second.pos,second.end).content;
  view.dispatch(closeHistory(state.tr).replaceWith(first.pos,second.end,Fragment.empty.append(later).append(between).append(earlier)));
 }
 function duplicate(entry:Entry){
  const {state,view}=editor;
  const content=state.doc.slice(entry.pos,entry.end).content;
  const ids=new Map<string,string>();
  content.descendants(node=>{if(node.attrs.blockId)ids.set(node.attrs.blockId,'block-'+crypto.randomUUID());});
  const copy=(node:NoteNode):NoteNode=>{
   if(node.isText)return node;
   const attrs={...node.attrs};
   for(const key of ['blockId','caOwner','workingTarget']){
    if(ids.has(attrs[key]))attrs[key]=ids.get(attrs[key]);
   }
   if(typeof attrs.href==='string'&&attrs.href.startsWith('#')&&ids.has(attrs.href.slice(1)))attrs.href='#'+ids.get(attrs.href.slice(1));
   const children:NoteNode[]=[];
   node.forEach(child=>children.push(copy(child)));
   return node.type.create(attrs,Fragment.fromArray(children),node.marks);
  };
  const blocks:NoteNode[]=[];
  content.forEach(node=>blocks.push(copy(node)));
  view.dispatch(closeHistory(state.tr).insert(entry.end,Fragment.fromArray(blocks)));
 }
 const selected=all.find(entry=>entry.id===prefs.active);
 const results=query.trim()?all.filter(entry=>((prefs.labels[entry.id]??entry.label)+' '+entry.text).toLowerCase().includes(query.trim().toLowerCase())):null;
 function render(entries:Entry[],level=0):ReactNode {
  const canSort=tab==='Outline'&&!results&&editor.isEditable;
  const sortable = entries.filter(entry=>canSort&&(showHidden||!prefs.hidden.includes(entry.id))&&editor.state.doc.resolve(entry.pos).depth===0);
  const rows = entries.map((entry,index)=>{
  if(tab==='Outline'&&!showHidden&&prefs.hidden.includes(entry.id))return null;
  const open=!prefs.collapsed.includes(entry.id);
  const row = (handle?: ReactNode) => <><div className="note-navigator-row" style={{paddingInlineStart:level*12}}>
   {entry.children.length?<button type="button" className="note-navigator-chevron" aria-label={(open?'Collapse ':'Expand ')+entry.label} aria-expanded={open} onClick={()=>remember({...prefs,collapsed:open?[...prefs.collapsed,entry.id]:prefs.collapsed.filter(id=>id!==entry.id)})}>{open?'⌄':'›'}</button>:null}
   <button type="button" aria-current={prefs.active===entry.id?'location':undefined} onClick={()=>jump(entry)}><Icon name="list" size={14}/>{prefs.labels[entry.id]??entry.label}</button>
   {handle}
   {tab==='Outline'&&!results&&editor.isEditable&&editor.state.doc.resolve(entry.pos).depth===0?<details className="note-navigator-actions">
    <summary aria-label={'Actions for '+entry.label}>⋯</summary>
    <div>
     {entry.level>0&&editor.state.doc.nodeAt(entry.pos)?.type.name==='heading'&&!editor.state.doc.nodeAt(entry.pos)?.attrs.caOwner?<button type="button" onClick={()=>{
      const name=window.prompt('Rename heading',entry.label)?.trim();
      const node=editor.state.doc.nodeAt(entry.pos);
      if(name&&node&&name!==entry.label)editor.view.dispatch(closeHistory(editor.state.tr).insertText(name,entry.pos+1,entry.pos+node.nodeSize-1));
     }}>Rename heading</button>:null}
     <button type="button" onClick={()=>{
      const label=window.prompt('Outline label. Leave blank to use the document title.',prefs.labels[entry.id]??'');
      if(label!==null){
       const labels={...prefs.labels};
       if(label.trim())labels[entry.id]=label.trim().slice(0,160);else delete labels[entry.id];
       remember({...prefs,labels});
      }
     }}>Set outline label</button>
     <button type="button" onClick={()=>remember({...prefs,hidden:prefs.hidden.includes(entry.id)?prefs.hidden.filter(id=>id!==entry.id):[...prefs.hidden,entry.id]})}>{prefs.hidden.includes(entry.id)?'Unhide from outline':'Hide from outline'}</button>
     <button type="button" onClick={()=>onInsert(entry.pos)}>Insert before</button>
     <button type="button" onClick={()=>onInsert(entry.end)}>Insert after</button>
     {entry.level>0&&!editor.state.doc.nodeAt(entry.pos)?.attrs.caOwner?<><button type="button" disabled={entry.level===6} onClick={()=>addHeading(entry,true)}>Add child section</button><button type="button" onClick={()=>addHeading(entry,false)}>Add sibling section</button><button type="button" disabled={entry.level===1} onClick={()=>changeLevel(entry,-1)}>Outdent section</button><button type="button" disabled={entry.level===6||index===0} onClick={()=>changeLevel(entry,1)}>Indent section</button><button type="button" onClick={()=>{jump(entry);setFocused(entry.id);}}>Focus section</button></>:null}
     <button type="button" onClick={()=>duplicate(entry)}>Duplicate</button>
     <button type="button" onClick={()=>{
      if(window.confirm('Delete '+entry.label+' and its content?'))editor.view.dispatch(closeHistory(editor.state.tr).delete(entry.pos,entry.end));
     }}>Delete</button>
     <button type="button" disabled={index===0} onClick={()=>move(entry,entries[index-1],-1)}>Move up</button>
     <button type="button" disabled={index===entries.length-1} onClick={()=>move(entry,entries[index+1],1)}>Move down</button>
     <button type="button" onClick={()=>remember({...prefs,bookmarks:prefs.bookmarks.includes(entry.id)?prefs.bookmarks.filter(id=>id!==entry.id):[...prefs.bookmarks,entry.id]})}>{prefs.bookmarks.includes(entry.id)?'Remove bookmark':'Bookmark'}</button>
    </div>
   </details>:null}
  </div>{open&&!results?render(entry.children,level+1):null}</>;
  return sortable.length>1&&sortable.includes(entry)
    ? <SortableRow key={entry.id} id={entry.id} label={"Reorder "+entry.label}>{row}</SortableRow>
    : <div key={entry.id}>{row()}</div>;
 });
 if(sortable.length<2)return rows;
 return <SortableGroup ids={sortable.map(entry=>entry.id)} onMove={(source,target)=>{
  const entry=sortable.find(item=>item.id===source),neighbor=sortable.find(item=>item.id===target);
  if(entry&&neighbor&&editor.isEditable)move(entry,neighbor,entry.pos<neighbor.pos?1:-1);
 }}>{rows}</SortableGroup>;
 }
 return <aside className="note-navigator" aria-label="Notes Navigator" data-expanded={expanded}>
  <header><strong>{expanded?'Notes Navigator':null}</strong><button type="button" aria-label={expanded?'Collapse Navigator':'Expand Navigator'} aria-expanded={expanded} onClick={onToggle}>{expanded?'◧':'☰'}</button></header>
  {expanded?<><label className="note-navigator-search"><Icon name="search" size={14}/><input aria-label="Find in note outline" placeholder="Find anything in this note…" value={query} onChange={event=>setQuery(event.target.value)}/></label>
   <div className="note-navigator-tabs" aria-label="Navigator view">{(['Outline','Pages','Bookmarks'] as const).map(view=><button key={view} type="button" aria-pressed={tab===view} onClick={()=>{setTab(view);setQuery('');}}>{view}</button>)}</div>
   <div className="note-navigator-items">
    {results?(results.length?render(results):<p>No matches in this note.</p>):tab==='Outline'?(tree.length?render(tree):<p>Add headings or formats to navigate this note.</p>):tab==='Pages'?(count?<div className="note-navigator-previews" ref={pagesPanel} aria-label="Page previews">
     {Array.from({length:count},(_,index)=>{
      const page=index+1,paper=paperLinesFor(layout,page);
      return <button key={page} type="button" aria-label={`Page ${page}`} aria-current={activePage===page?'page':undefined}
       onClick={()=>{onPage(page);if(window.matchMedia(viewportAtMost("tablet-prev")).matches)onToggle();}}>
       <span className="note-navigator-sheet" aria-hidden="true" style={{backgroundImage:paperBackground(paper),aspectRatio:paperSize.width+'/'+paperSize.height}} data-margin={paper.marginLine}>
        <span className="note-navigator-sheet-heading"/>
        {(previews[page]??[]).map((mark,i)=><span className="note-navigator-page-mark" key={i} data-block={mark.block}
         style={{left:mark.x+'%',top:mark.y+'%',width:mark.width+'%',height:mark.height+'%'}}>{mark.text}</span>)}
       </span>
       <span>{page}</span>
      </button>;
     })}
    </div>:<p>Pages are available in page layout.</p>):render(all.filter(entry=>prefs.bookmarks.includes(entry.id)))}
   </div>
   {tab==='Outline'?<label><input type="checkbox" checked={prefs.points} onChange={event=>remember({...prefs,points:event.target.checked})}/> Show individual points</label>:null}
   {tab==='Bookmarks'?<button type="button" disabled={!selected} onClick={()=>{if(selected)remember({...prefs,bookmarks:prefs.bookmarks.includes(selected.id)?prefs.bookmarks.filter(id=>id!==selected.id):[...prefs.bookmarks,selected.id]});}}>{selected&&prefs.bookmarks.includes(selected.id)?'Remove selected bookmark':'Bookmark selected item'}</button>:null}
   {tab==='Outline'&&prefs.hidden.length?<button type="button" aria-pressed={showHidden} onClick={()=>setShowHidden(value=>!value)}>{showHidden?'Hide excluded items':'Show excluded items'}</button>:null}
   {focused?<button type="button" onClick={()=>setFocused('')}>Show whole note</button>:null}
   <button className="note-navigator-add" type="button" onClick={()=>onInsert(selected?.end)}>＋ Add to note</button></>:null}
 </aside>;
}
