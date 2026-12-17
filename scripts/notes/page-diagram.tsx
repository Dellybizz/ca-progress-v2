'use client';

import {useEffect,useState} from 'react';
import {EditorContent,useEditor} from '@tiptap/react';
import {ObjectInlineTools} from '@/components/notes/object-inline-tools';
import {ObjectInspector} from '@/components/notes/object-inspector';
import {CA_FORMATS,formatRows,renderDiagram} from '@/lib/notes/ca-formats';
import {noteExtensions} from '@/lib/notes/editor-extensions';

const formats = CA_FORMATS.filter(format => ['tree','hierarchy','flow'].includes(format.id));

function initialDiagram(kind: string) {
 const format = formats.find(entry => entry.id === kind) ?? formats[0];
 const variant = format.variants[0];
 return {kind:format.id,title:format.name,variant,data:formatRows(format,variant).join('\n'),width:100,height:null,align:'left'};
}

import {createRoot} from 'react-dom/client';

type Diagram = ReturnType<typeof initialDiagram>;
type Options = { attrs?: Diagram; save: (attrs: Diagram, svg: string) => void; cancel: () => void };

function PageDiagram({attrs,save,cancel}: Options) {
 const start = attrs ?? initialDiagram('hierarchy');
 const [kind,setKind] = useState(start.kind);
 const [inspecting,setInspecting] = useState(false);
 const [error,setError] = useState('');
 const editor = useEditor({
  extensions:noteExtensions(),
  immediatelyRender:false,
  content:{type:'doc',content:[{type:'diagram',attrs:start}]}
 });
 useEffect(() => {
  if (!editor) return;
  editor.commands.setNodeSelection(0);
  const inspect = () => setInspecting(true);
  const dom = editor.view.dom;
  dom.addEventListener('ca-note-edit-node',inspect);
  return () => dom.removeEventListener('ca-note-edit-node',inspect);
 },[editor]);
 if (!editor) return null;
 return <div className="note-studio native-diagram-studio">
  <div className="native-diagram-controls">
   {!attrs && <select aria-label="Diagram type" value={kind} onChange={event=>{
    const shape = initialDiagram(event.target.value);
    editor.commands.setContent({type:'doc',content:[{type:'diagram',attrs:shape}]});
    editor.commands.setNodeSelection(0);
    setKind(shape.kind);
   }}>{formats.map(format=><option key={format.id} value={format.id}>{format.name}</option>)}</select>}
   <button type="button" onClick={()=>{
    try {
     const next = editor.state.doc.firstChild?.attrs as Diagram | undefined;
     if (!next) throw Error('Choose a diagram.');
     save(next,renderDiagram(next.kind,next.data,next.title,next.variant));
    } catch {setError('Check the diagram before saving.');}
   }}>Done</button>
   <button type="button" onClick={cancel}>Cancel</button>
   <div data-context-content/>
   <ObjectInlineTools editor={editor}/>
  </div>
  <EditorContent editor={editor} className="note-document"/>
  {inspecting && <ObjectInspector editor={editor} onClose={()=>setInspecting(false)}/>}
  {error && <p role="alert">{error}</p>}
 </div>;
}

export function mountPageDiagram(host: HTMLElement, options: Options) {
 const root = createRoot(host);
 root.render(<PageDiagram {...options}/>);
 return () => root.unmount();
}
