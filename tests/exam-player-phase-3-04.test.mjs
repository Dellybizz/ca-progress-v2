import assert from "node:assert/strict";
import { test } from "node:test";
import { encodeExamDocument, examDocument, examWrittenParts } from "../lib/tests/exam-response.mjs";

test("exam documents keep formatting, tables and equations without external references",()=>{
 const doc={type:"doc",content:[
  {type:"paragraph",content:[{type:"text",text:"Working",marks:[{type:"bold"},{type:"link",attrs:{href:"https://example.invalid"}}]}]},
  {type:"table",content:[{type:"tableRow",content:[{type:"tableCell",content:[{type:"paragraph",content:[{type:"math",attrs:{expression:"x^2"}}]}]}]}]},
 ]};
 const clean=examDocument(encodeExamDocument(doc));
 assert.deepEqual(clean.content[0].content[0].marks,[{type:"bold"}]);
 assert.equal(clean.content[1].content[0].content[0].content[0].content[0].attrs.expression,"x^2");
 assert.throws(()=>examDocument(encodeExamDocument({type:"doc",content:[{type:"attachment"}]})),/structure/);
 assert.equal(examDocument("Old response"),null);
});

test("structured writing is scoped to descriptive leaf identifiers",()=>{
 const part=(key,children=[],options=[])=>({key,children,options});
 assert.deepEqual(examWrittenParts([part("parent",[part("a"),part("b",[],["A","B"])]),part("c")]).map(x=>x.key),["a","c"]);
});
