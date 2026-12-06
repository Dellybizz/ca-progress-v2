import assert from "node:assert/strict";
import test from "node:test";
import { readdir, readFile } from "node:fs/promises";
import { chooseWeightedPaper } from "../lib/academic/assessment/weighted-selection.mjs";

const targets = { PYQ:60, RTP:25, MTP:15 };
const item = (id, marksHalf, chapter, sourceType="PYQ") => ({id,marksHalf,chapter,sourceType,priorityScore:null});

test("all six submitted policies retain preview status and their sizing and source rules", async () => {
  const dir = new URL("../lib/academic/assessment/policies/",import.meta.url);
  const files = await readdir(dir);
  const seen = new Set();
  for (const file of files) {
    const policy=JSON.parse(await readFile(new URL(file,dir),"utf8"));
    seen.add(policy.paperId);
    assert.equal(policy.status,"preview");
    assert.equal(policy.modes.chapter.defaultMarks,25);
    assert.equal(policy.modes.chapter.defaultDurationMinutes,45);
    assert.deepEqual(policy.selection.sourceTargetPercentByMarks,targets);
  }
  assert.equal(seen.size,6);
});

test("seeded selection preserves exact marks and every requested chapter", () => {
  const candidates = [item("a",12,"first"),item("b",5,"second","RTP"),item("c",3,"first","MTP")];
  const choose = rows => chooseWeightedPaper(rows,[],20,["first","second"],targets,42);
  const paper = choose(candidates);
  assert.equal(paper.reduce((sum,row)=>sum+row.marksHalf,0),20);
  assert.deepEqual(new Set(paper.map(row=>row.chapter)),new Set(["first","second"]));
  assert.deepEqual(paper,choose([...candidates].reverse()));
});

test("a linked variant cannot fill an otherwise impossible paper",()=>{
  const candidates = [item("a",10,"first"),item("b",10,"second")];
  assert.deepEqual(chooseWeightedPaper(candidates,[["a","b"]],20,["first","second"],targets,42),[]);
  assert.equal(chooseWeightedPaper(candidates,[],20,["first","second"],targets,42).length,2);
});

test("a question linked to multiple chapters can cover only one chapter",()=>{
  const candidates=[item("a",10,"first"),item("a",10,"second"),item("b",10,"first")];
  assert.equal(chooseWeightedPaper(candidates,[],20,["first","second"],targets,42).length,2);
  assert.deepEqual(chooseWeightedPaper(candidates.slice(0,2),[],20,["first","second"],targets,42),[]);
});
