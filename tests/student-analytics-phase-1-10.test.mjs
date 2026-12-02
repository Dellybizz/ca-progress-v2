import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { createStudentAnalytics } from "../lib/academic/student-data/service.mjs";
import { example } from "./fixtures/phase-1-06/questions.mjs";

const author={id:"reviewer",capabilities:["academic.edit","academic.publish"]};
const student={id:"learner"};
const evaluator={id:"learner",serviceCapabilities:["analytics.evaluate","analytics.clock","analytics.rules"]};
const other={id:"other"};
const start=Date.parse("2026-01-01T00:00:00Z");
const day=86_400_000;

async function fixture(t) {
 const sql=new DatabaseSync(":memory:");
 t.after(()=>sql.close());
 sql.exec("PRAGMA foreign_keys=ON");
 for(const id of ["0001_phase2_platform","0002_phase2_billing_mentor_catalog","0099_curated_resource_library",
  "0100_question_bank","0101_test_centre","0105_centre_revision","0107_curated_archive_controls","0108_resource_ai_usage",
  "0109_academic_repository_foundation","0110_document_repository","0111_ingestion_review","0112_universal_question_bank","0117_answer_repository",
  "0114_question_intelligence","0115_syllabus_applicability","0116_student_activity"]) {
  sql.exec(readFileSync(new URL(`../d1/migrations/${id}.sql`,import.meta.url),"utf8"));
 }
 for(const {sql:statement,params} of taxonomySeed()) sql.prepare(statement).run(...params);
 sql.exec("INSERT INTO app_users(user_id) VALUES('learner'),('other'); INSERT INTO cp_practice_sessions(id,user_id,state) VALUES('practice','learner','active'),('other-practice','other','active');");
 const db={
  prepare(statement){
   const prepared=sql.prepare(statement);
   return {bind(...params){return {first:()=>prepared.get(...params)??null,all:()=>({results:prepared.all(...params)}),
    run:()=>({meta:prepared.run(...params)})};}};
  },
  async batch(statements){
   sql.exec("BEGIN");
   try {
    const results=statements.map(statement=>statement.run());
    sql.exec("COMMIT");
    return results;
   } catch(error) {
    sql.exec("ROLLBACK");
    throw error;
   }
  },
 };
 const bank=createQuestionBank({db});
 const q=await bank.saveQuestion(author,example("mcq"));
 await bank.publishQuestion(author,q.id,q.revision,"Fixture review");
 const answer=await bank.saveAnswer(author,q.id,q.revision,{origin:"ca-progress",keys:[{partKey:"root",optionKey:"b"}]});
 await bank.publishAnswer(author,answer,"Fixture answer review");
 sql.prepare("INSERT INTO cp_practice_session_items VALUES('item','practice','learner',1,?,1)").run(q.id);
 sql.prepare("INSERT INTO cp_practice_session_items VALUES('other-item','other-practice','other',1,?,1)").run(q.id);
 let clock=start+60_000;
 return {sql,q,answer,service:createStudentAnalytics({db,now:()=>clock}),setClock:value=>{clock=value;}};
}
function request(kind,requestKey,fields={}) {
 return {kind,requestKey,mode:"practice",sessionId:"practice",itemKey:"item",...fields};
}
function accepted(sql,id,kind="response",value='"b"',offset=0) {
 sql.prepare(`INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind,response_json,created_at)
   VALUES(?,'item','learner',?,?,?,?)`).run(id,id,kind,value,new Date(start+offset).toISOString().slice(0,19).replace("T"," "));
}
const grades={method:"objective_key",confidence:"verified",possibleHalf:4};

test("owned canonical submissions and evaluations deduplicate, while reveal and views are not attempts",async t=>{
 const {sql,service}=await fixture(t);
 await assert.rejects(service.record(other,request("view","foreign")),/Owned session/);
 await service.record(student,request("view","view"));
 assert.equal((await service.readActivity(student)).questions[0].status,"unattempted");
 assert.equal((await service.readActivity(student)).practice.mcqAccuracy,null);
 accepted(sql,"blank","response",'""');
 await assert.rejects(service.record(student,request("submission","blank",{referenceId:"blank"})),/Empty/);
 accepted(sql,"first");
 const submission=await service.record(student,request("submission","first",{referenceId:"first"}));
 const retry=await service.record(student,request("submission","fresh-request",{referenceId:"first"}));
 assert.deepEqual(retry,{eventId:submission.eventId,replayed:true});
 assert.equal((await service.readActivity(student)).practice.unevaluated,1);
 await assert.rejects(service.record(student,request("evaluation","grade",{submissionEventId:submission.eventId,...grades,outcome:"incorrect",awardedHalf:0})),/Trusted/);
 const grade=await service.record(evaluator,request("evaluation","grade",{submissionEventId:submission.eventId,...grades,outcome:"incorrect",awardedHalf:0}));
 accepted(sql,"reveal","reveal",null,1_000);
 await service.record(student,request("reveal","reveal",{referenceId:"reveal"}));
 assert.equal((await service.readActivity(student)).practice.totalAttempts,1);
 accepted(sql,"second","response",'"b"',2_000);
 const attempt=await service.record(student,request("submission","second",{referenceId:"second"}));
 await service.record(evaluator,request("evaluation","grade-2",{submissionEventId:attempt.eventId,...grades,outcome:"correct",awardedHalf:4}));
 const summary=await service.readActivity(student);
 assert.equal(summary.practice.uniqueQuestionsAttempted,1);
 assert.equal(summary.practice.totalAttempts,2);
 assert.equal(summary.practice.mcqAccuracy,0);
 assert.equal(summary.practice.allEvaluatedMcqAccuracy,0.5);
 assert.equal(summary.practice.firstAttemptAccuracy,0);
 assert.equal(summary.practice.repeatedAttemptAccuracy,null);
 assert.equal(summary.practice.assisted,1);
 assert.equal((await service.readActivity(other)).totalAttempts,0);
 await assert.rejects(service.voidEvent(other,grade.eventId,"student_request"),/Owned/);
 await service.voidEvent(student,grade.eventId,"incorrect_event");
 assert.equal((await service.readActivity(student)).practice.mcqAccuracy,null);
 await service.record(evaluator,request("evaluation","corrected",{submissionEventId:submission.eventId,
  correctionOf:grade.eventId,...grades,outcome:"correct",awardedHalf:4}));
 assert.equal((await service.readActivity(student)).practice.mcqAccuracy,1);
 await service.deleteAnalytics(student);
 assert.equal((await service.readActivity(student)).totalAttempts,0);
 assert.equal(sql.prepare("SELECT count(*) AS n FROM cp_question_attempts").get().n,4);
});

