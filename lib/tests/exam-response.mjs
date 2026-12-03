const prefix="exam-doc:";
const blocks=new Set(["doc","paragraph","heading","bulletList","orderedList","listItem","table","tableRow","tableCell","tableHeader","hardBreak","text","math"]);
const styles=new Set(["bold","italic","underline","strike","subscript","superscript"]);
const inline=new Set(["text","math","hardBreak"]);
const top=new Set(["paragraph","heading","bulletList","orderedList","table"]);
const contains=(parent,child)=>{
 if(parent==="doc"||parent==="listItem"||parent==="tableCell"||parent==="tableHeader")return top.has(child);
 if(parent==="paragraph"||parent==="heading")return inline.has(child);
 if(parent==="bulletList"||parent==="orderedList")return child==="listItem";
 if(parent==="table")return child==="tableRow";
 return parent==="tableRow"&&(child==="tableCell"||child==="tableHeader");
};
export function examDocument(value){
 if(!value.startsWith(prefix))return null;
 if(value.length>16000)throw Error("Invalid answer: the examination response is too large.");
 let size=0;
 function clean(node,depth){
  if(!node||!blocks.has(node.type)||depth>14||++size>800)throw Error("Invalid answer formatting.");
  const output={type:node.type};
  if(node.type==="text"){
   if(typeof node.text!=="string"||!node.text.length)throw Error("Invalid answer text.");
   output.text=node.text;
   if(Array.isArray(node.marks))output.marks=node.marks.filter(mark=>styles.has(mark?.type)).map(mark=>({type:mark.type}));
  }
  if(node.type==="heading")output.attrs={level:node.attrs?.level===3?3:2};
  if(node.type==="math"){
   if(typeof node.attrs?.expression!=="string"||node.attrs.expression.length>300)throw Error("Invalid answer equation.");
   output.attrs={expression:node.attrs.expression};
  }
  if(node.content!==undefined){
   if(!Array.isArray(node.content)||["text","math","hardBreak"].includes(node.type))throw Error("Invalid answer structure.");
   output.content=node.content.map(child=>{
    if(!contains(node.type,child?.type))throw Error("Invalid answer structure.");
    return clean(child,depth+1);
   });
  }
  return output;
 }
 const parsed=JSON.parse(value.slice(prefix.length));
 if(parsed?.type!=="doc")throw Error("Invalid answer document.");
 return clean(parsed,0);
}
export const encodeExamDocument=doc=>prefix+JSON.stringify(doc);
export function examWrittenParts(parts){
 return parts.flatMap(part=>part.children.length?examWrittenParts(part.children):part.options.length?[]:[part]);
}
