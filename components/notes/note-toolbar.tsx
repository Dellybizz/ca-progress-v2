'use client';
import { viewportAtMost } from "@/lib/design/responsive";
import {useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {useEditorState,type Editor} from '@tiptap/react';
import {NodeSelection,TextSelection} from '@tiptap/pm/state';
import {closeHistory} from '@tiptap/pm/history';
import {Icon} from '@/components/ui/icon';
import {CA_FORMATS,buildCAFormat,formatRows} from '@/lib/notes/ca-formats';
import {NOTE_FONTS} from '@/lib/notes/structured-document';
function Tool({label,children,onClick,active=false,disabled=false}:{label:string;children:ReactNode;onClick:()=>void;active?:boolean;disabled?:boolean}){return <button type="button" aria-label={label} title={label} aria-pressed={active} disabled={disabled} onMouseDown={e=>e.preventDefault()} onClick={onClick}>{children}</button>;}
const subscribe=(callback:()=>void)=>{const media=window.matchMedia(viewportAtMost("tablet-prev"));media.addEventListener('change',callback);return()=>media.removeEventListener('change',callback);};
const mobileSnapshot=()=>window.matchMedia(viewportAtMost("tablet-prev")).matches;
export function AdvancedFormatting({editor,keepPanelFocus=false}:{editor:Editor;keepPanelFocus?:boolean}){
 const chain=()=>keepPanelFocus?editor.chain():editor.chain().focus();
 const state=useEditorState({editor,selector:({editor:e})=>({underline:e.isActive('underline'),strike:e.isActive('strike'),highlight:e.isActive('highlight'),bullet:e.isActive('bulletList'),ordered:e.isActive('orderedList'),task:e.isActive('taskList'),font:e.getAttributes('textStyle').fontFamily??'Inter',size:e.getAttributes('textStyle').fontSize??'16px',align:e.getAttributes(e.isActive('heading')?'heading':'paragraph').textAlign??'left'})});
 return <><div className="note-tool-group"><select aria-label="Font family" value={state.font} onChange={e=>chain().setFontFamily(e.target.value).run()}>{NOTE_FONTS.map(font=><option key={font}>{font}</option>)}</select><select aria-label="Font size" value={state.size} onChange={e=>chain().setFontSize(e.target.value).run()}>{[12,14,16,18,20,24,28,32].map(n=><option key={n} value={n+'px'}>{n}</option>)}</select></div><div className="note-tool-group"><Tool label="Underline (Ctrl+U)" active={state.underline} onClick={()=>chain().toggleUnderline().run()}><u>U</u></Tool><Tool label="Strikethrough" active={state.strike} onClick={()=>chain().toggleStrike().run()}><s>S</s></Tool><label className="note-color-tool" title="Text color"><span className="sr-only">Text color</span><input type="color" aria-label="Text color" defaultValue="#334155" onChange={e=>chain().setColor(e.target.value).run()}/><span aria-hidden="true">A</span></label><Tool label="Highlight" active={state.highlight} onClick={()=>chain().toggleHighlight({color:'#fef08a'}).run()}><Icon name="highlight" size={17}/></Tool></div><div className="note-tool-group"><Tool label="Bullet list" active={state.bullet} onClick={()=>chain().toggleBulletList().run()}><Icon name="list" size={17}/></Tool><Tool label="Numbered list" active={state.ordered} onClick={()=>chain().toggleOrderedList().run()}><Icon name="ordered-list" size={17}/></Tool><Tool label="Checklist" active={state.task} onClick={()=>chain().toggleTaskList().run()}><Icon name="checklist" size={17}/></Tool><select aria-label="Text alignment" value={state.align} onChange={e=>chain().setTextAlign(e.target.value).run()}><option value="left">Align left</option><option value="center">Centre</option><option value="right">Align right</option><option value="justify">Justify</option></select></div></>;
}
function objectAction(editor:Editor,action:'duplicate'|'delete'|'up'|'down'){
 const {selection,doc}=editor.state;if(!(selection instanceof NodeSelection))return;const {from,to,node}=selection;let tr=closeHistory(editor.state.tr);
 if(action==='delete')tr=tr.delete(from,to);
 else if(action==='duplicate'){const clone=node.type.create({...node.attrs,...(node.attrs.blockId?{blockId:'block-'+crypto.randomUUID()}:{})},node.content,node.marks);tr=tr.insert(to,clone).setSelection(NodeSelection.create(tr.doc,to));}
 else {if(selection.$from.depth!==0)return;const index=selection.$from.index(),other=action==='up'?doc.maybeChild(index-1):doc.maybeChild(index+1);if(!other)return;const start=action==='up'?from-other.nodeSize:from;tr=tr.replaceWith(start,action==='up'?to:to+other.nodeSize,action==='up'?[node,other]:[other,node]);tr.setSelection(NodeSelection.create(tr.doc,action==='up'?start:start+other.nodeSize));}
 editor.view.dispatch(tr);editor.view.focus();
}
type ToolbarDialog='link'|'insert'|'formats'|'chart'|'image'|'math'|'formatting'|'financial'|'find'|'outline'|'layout';
export function NoteToolbar({editor,open,toolsHost,onHandwriting,inkMode,onTextMode,selectionColorRef}:{selectionColorRef?:(element:HTMLDivElement|null)=>void;editor:Editor;inkMode:boolean;onTextMode:()=>void;onHandwriting:()=>void;toolsHost:HTMLElement|null;open:(dialog:ToolbarDialog)=>void}){
 const [showFormat,setShowFormat]=useState(false);
 const textPosition=useRef<number|null>(null);
 const mobile=useSyncExternalStore(subscribe,mobileSnapshot,()=>false);
 const state=useEditorState({editor,selector:({editor:e})=>{
  const selected=e.state.selection;
  return {
   bold:e.isActive('bold'),italic:e.isActive('italic'),heading:e.getAttributes('heading').level??0,
   undo:e.can().undo(),redo:e.can().redo(),
   kind:inkMode||selected instanceof NodeSelection&&selected.node.type.name==='ink'?'ink':e.isActive('table')||e.isActive('account')?'table':e.isActive('image')?'image':e.isActive('diagram')?'chart':e.isActive('math')?'math':'text'
  } as const;
 }});
 const handwriting=()=>{
  if(editor.state.selection instanceof TextSelection)textPosition.current=editor.state.selection.head;
  onHandwriting();
 };
 const text=()=>{
  onTextMode();
  const {doc,selection}=editor.state;
  const saved=textPosition.current??selection.from;
  const next=TextSelection.near(doc.resolve(Math.min(saved,doc.content.size)),-1);
  editor.view.dispatch(editor.state.tr.setSelection(next));
  editor.view.dom.focus({preventScroll:true});
 };
 const diagramFormats=CA_FORMATS.filter(format=>format.category==='Charts & trees');
 const diagramMenu=<select aria-label="Diagram" value="" disabled={!editor.isEditable} onChange={event=>{
  const format=diagramFormats.find(item=>item.id===event.target.value);
  if(!format)return;
  const variant=format.variants[0];
  const nodes=buildCAFormat(format,{title:format.name,variant,rows:formatRows(format,variant),periods:[],currency:'₹'});
  const {selection}=editor.state;
  const position=selection.$to.depth?selection.$to.after(1):selection.to;
  editor.chain().command(({tr})=>{closeHistory(tr);return true;}).insertContentAt(position,nodes).focus().run();
 }}>
  <option value="" disabled>Diagram</option>
  {diagramFormats.map(format=><option key={format.id} value={format.id}>{format.name}</option>)}
 </select>;
 const paragraphTools=<div className="note-tool-group">
  <select aria-label="Paragraph style" value={state.heading} onChange={e=>{
   const level=Number(e.target.value);
   if(level)editor.chain().focus().setHeading({level:level as 1|2|3|4}).run();
   else editor.chain().focus().setParagraph().run();
  }}><option value="0">Text</option>{[1,2,3,4].map(n=><option key={n} value={n}>Heading {n}</option>)}</select>
  <Tool label="Bold (Ctrl+B)" active={state.bold} onClick={()=>editor.chain().focus().toggleBold().run()}><b>B</b></Tool>
  <Tool label="Italic (Ctrl+I)" active={state.italic} onClick={()=>editor.chain().focus().toggleItalic().run()}><i>I</i></Tool>
 </div>;
 const historyTools=<>
  <button type="button" title="Ctrl+Z" disabled={!state.undo} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().undo().run()}><Icon name="undo" size={15}/><span>Undo</span></button>
  <button type="button" title="Ctrl+Shift+Z" disabled={!state.redo} onMouseDown={e=>e.preventDefault()} onClick={()=>editor.chain().focus().redo().run()}><Icon name="redo" size={15}/><span>Redo</span></button>
 </>;
 const selectionTitle={text:'Text formatting',ink:'Handwriting settings',table:'Table settings',image:'Image settings',chart:'Diagram settings',math:'Equation settings'}[state.kind];
 return <>
  {!mobile&&toolsHost?createPortal(<div className="note-tools-panel">
   <div className="note-paper-toolbar" role="toolbar" aria-label="Note tools" aria-orientation="vertical">
    <h2>Tools</h2>
    <button type="button" aria-pressed={state.kind==='text'} onClick={text}><Icon name="type" size={15}/><span>Text</span></button>
    <button type="button" aria-pressed={state.kind==='ink'} disabled={!editor.isEditable} onClick={handwriting}><Icon name="format" size={15}/><span>Handwriting</span></button>
    <button type="button" onClick={()=>open('insert')}><Icon name="plus" size={15}/><span>Insert</span></button>
    <button type="button" onClick={()=>open('formats')}><Icon name="layers" size={15}/><span>CA Formats</span></button>
    {diagramMenu}
    <div className="note-paper-utility">{historyTools}</div>
    <div className="note-paper-utility">
     <button type="button" onClick={()=>open('find')}><Icon name="search" size={15}/><span>Find and replace</span></button>
     <button type="button" onClick={()=>open('outline')}><Icon name="outline" size={15}/><span>Outline</span></button>
     <button type="button" onClick={()=>open('layout')}><Icon name="portrait" size={15}/><span>Page setup</span></button>
    </div>
   </div>
   <section className="note-selection-settings" aria-label="Selection settings">
    <h2>{selectionTitle}</h2>
    <div ref={selectionColorRef} className="note-selection-colours"/>
    <div className="note-page-ink-tools" data-page-ink-tools="sidebar"/>
    {state.kind==='text'?<>
     {paragraphTools}<AdvancedFormatting editor={editor}/>
     <div className="note-selection-actions">
      <button type="button" onClick={()=>open('link')}>Insert link</button>
      <button type="button" onClick={()=>editor.chain().focus().toggleSubscript().run()}>Subscript</button>
      <button type="button" onClick={()=>editor.chain().focus().toggleSuperscript().run()}>Superscript</button>
      <button type="button" onClick={()=>editor.chain().focus().unsetAllMarks().clearNodes().run()}>Clear formatting</button>
     </div>
    </>:state.kind==='table'?<div className="note-selection-actions">
     <button type="button" onClick={()=>open('financial')}>Edit table</button>
     <button type="button" onClick={()=>open('formats')}>CA Formats</button>
    </div>:state.kind!=='ink'?<NoteSelectionTools editor={editor} open={open}/>:null}
   </section>
  </div>,toolsHost):null}
  {mobile?<div className="note-touch-actions" role="toolbar" aria-label="Mobile note actions">
   <button type="button" onClick={()=>open('insert')}><Icon name="plus" size={19}/>Insert</button>
   {diagramMenu}
   <button type="button" aria-pressed={showFormat} onMouseDown={e=>e.preventDefault()} onClick={()=>setShowFormat(value=>!value)}><Icon name="format" size={19}/>Edit</button>
   <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>open(state.kind==='table'?'financial':'formats')}><Icon name="table" size={19}/>Format</button>
   <button type="button" disabled={!editor.isEditable} onClick={handwriting}><Icon name="format" size={19}/>Ink</button>
   <button type="button" onClick={()=>open('layout')}><Icon name="more" size={19}/>More</button>
  </div>:null}
  {mobile&&showFormat?<div className="note-toolbar" role="toolbar" aria-label="Note formatting">
   <div className="note-tool-group note-history-tools">{historyTools}</div>
   {paragraphTools}
   <div className="note-tool-group note-insert-tools">
    <Tool label="Insert content" onClick={()=>open('insert')}><Icon name="plus" size={18}/></Tool>
    <Tool label="CA Formats" onClick={()=>open('formats')}><Icon name="table" size={16}/><span className="note-format-button">Formats</span></Tool>
    <Tool label="More formatting" onClick={()=>open('formatting')}><Icon name="format" size={18}/></Tool>
   </div>
  </div>:null}
 </>;
}

export function NoteSelectionTools({editor,open}:{editor:Editor;open:(dialog:'chart'|'image'|'math')=>void}){
const state=useEditorState({editor,selector:({editor:e})=>({chart:e.isActive('diagram'),image:e.isActive('image'),math:e.isActive('math')})});return <>{state.chart||state.image||state.math?<div className="note-context-tools"><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>open(state.chart?'chart':state.image?'image':'math')}>Edit {state.chart?'chart':state.image?'image':'equation'}</button>{(state.chart||state.image)?<><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>objectAction(editor,'duplicate')}>Duplicate</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>objectAction(editor,'delete')}>Delete</button>{state.chart?<><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>objectAction(editor,'up')}>Move up</button><button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>objectAction(editor,'down')}>Move down</button></>:null}</>:null}</div>:null}</>;
}
