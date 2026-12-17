'use client';

import {useEffect,useRef,useState} from 'react';
import {EditorContent,useEditor} from '@tiptap/react';
import {CAFormatPicker} from '@/components/notes/ca-format-picker';
import {ObjectInspector} from '@/components/notes/object-inspector';
import {CA_FORMATS,formatRows,renderDiagram} from '@/lib/notes/ca-formats';
import {noteExtensions} from '@/lib/notes/editor-extensions';

const formats = CA_FORMATS.filter(format => format.category === 'Charts & trees');

function initialDiagram(kind: string) {
 const format = formats.find(entry => entry.id === kind) ?? formats[0];
 const variant = format.variants[0];
 return {kind:format.id,title:format.name,variant,data:formatRows(format,variant).join('\n'),width:100,height:null,align:'left'};
}

import {createRoot} from 'react-dom/client';

type Diagram = ReturnType<typeof initialDiagram>;
type Options = { attrs?: Diagram; save: (attrs: Diagram, svg: string) => void; cancel: () => void };

function PageDiagram({attrs,save,cancel}: Options) {
 const host = useRef<HTMLDivElement>(null);
 const start = attrs ?? initialDiagram('hierarchy');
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
  const initial = editor.state.doc;
  const finish = () => {
   if (initial.eq(editor.state.doc)) { cancel(); return; }
   try {
    const next = editor.state.doc.firstChild?.attrs as Diagram | undefined;
    if (!next) throw Error('Choose a diagram.');
    save(next,renderDiagram(next.kind,next.data,next.title,next.variant));
   } catch {setError('Check the diagram before saving.');}
  };
  const outside = (event: PointerEvent) => {
   const target = event.target;
   if (!(target instanceof Element) || host.current?.contains(target) || target.closest('.note-graph-menu')) return;
   finish();
  };
  dom.addEventListener('ca-note-edit-node',inspect);
  document.addEventListener('pointerdown',outside,true);
  return () => {
   dom.removeEventListener('ca-note-edit-node',inspect);
   document.removeEventListener('pointerdown',outside,true);
  };
 },[editor,save,cancel]);
 if (!editor) return null;
 return <div ref={host} className="note-studio native-diagram-studio">
  <div data-context-content style={{display:'none'}}/>
  <EditorContent editor={editor} className="note-document"/>
  {inspecting && <ObjectInspector editor={editor} onClose={()=>setInspecting(false)}/>}
  {error && <p role="alert">{error}</p>}
 </div>;
}

function DiagramEntry(options: Options) {
 const inserted = useRef(false);
 if (options.attrs) return <PageDiagram {...options}/>;
 return <div className="note-studio native-diagram-studio">
  <CAFormatPicker chartsOnly onClose={()=>{if (!inserted.current) options.cancel();}} onInsert={nodes=>{
   const attrs = nodes[0]?.attrs as Partial<Diagram> | undefined;
   if (!attrs?.kind) return;
   const next = {...initialDiagram(attrs.kind),...attrs};
   const svg = renderDiagram(next.kind,next.data,next.title,next.variant);
   inserted.current = true;
   options.save(next,svg);
  }}/>
 </div>;
}

export function mountPageDiagram(host: HTMLElement, options: Options) {
 const root = createRoot(host);
 root.render(<DiagramEntry {...options}/>);
 return () => root.unmount();
}
