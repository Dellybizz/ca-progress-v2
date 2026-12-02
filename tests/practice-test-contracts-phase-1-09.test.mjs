import assert from "node:assert/strict";
import { test } from "node:test";
import { applyPractice,beginPractice,choosePracticeItems,practiceTime } from "../lib/academic/assessment/practice.mjs";
import { applyTest,createAttempt,genericAnswerAllowed,questionOnlyManifest,testAnswerAllowed } from "../lib/academic/assessment/test-session.mjs";
import { scoreFrozenPaper,validateManifest } from "../lib/academic/assessment/scoring.mjs";
import { TEST_TEMPLATES,validateTemplate } from "../lib/academic/assessment/templates.mjs";
import { learner,paper,practiceItems,startedAt } from "./fixtures/phase-1-09/assessment.mjs";

function practice(session,type,data={},context={}) {
  return applyPractice(session,{type,expectedRevision:session.revision,requestKey:type+session.revision,...data},
    {...learner,now:session.lastEventAt+10,...context});
}
function examination(attempt,type,data={},context={}) {
  return applyTest(attempt,{type,expectedRevision:attempt.revision,requestKey:type+attempt.revision,
    deviceGeneration:attempt.deviceGeneration,...data},{...learner,now:attempt.lastEventAt+10,...context});
}
function ready(manifest=paper,options={}) {
  const attempt=createAttempt({id:"attempt",userId:"learner",publication:{id:manifest.id,revision:manifest.revision},
    attemptOrdinal:1,now:1_000,...options});
  return examination(attempt,"ready").attempt;
}
function start(manifest=paper,options={}) {
  return examination(ready(manifest,options),"start",{deadline:Infinity},{manifest,now:startedAt}).attempt;
}

test("practice persists navigation, timer, optional hints, skips and resumable attempt progress",()=>{
  let session=beginPractice({id:"practice",userId:"learner",items:practiceItems,seconds:30,now:1_000});
  session=practice(session,"navigate",{direction:"next"}).session;
  assert.equal(session.cursor,1);
  session=practice(session,"navigate",{direction:"previous"}).session;
  assert.equal(session.cursor,0);
  const hint=practice(session,"hint");
  assert.deepEqual(hint.effects,[{kind:"hint",itemKey:"first",ordinal:1}]);
  session=practice(hint.session,"skip").session;
  assert.equal(session.cursor,1);
  assert.equal(session.progress.first.skipped,true);
  session=practice(session,"pause",{},{now:4_000}).session;
  assert.deepEqual(practiceTime(session,999_000),{elapsedMs:3_000,remainingMs:27_000});
  assert.throws(()=>practice(session,"response",{value:"my answer"}),/transition/);
  session=practice(session,"bookmark",{value:true}).session;
  const note=practice(session,"note",{value:"review later"});
  assert.deepEqual(note.effects,[{kind:"note",questionId:"q2",body:"review later"}]);
  session=practice(note.session,"resume",{},{now:9_000}).session;
  assert.equal(practiceTime(session,10_000).elapsedMs,4_000);
  session=practice(session,"navigate",{direction:"direct",itemKey:"first"}).session;
  assert.equal(session.cursor,0);
  session=practice(session,"complete").session;
  assert.throws(()=>practice(session,"resume"),/transition/);
  assert.throws(()=>practice(session,"note",{value:"foreign"},{userId:"other"}),/unavailable/);
});

test("practice distinguishes attempts from reveals and blocks every disclosure while a strict test is open",()=>{
  const first=beginPractice({id:"p",userId:"learner",items:practiceItems,requireAttemptBeforeReveal:true,now:100});
  assert.throws(()=>practice(first,"reveal"),/Try the question/);
  assert.throws(()=>practice(first,"response",{value:"  "}),/Non-empty/);
  const submitted=practice(first,"response",{value:"A",requestKey:"answer"});
  assert.deepEqual(submitted.effects.map(effect=>effect.kind),["response","feedback"]);
  const repeated=practice(submitted.session,"response",{value:"A",requestKey:"answer"});
  assert.equal(repeated.replayed,true);
  assert.equal(submitted.session.progress.first.responses,1);
  assert.equal(submitted.session.progress.first.preRevealResponses,1);
  assert.throws(()=>practice(submitted.session,"response",{value:"B",requestKey:"answer"}),/conflict/);
  assert.throws(()=>practice(submitted.session,"reveal",{},{activeStrictTest:true}),/locked/);
  assert.throws(()=>practice(submitted.session,"hint",{},{activeStrictTest:undefined}),/locked/);
  assert.deepEqual(practice(first,"response",{value:"A"},{activeStrictTest:true}).effects.map(effect=>effect.kind),["response"]);
  const revealed=practice(submitted.session,"reveal");
  assert.equal(revealed.session.progress.first.responses,1);
  const open=beginPractice({id:"open",userId:"learner",items:practiceItems,now:100});
  assert.equal(practice(open,"reveal").session.progress.first.responses,0);
  const draft=practice(open,"response",{itemKey:"second",value:"Working notes"}).session;
  const descriptive=practice(draft,"reveal",{itemKey:"second"}).session;
  assert.deepEqual(practice(descriptive,"self-assess",{itemKey:"second",value:70}).effects,
    [{kind:"self-assessment",itemKey:"second",percent:70}]);
});

