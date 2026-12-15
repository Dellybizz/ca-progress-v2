import type {Node as PMNode} from '@tiptap/pm/model';
import {parseInk,readInkNode} from './ink-model';
import {renderStructuredNote,type NoteNode,type StructuredNote} from './structured-document';

const encoder=new TextEncoder();
export const noteBytes=(text:string)=>encoder.encode(text).length;

export function measureNote(document:StructuredNote,options?:{html?:boolean}){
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
  if(options?.html!==false)html=noteBytes(renderStructuredNote(document,{benchmark:true,onInk:markup=>{inkHtml+=noteBytes(markup);}}));
 }catch(reason){error=reason instanceof Error?reason.message:'Could not measure rendered HTML.';}
 return {structured,html,inkJson,inkHtml:html===null?null:inkHtml,strokes,points,cuts,images,pageBreaks,tables,formats,diagrams,error};
}


export function noteTreeMetrics(){
 type Counts={nodes:number;bytes:number;inkBytes:number;strokes:number;cuts:number;points:number;images:number;pageBreaks:number;tables:number;formats:number;diagrams:number};
 const cached=new WeakMap<PMNode,Counts>();
 function measure(node:PMNode):Counts{
  const cachedNode=cached.get(node);
  if(cachedNode)return cachedNode;
  const type=node.type.name;
  const header={
   type,
   ...(Object.keys(node.attrs).length?{attrs:node.attrs}:{}),
   ...(node.marks.length?{marks:node.marks.map(mark=>mark.toJSON())}:{}),
   ...(node.isText?{text:node.text}:{}),
  };
  const values:Counts={nodes:1,bytes:noteBytes(JSON.stringify(header)),inkBytes:0,strokes:0,cuts:0,points:0,
   images:Number(type==='image'),pageBreaks:Number(type==='pageBreak'),tables:Number(type==='table'),
   formats:Number(type==='table'&&Boolean(node.attrs.caFormat)),diagrams:Number(type==='diagram')};
  if(type==='ink'){
   values.inkBytes=noteBytes(String(node.attrs.data));
   try{for(const stroke of readInkNode(node).strokes){
    values.strokes++;values.cuts+=stroke.cuts?.length??0;values.points+=stroke.points.length;
   }}catch{/* Keep the timing trace available for invalid documents. */}
  }
  if(node.childCount)values.bytes+=13+node.childCount-1;
  node.forEach(child=>{
   const part=measure(child);
   for(const key of Object.keys(values) as (keyof Counts)[])values[key]+=part[key];
  });
  cached.set(node,values);
  return values;
 }
 return measure;
}
