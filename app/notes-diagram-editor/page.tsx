'use client';

import {useEffect,useState} from 'react';
import {EditorContent,useEditor} from '@tiptap/react';
import {ObjectInlineTools} from '@/components/notes/object-inline-tools';
import {ObjectInspector} from '@/components/notes/object-inspector';
import {CA_FORMATS,formatRows,renderDiagram} from '@/lib/notes/ca-formats';
import {noteExtensions} from '@/lib/notes/editor-extensions';
import '@/app/styles/notes-editor.css';
import '@/app/styles/notes-layout-repair.css';

const formats = CA_FORMATS.filter(format => ['tree','hierarchy','flow'].includes(format.id));

function initialDiagram(kind: string) {
 const format = formats.find(entry => entry.id === kind) ?? formats[0];
 const variant = format.variants[0];
 return {kind:format.id,title:format.name,variant,data:formatRows(format,variant).join('\n'),width:100,height:null,align:'left'};
}

export default function DiagramEditorPage() {
 const [ready,setReady] = useState(false);
 const [editing,setEditing] = useState(false);
 const [kind,setKind] = useState('hierarchy');
 const [error,setError] = useState('');
 const editor = useEditor({extensions:noteExtensions(),immediatelyRender:false,content:{type:'doc',content:[{type:'diagram',attrs:initialDiagram('hierarchy')}]}});
 useEffect(() => {
  if (!editor || window.parent === window) return;
  const receive = (event: MessageEvent) => {
   if (event.origin !== window.location.origin || event.source !== window.parent || event.data?.type !== 'ca-notes-diagram:init') return;
   try {
    const attrs = event.data.attrs ?? initialDiagram('hierarchy');
    if (!formats.some(f => f.id === attrs.kind)) throw Error('Choose a diagram type.');
    renderDiagram(attrs.kind,attrs.data,attrs.title,attrs.variant);
    editor.commands.setContent({type:'doc',content:[{type:'diagram',attrs}]});
    editor.commands.setNodeSelection(0);
    setKind(attrs.kind);
    setReady(true);
   } catch {setError('This diagram could not be opened.');}
  };
  const inspect = () => setEditing(true);
  editor.view.dom.addEventListener('ca-note-edit-node',inspect);
  window.addEventListener('message',receive);
  window.parent.postMessage({type:'ca-notes-diagram:ready'},window.location.origin);
  return () => {
   window.removeEventListener('message',receive);
   editor.view.dom.removeEventListener('ca-note-edit-node',inspect);
  };
 },[editor]);

 return <main className="note-studio" style={{padding:0,minHeight:'100vh',height:'auto',overflow:'visible',display:'block'}}>
  {editor && ready ? <>
   <div style={{display:'flex',gap:6,alignItems:'center',flexWrap:'wrap',marginBottom:4}}>
    <select aria-label="Diagram type" value={kind} onChange={e=>{
     const attrs=initialDiagram(e.target.value);
     setKind(attrs.kind);
     editor.commands.setContent({type:'doc',content:[{type:'diagram',attrs}]});
     editor.commands.setNodeSelection(0);
    }}>
     {formats.map(format=><option key={format.id} value={format.id}>{format.name}</option>)}
    </select>
    <button type="button" className="note-primary" onClick={()=>{
     editor.commands.setNodeSelection(0);
     setEditing(true);
    }}>Edit diagram</button>
    <button type="button" className="note-primary" onClick={()=>{
     try {
      const attrs=editor.state.doc.firstChild?.attrs;
      if (!attrs || !formats.some(f=>f.id===attrs.kind)) throw Error('Choose a diagram.');
      const svg=renderDiagram(attrs.kind,attrs.data,attrs.title,attrs.variant);
      window.parent.postMessage({type:'ca-notes-diagram:save',attrs,svg},window.location.origin);
     } catch {setError('Check the diagram before saving.');}
    }}>Done</button>
    <button type="button" aria-label="Cancel diagram edit" onClick={() => window.parent.postMessage({type:'ca-notes-diagram:cancel'},window.location.origin)}>Cancel</button>
   </div>
   <div data-context-content/>
   <ObjectInlineTools editor={editor}/>
   <EditorContent editor={editor} className="note-document"/>
   {editing?<ObjectInspector editor={editor} onClose={()=>{
    setEditing(false);
    const active=editor.state.doc.firstChild?.attrs.kind;
    if (typeof active === 'string') setKind(active);
   }}/>:null}
  </>:null}
  {error?<p role="alert">{error}</p>:null}
 </main>;
}