test("versioned due dates, independent confidence and bounded non-overlapping timing",async t=>{
 const {service,setClock,q}=await fixture(t);
 for(let n=0;n<4;n++) {
  // Fixture timestamps represent accepted answers on four successive days.
  const offset=n*day;
  setClock(start+offset+60_000);
  const acceptedEvent=await service.record(student,request("view","practice-view-"+n));
  assert.ok(acceptedEvent.eventId);
 }
 await service.registerRevisionRule(evaluator,2,{intervalDays:[2,4,8,16],masteredAfter:4});
 assert.equal((await service.readActivity(student,{ruleRevision:2,currentPins:{[q.id]:2}})).questions.length,0);
});

test("persists a replayable revision schedule and keeps released test marks separate",async t=>{
 const {sql,service,setClock,q,answer}=await fixture(t);
 for(let n=0;n<4;n++) {
  const offset=n*day;
  setClock(start+offset+60_000);
  accepted(sql,"accepted-"+n,"response",'"b"',offset);
  const a=await service.record(student,request("submission","response-"+n,{referenceId:"accepted-"+n}));
  await service.record(evaluator,request("evaluation","evaluate-"+n,{submissionEventId:a.eventId,...grades,outcome:"correct",awardedHalf:4}));
 }
 await service.record(student,request("confidence","confidence",{rating:2}));
 const snapshot=await service.readActivity(student);
 assert.equal(snapshot.questions[0].status,"mastered");
 assert.equal(snapshot.questions[0].intervalDays,14);
 assert.equal(snapshot.questions[0].consecutiveCorrect,4);
 assert.equal(snapshot.questions[0].confidence,2);
 assert.equal(snapshot.questions[0].history.length,4);
 assert.equal((await service.refreshRevisionSchedule(student))[0].due_at_ms,start+17*day);
 setClock(start+17*day);
 assert.equal((await service.due(student))[0].status,"needs_revision");
 await service.record(student,request("revision_completed","done"));
 assert.deepEqual(await service.due(student),[]);
 setClock(start+17*day+60_000);
 await service.record(evaluator,request("time_sample","sample-1",{referenceId:"timer-1",activeMs:10_000,idleMs:5_000}));
 await service.record(evaluator,request("time_sample","sample-2",{referenceId:"timer-2",activeMs:8_000,idleMs:7_000}));
 assert.deepEqual((await service.readActivity(student)).practice.activeMs,10_000);

 sql.exec(`INSERT INTO cp_test_templates VALUES ('template',1,'Fixture exam',30,'{}');
  INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at) VALUES ('exam','Fixture','intermediate','mock',30,'[]','fixture','v1');
  INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES ('exam','template',1);`);
 sql.prepare("INSERT INTO cp_test_paper_items VALUES ('exam','exam-item',1,?,1,?,4)").run(q.id,answer);
 sql.exec(`UPDATE cp_test_papers SET state='frozen' WHERE test_id='exam';
  INSERT INTO centre_attempts(id,user_id,test_id,deadline) VALUES ('attempt','learner','exam',9999999999999);
  INSERT INTO cp_test_responses(attempt_id,user_id,test_id,item_key,response_json) VALUES ('attempt','learner','exam','exam-item','"b"');`);
 const testEvent={mode:"test",sessionId:"attempt",itemKey:"exam-item"};
 await assert.rejects(service.record(student,request("submission","before-close",testEvent)),/must be submitted/);
 sql.prepare("UPDATE centre_attempts SET submitted_at=? WHERE id='attempt'").run(start+17*day+59_999);
 await service.record(student,request("test_submitted","closed",testEvent));
 const tested=await service.record(student,request("submission","test-response",testEvent));
 await service.record(evaluator,request("evaluation","test-graded",{...testEvent,submissionEventId:tested.eventId,...grades,outcome:"incorrect",awardedHalf:-1}));
 sql.exec(`INSERT INTO cp_test_results(attempt_id,user_id,test_id,awarded_half,available_half,state,released_at_ms)
  VALUES ('attempt','learner','exam',0,4,'released',2);`);
 const totals=await service.readActivity(student);
 assert.equal(totals.test.totalAttempts,1);
 assert.equal(totals.test.objective.awardedHalf,-1);
 assert.equal(totals.results[0].awardedHalf,0);
 assert.equal(totals.practice.totalAttempts,4);
 assert.equal(totals.uniqueQuestionsAttempted,1);
 assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});