test("selection supports filter ordering, due-first personalisation, and configurable repetition",()=>{
  const rows=[
    {id:"a",revision:1,status:"applicable",format:"mcq",mastery:10},
    {id:"b",revision:2,status:"applicable",format:"practical",mastery:80,due:true},
    {id:"a",revision:2,status:"applicable",format:"mcq",mastery:20},
    {id:"c",revision:1,status:"pending",format:"mcq",due:true},
  ];
  assert.deepEqual(choosePracticeItems(rows,{strategy:"personalised"}).map(item=>item.questionId),["b","a"]);
  assert.deepEqual(choosePracticeItems(rows,{allowRepeatInSession:true}).map(item=>item.questionId),["a","b","a"]);
});

test("strict server deadline, item CAS and device takeover preserve the latest accepted autosave",()=>{
  const initial=start();
  assert.equal(initial.deadline,startedAt+60_000);
  assert.throws(()=>examination(initial,"pause"),/transition/);
  assert.throws(()=>examination(initial,"hint"),/transition/);
  const saved=examination(initial,"save",{itemKey:"one",value:"B",expectedItemRevision:0,requestKey:"save-one"}).attempt;
  assert.throws(()=>examination(saved,"save",{itemKey:"one",value:"A",expectedItemRevision:0}),/Stale response/);
  assert.throws(()=>examination(saved,"save",{itemKey:"one",value:"A",expectedItemRevision:1,expectedRevision:0}),/Stale attempt/);
  assert.throws(()=>examination(saved,"takeover",{},{deviceSession:"other"}),/takeover/);
  const handed=examination(saved,"takeover",{},{deviceSession:"other",reauthenticated:true}).attempt;
  assert.equal(handed.deadline,initial.deadline);
  assert.throws(()=>examination(handed,"save",{itemKey:"one",value:"A",expectedItemRevision:1}),/lease/);
  assert.throws(()=>examination(handed,"save",{itemKey:"one",value:"A",expectedItemRevision:1},{userId:"other"}),/unavailable/);
  const expired=examination(handed,"save",{itemKey:"one",value:"A",expectedItemRevision:1,expectedRevision:0},
    {now:initial.deadline});
  assert.equal(expired.attempt.state,"expired");
  assert.equal(expired.attempt.submittedAt,initial.deadline);
  assert.equal(expired.attempt.responses.one.value,"B");
  assert.deepEqual(expired.effects,[{kind:"enqueue-evaluation",attemptId:initial.id}]);
  assert.deepEqual(examination(expired.attempt,"submit").effects,[]);
  assert.throws(()=>examination(initial,"expire",{},{system:true}),/not expired/);
  const projection=questionOnlyManifest(initial);
  assert.equal(projection.items[0].questionRevision,5);
  assert.doesNotMatch(JSON.stringify(projection),/answerId|correctOption|rubric/);
});

test("retakes, scheduled common cutoffs, and official source instructions are validated",()=>{
  assert.equal(TEST_TEMPLATES.length,9);
  assert.deepEqual(TEST_TEMPLATES.filter(template=>template.marksHalf).map(template=>[template.marksHalf,template.durationMinutes]),
    [[20,15],[50,45],[100,90],[200,180]]);
  assert.throws(()=>start(paper,{attemptOrdinal:2,previousClosedAt:1_200}),/Retake/);
  const scheduled={...paper,template:{...paper.template,kind:"scheduled-mock",window:{opensAt:1_500,closesAt:3_500}}};
  assert.equal(start(scheduled).deadline,3_500);
  assert.throws(()=>examination(ready(scheduled),"start",{},{manifest:scheduled,now:3_500}),/window/);
  assert.throws(()=>examination(ready(),"start",{},{manifest:{...paper,frozen:false},now:startedAt}),/Frozen/);
  assert.throws(()=>validateTemplate({...paper.template,kind:"original-pyq"}),/instructions/);
  assert.equal(validateTemplate({...paper.template,kind:"original-pyq",source:{fileId:"original",sourceType:"PYQ",
    instructions:"Fixture only. Answer exactly one of Q2 and Q3.",originalAttemptId:"fixture",approved:true}}).source.fileId,"original");
  assert.throws(()=>validateTemplate({...paper.template,kind:"rtp-mtp",source:{fileId:"original",sourceType:"PYQ"}}),/RTP or MTP/);
});

