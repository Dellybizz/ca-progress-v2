import assert from "node:assert/strict";
import { test } from "node:test";
import { builderConfig, choosePaper, paperTemplate } from "../lib/academic/assessment/paper-builder.mjs";

test("builder makes an exact total without picking two revisions or variants",()=>{
  const config=builderConfig({kind:"custom",mode:"digital",duration:"45",marks:"6.5",count:"2"});
  const items=[{id:"a",marksHalf:4},{id:"b",marksHalf:9},{id:"a",marksHalf:8},
    {id:"c",marksHalf:5},{id:"d",marksHalf:8},{id:"unmarked",marksHalf:null}];
  assert.deepEqual(choosePaper(items,[["a","b"]],config).map(x=>x.id),["c","d"]);
  assert.deepEqual(choosePaper(items,[["a","b"],["b","d"],["c","d"]],config),[]);
  assert.deepEqual(choosePaper(items,[],{...config,count:3,marksHalf:8}),[]);
  const topics=[{id:"one",marksHalf:6,chapter:"Tax"},{id:"two",marksHalf:7,chapter:"Tax"},{id:"three",marksHalf:7,chapter:"Audit"}];
  assert.deepEqual(choosePaper(topics,[],config,["Tax","Audit"]).map(item=>item.id),["one","three"]);
});

test("builder pins the evaluation method and rejects fractional or excessive limits",()=>{
  const input={kind:"chapter",mode:"handwritten",marks:"25",duration:"45",count:"5"};
  const template=paperTemplate(builderConfig(input));
  assert.equal(template.evaluation,"reviewed-rubric");
  assert.equal(template.strict,true);
  assert.equal(template.selectionVersion,1);
  assert.equal(builderConfig({...input,mode:"self-assessment"}).evaluation,"self-assessed");
  for(const change of [{marks:"2.2"},{duration:"0"},{count:"41"},{mode:"unknown"},{kind:"original-pyq"}])
    assert.throws(()=>builderConfig({...input,...change}),/Choose a valid/);
});
