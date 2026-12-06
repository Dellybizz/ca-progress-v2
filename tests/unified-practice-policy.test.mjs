import assert from "node:assert/strict";
import test from "node:test";
import { choosePaper } from "../lib/academic/assessment/paper-builder.mjs";
import { parseUnifiedPractice } from "../lib/academic/assessment/unified-practice-policy.mjs";

const base={level:"intermediate",paper:"intermediate.new-scheme.p1",requestId:"12345678-1234-1234-1234-123456789abc",acknowledged:true};

test("unified Practice validates each mode and sets chapter defaults",()=>{
  assert.equal(parseUnifiedPractice({...base,type:"full"}).marksHalf,null);
  assert.equal(parseUnifiedPractice({...base,type:"chapter",chapters:["a"]}).marksHalf,50);
  assert.equal(parseUnifiedPractice({...base,type:"chapter",chapters:["a"]}).durationMinutes,45);
  const custom=parseUnifiedPractice({...base,type:"custom",chapters:["b","a"],marks:20,duration:35});
  assert.deepEqual(custom.chapters,["a","b"]);
  assert.equal(custom.marksHalf,40);
  assert.throws(()=>parseUnifiedPractice({...base,type:"full",duration:10}));
  assert.throws(()=>parseUnifiedPractice({...base,type:"chapter",chapters:["a","b"]}));
  assert.throws(()=>parseUnifiedPractice({...base,type:"custom",chapters:["a","a"],marks:20,duration:35}));
  assert.throws(()=>parseUnifiedPractice({...base,type:"custom",chapters:["a","b"],marks:101,duration:35}));
  assert.throws(()=>parseUnifiedPractice({...base,type:"custom",chapters:["a","b"],marks:20,duration:181}));
  assert.throws(()=>parseUnifiedPractice({...base,type:"full",acknowledged:false}));
});

test("automatic count preserves exact marks, distinct families and chapter coverage",()=>{
  const candidates=[{id:"a",chapter:"a",marksHalf:20},{id:"b",chapter:"b",marksHalf:20},
    {id:"c",chapter:"b",marksHalf:10},{id:"d",chapter:"a",marksHalf:10}];
  const items=choosePaper(candidates,[["a","b"]],{count:null,marksHalf:40},["a","b"]);
  assert.equal(items.reduce((total,item)=>total+item.marksHalf,0),40);
  assert.equal(new Set(items.map(item=>item.chapter)).size,2);
  assert.ok(!items.some(item=>item.id==="a")||!items.some(item=>item.id==="b"));
  assert.deepEqual(choosePaper(candidates,[],{count:null,marksHalf:35},["a","b"]),[]);
});

test("custom accepts one chapter or every chapter, including beyond a 32-bit mask",()=>{
  const chapters=Array.from({length:35},(_,index)=>`chapter-${index}`);
  const raw={...base,type:"custom",marks:35,duration:90};
  assert.equal(parseUnifiedPractice({...raw,chapters:["chapter-0"]}).chapters.length,1);
  assert.equal(parseUnifiedPractice({...raw,chapters}).chapters.length,35);
  const candidates=chapters.map(chapter=>({id:chapter,chapter,marksHalf:2}));
  assert.equal(choosePaper(candidates,[],{count:null,marksHalf:70},chapters).length,35);
  assert.deepEqual(choosePaper(candidates.slice(1),[],{count:null,marksHalf:70},chapters),[]);
});