test("compulsory and optional marks reconcile, penalties apply only to wrong objective attempts",()=>{
  assert.equal(validateManifest(paper).availableHalf,10);
  const nested={...paper,items:paper.items.map((item,index)=>({...item,questionId:"one-root",
    questionRevision:1,answerId:"one-root-answer",partPath:["root",String(index)]}))};
  assert.equal(validateManifest(nested).availableHalf,10);
  nested.items[0].partPath=["root"];
  assert.throws(()=>validateManifest(nested),/Overlapping/);
  assert.throws(()=>validateManifest({...paper,choices:[{id:"bad",choose:1,itemKeys:["one","three"]}]}),/equally weighted/);
  const grading={one:{answerId:"a1",correctOption:"A"},two:{answerId:"a2",awardedHalf:5}};
  const responses={one:{value:"B"},two:{value:"Working"},three:{value:"Outside declared choices"}};
  const result=scoreFrozenPaper(paper,{responses,grading,selections:{choice:["two"]}});
  assert.equal(result.availableHalf,10);
  assert.equal(result.awardedHalf,3);
  assert.deepEqual(result.lines.map(line=>line.itemKey),["one","two"]);
  assert.equal(scoreFrozenPaper(paper,{responses:{one:{value:"B"}},grading,selections:{}}).awardedHalf,0);
  assert.equal(scoreFrozenPaper(paper,{responses:{},grading:{},selections:{}}).rawHalf,0);
  assert.throws(()=>scoreFrozenPaper(paper,{responses,grading,selections:{choice:["two","three"]}}),/choices/);
  assert.throws(()=>scoreFrozenPaper(paper,{responses,grading:{one:{answerId:"new",correctOption:"A"}},selections:{}}),/pinned/);
});

test("evaluation and released answers remain owner-scoped, policy-gated, and idempotent",()=>{
  const scheduled={...paper,template:{...paper.template,release:{mode:"scheduled",resultAt:3_000,answers:"scheduled",answersAt:4_000}}};
  let attempt=start(scheduled);
  assert.equal(genericAnswerAllowed({userId:"learner",activeStrictTest:true}),false);
  assert.equal(genericAnswerAllowed({userId:"learner"}),false);
  assert.equal(testAnswerAllowed(attempt,{...learner,now:2_050,expectedAnswerId:"a1"}),false);
  assert.throws(()=>examination(attempt,"evaluate"),/Staff/);
  const submitted=examination(attempt,"submit",{requestKey:"final"});
  assert.deepEqual(submitted.effects,[{kind:"enqueue-evaluation",attemptId:"attempt"}]);
  assert.equal(examination(submitted.attempt,"submit",{requestKey:"final"}).replayed,true);
  attempt=examination(submitted.attempt,"evaluate",{},{system:true}).attempt;
  const draft=examination(attempt,"finish-evaluation",{},{system:true});
  assert.equal(draft.effects[0].kind,"upsert-draft-result");
  assert.throws(()=>examination(draft.attempt,"release",{},{system:true}),/policy/);
  attempt=examination(draft.attempt,"release",{},{system:true,now:3_500}).attempt;
  assert.equal(testAnswerAllowed(attempt,{...learner,now:3_500,expectedAnswerId:"a1"}),false);
  assert.equal(testAnswerAllowed(attempt,{...learner,now:4_000,expectedAnswerId:"a1"}),true);
  for(const options of [{activeStrictTest:true},{activeStrictTest:undefined},{userId:"other"},{expectedAnswerId:"unrelated"}]){
    assert.equal(testAnswerAllowed(attempt,{...learner,now:4_000,expectedAnswerId:"a1",...options}),false);
  }
  assert.throws(()=>examination(attempt,"invalidate",{},{staff:true,reason:"Too late"}),/transition/);
  const cancelled=examination(ready(),"cancel",{},{staff:true,reason:"Fixture schedule cancelled"}).attempt;
  assert.equal(cancelled.state,"cancelled");
  const invalidated=examination(start(),"invalidate",{},{staff:true,reason:"Fixture evidence"}).attempt;
  assert.equal(invalidated.state,"invalidated");
});
