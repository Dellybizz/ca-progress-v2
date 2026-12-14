import {parseInk} from './ink-model';
import {renderStructuredNote,type NoteNode,type StructuredNote} from './structured-document';

const encoder=new TextEncoder();
export const noteBytes=(text:string)=>encoder.encode(text).length;

export function measureNote(document:StructuredNote){
 let inkJson=0,inkHtml=0,strokes=0,points=0,cuts=0,images=0,pageBreaks=0,tables=0,formats=0,diagrams=0;
 function visit(node:NoteNode){
  if(node.type==='ink'){
   const data=String(node.attrs?.data??'');
   inkJson+=noteBytes(JSON.stringify(data));
   for(const stroke of parseInk(data).strokes){
    strokes++;points+=stroke.points.length;cuts+=stroke.cuts?.length??0;
   }
  }
  if(node.type==='image')images++;
  if(node.type==='pageBreak')pageBreaks++;
  if(node.type==='table'){if(node.attrs?.caFormat)formats++;else tables++;}
  if(node.type==='diagram')diagrams++;
  for(const child of node.content??[])visit(child);
 }
 const structured=noteBytes(JSON.stringify(document));
 let html:number|null=null;
 let error='';
 try{
  visit(document.content);
  html=noteBytes(renderStructuredNote(document,{benchmark:true,onInk:markup=>{inkHtml+=noteBytes(markup);}}));
 }catch(reason){error=reason instanceof Error?reason.message:'Could not measure rendered HTML.';}
 return {structured,html,inkJson,inkHtml:html===null?null:inkHtml,strokes,points,cuts,images,pageBreaks,tables,formats,diagrams,error};
}
