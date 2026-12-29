import assert from "node:assert/strict";
import test from "node:test";
import { groupWorkspaceRows } from "../lib/progress/group-workspace-rows.mjs";

test("progress grouping preserves subject, section and row order and keeps the original row records", () => {
  const rows = [
    {id:"a",subjectId:"tax",subjectTitle:"Taxation",sectionKey:"GST"},
    {id:"b",subjectId:"law",subjectTitle:"Law",sectionKey:null},
    {id:"c",subjectId:"tax",subjectTitle:"Taxation",sectionKey:"Income tax"},
    {id:"d",subjectId:"tax",subjectTitle:"Taxation",sectionKey:"GST"},
    {id:"e",subjectId:"law",subjectTitle:"Law",sectionKey:null},
  ];
  assert.deepEqual(groupWorkspaceRows(rows, (_title,key) => key), [
    {title:"Taxation",sections:[{title:"GST",chapters:[rows[0],rows[3]]},{title:"Income tax",chapters:[rows[2]]}]},
    {title:"Law",sections:[{title:null,chapters:[rows[1],rows[4]]}]},
  ]);
  assert.strictEqual(groupWorkspaceRows(rows, (_title,key) => key)[0].sections[0].chapters[1], rows[3]);
  assert.deepEqual(groupWorkspaceRows([], () => assert.fail("No section lookup expected")), []);
});

test("progress section lookup work grows once per visible chapter", () => {
  const rows=Array.from({length:94}, (_,index)=>({id:String(index),subjectId:"law",subjectTitle:"Law",sectionKey:index<40?"Part I":"Part II"}));
  let resolutions=0;
  const groups=groupWorkspaceRows(rows, (_title,key) => { resolutions++; return key; });
  assert.equal(resolutions,94);
  assert.deepEqual(groups[0].sections.map(section=>section.chapters.length),[40,54]);
});
