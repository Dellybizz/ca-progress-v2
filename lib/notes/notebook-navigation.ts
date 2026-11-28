import {TableMap} from '@tiptap/pm/tables';
import {TextSelection} from '@tiptap/pm/state';
import type {EditorView} from '@tiptap/pm/view';

export type CellArrows='text'|'vertical'|'horizontal'|'all';

export function navigateNotebookCell(view:EditorView,event:KeyboardEvent,mode:CellArrows){
 if(mode==='text'||event.isComposing||event.shiftKey||event.altKey||event.ctrlKey||event.metaKey)return false;
 const horizontal=event.key==='ArrowLeft'||event.key==='ArrowRight';
 const vertical=event.key==='ArrowUp'||event.key==='ArrowDown';
 if(!(horizontal&&(mode==='horizontal'||mode==='all')||vertical&&(mode==='vertical'||mode==='all')))return false;
 const {$from,empty}=view.state.selection;
 if(!empty||!(view.state.selection instanceof TextSelection))return false;
 let depth=$from.depth;
 while(depth>0&&$from.node(depth).type.name!=='tableCell'&&$from.node(depth).type.name!=='tableHeader')depth--;
 if(depth<2)return false;
 const tableDepth=depth-2,table=$from.node(tableDepth);
 if(table.type.name!=='table')return false;
 const start=$from.start(tableDepth),map=TableMap.get(table);
 const next=map.nextCell($from.before(depth)-start,horizontal?'horiz':'vert',event.key==='ArrowLeft'||event.key==='ArrowUp'?-1:1);
 if(next===null)return false;
 event.preventDefault();
 view.dispatch(view.state.tr.setSelection(TextSelection.near(view.state.doc.resolve(start+next+1),1)).scrollIntoView());
 return true;
}
