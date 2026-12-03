"use client";
import { useEffect, useState } from "react";
import { EditorContent, useEditor } from "@tiptap/react";
import { examNoteExtensions } from "@/lib/notes/editor-extensions";
import { encodeExamDocument, examDocument } from "@/lib/tests/exam-response.mjs";
import styles from "./exam-integrity.module.css";

function responseContent(value:string){
 try{const document=examDocument(value);if(document)return document;}catch{/* Display malformed historical drafts as literal text. */}
 return {type:"doc",content:[{type:"paragraph",...(value?{content:[{type:"text",text:value}]}:{})}]};
}

export function ExamResponseEditor({value,onChange,disabled,label}:{value:string;onChange:(s:string)=>void;disabled:boolean;label:string}) {
 const [formula,setFormula]=useState("");
 const editor=useEditor({
  immediatelyRender:false,extensions:examNoteExtensions(),editable:!disabled,
  content:responseContent(value),
  editorProps:{attributes:{"aria-label":label,role:"textbox","aria-multiline":"true"}},
  onUpdate:({editor})=>onChange(editor.isEmpty?"":encodeExamDocument(editor.getJSON())),
 });
 useEffect(()=>{editor?.setEditable(!disabled);},[editor,disabled]);
 useEffect(()=>{
  if(!editor)return;
  const current=editor.isEmpty?"":encodeExamDocument(editor.getJSON());
  if(value!==current&&(value.startsWith("exam-doc:")||!value))editor.commands.setContent(responseContent(value),{emitUpdate:false});
 },[editor,value]);
 if(!editor)return null;
 return <div className={styles.editor}>
  {!disabled&&<div className={styles.toolbar} role="group" aria-label="Answer formatting">
   <button type="button" onClick={()=>editor.chain().focus().toggleBold().run()}>Bold</button>
   <button type="button" onClick={()=>editor.chain().focus().toggleItalic().run()}>Italic</button>
   <button type="button" onClick={()=>editor.chain().focus().toggleUnderline().run()}>Underline</button>
   <button type="button" onClick={()=>editor.chain().focus().toggleHeading({level:2}).run()}>Heading</button>
   <button type="button" onClick={()=>editor.chain().focus().toggleBulletList().run()}>List</button>
   <button type="button" onClick={()=>editor.chain().focus().insertTable({rows:3,cols:3,withHeaderRow:true}).run()}>Table</button>
   <button type="button" onClick={()=>editor.chain().focus().undo().run()}>Undo</button>
   <label>Equation <input value={formula} maxLength={300} onChange={event=>setFormula(event.target.value)}/></label>
   <button type="button" disabled={!formula.trim()} onClick={()=>{editor.chain().focus().insertContent({type:"math",attrs:{expression:formula}}).run();setFormula("");}}>Insert</button>
  </div>}
  <EditorContent editor={editor}/>
  <small>Examination response</small>
 </div>;
}
