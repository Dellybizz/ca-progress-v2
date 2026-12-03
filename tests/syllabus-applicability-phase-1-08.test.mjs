import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { createApplicabilityService } from "../lib/academic/applicability/service.mjs";
import { example } from "./fixtures/phase-1-06/questions.mjs";
import { baseRevision,paperId,past,target,later,evidence,staff,questionWithAnswer } from "./fixtures/phase-1-08/applicability.mjs";

function fixture(t) {
  const sql=new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec("PRAGMA foreign_keys=ON");
  for (const id of ["0001_phase2_platform","0002_phase2_billing_mentor_catalog","0099_curated_resource_library",
    "0100_question_bank","0101_test_centre","0102_centre_self_evaluation","0105_centre_revision","0106_centre_live_mocks","0107_curated_archive_controls","0108_resource_ai_usage",
    "0109_academic_repository_foundation","0110_document_repository","0111_ingestion_review","0112_universal_question_bank","0117_answer_repository",
    "0114_question_intelligence","0115_syllabus_applicability"]) {
    sql.exec(readFileSync(new URL(`../d1/migrations/${id}.sql`,import.meta.url),"utf8"));
  }
  for (const {sql:statement,params} of taxonomySeed()) sql.prepare(statement).run(...params);
  const db={
    prepare(statement) {
      const query=sql.prepare(statement);
      return {bind(...args){return {
        first:()=>query.get(...args)??null,all:()=>({results:query.all(...args)}),run:()=>({meta:query.run(...args)}),
      };}};
    },
    async batch(statements) {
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
  return {sql,bank:createQuestionBank({db}),service:createApplicabilityService({db})};
}

const pinAttempt=(service,attemptId,taxonomyRevisionId=baseRevision,expectedGeneration=0)=>
  service.pinAttempt(staff,{attemptId,taxonomyRevisionId,expectedGeneration,notes:"Fixture attempt syllabus reviewed"});
const decide=(service,pin,attemptId,status,answerId=null,expectedGeneration=1)=>
  service.decide(staff,pin,{attemptId,status,answerId,expectedGeneration,evidenceUrl:evidence,notes:"Fixture academic decision"});

test("pins per-attempt syllabuses, fails closed when scope changes, and keeps all reviewed decisions",async t=>{
  const {sql,bank,service}=fixture(t);
  const input=example("practical");
  const question=await questionWithAnswer(bank,{input});
  assert.equal((await service.evaluate(question,target)).status,"pending");
  await pinAttempt(service,past);
  await pinAttempt(service,target);
  await decide(service,question,past,"historical_only");
  await decide(service,question,target,"applicable",question.answerId);
  assert.equal((await service.evaluate(question,past)).status,"historical_only");
  assert.equal((await service.evaluate(question,target)).status,"applicable");
  assert.equal((await service.evaluate(question,later)).status,"pending");
  assert.deepEqual((await service.selectCurrent(target)).map(row=>row.answerId),[question.answerId]);
  assert.deepEqual(await service.selectCurrent(past),[]);
  const different=await questionWithAnswer(bank);
  await assert.rejects(decide(service,question,target,"applicable",different.answerId),/needs applicable review/);
  await assert.rejects(pinAttempt(service,target),/changed/);

  const id="fixture-without-chapter";
  await service.cloneSyllabus(staff,{id,baseRevisionId:baseRevision,sourceUrl:evidence,removeNodeIds:[input.chapterId]});
  await assert.rejects(pinAttempt(service,target,id,1),/published/);
  await service.reviseDraftNode(staff,{revisionId:id,nodeId:"fixture-new-chapter",kind:"chapter",
    parentId:paperId+".m1",label:"Fixture new chapter",ordinal:99,sourceUrl:evidence});
  await service.publishSyllabus(staff,id,"Reviewed draft syllabus");
  await assert.rejects(service.reviseDraftNode(staff,{revisionId:id,nodeId:"fixture-new-chapter",kind:"chapter",
    parentId:paperId+".m1",label:"Attempted overwrite",ordinal:99,sourceUrl:evidence}),/Draft/);
  assert.equal(await pinAttempt(service,target,id,1),2);
  assert.equal((await service.evaluate(question,target)).status,"outside_syllabus");
  assert.deepEqual(await service.selectCurrent(target),[]);
  assert.equal((await service.evaluate(question,past)).status,"historical_only");
  await assert.rejects(decide(service,question,target,"applicable",question.answerId,1),/changed/);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM cp_applicability_decisions").get().n,2);
  assert.throws(()=>sql.exec("DELETE FROM cp_attempt_syllabus_pins"),/immutable/);
});

test("blocks approved amendment scope before detection and requires a reviewed replacement before selection",async t=>{
  const {sql,bank,service}=fixture(t);
  const input=example("practical");
  const original=await questionWithAnswer(bank,{input});
  await pinAttempt(service,past);
  await pinAttempt(service,target);
  await decide(service,original,past,"applicable",original.answerId);
  await decide(service,original,target,"applicable",original.answerId);

  const id=await service.registerAmendment(staff,{taxonomyRevisionId:baseRevision,paperId,scopeNodeIds:[input.chapterId],
    attemptIds:[target],provision:"Fixture Standard 10",title:"Fixture revision",officialUrl:evidence,effectiveDate:"2026-04-01"});
  await assert.rejects(service.reviewAmendment(staff,id,"approved",""),/review/);
  assert.equal((await service.evaluate(original,target)).status,"applicable");
  await service.reviewAmendment(staff,id,"approved","Verified target attempt");
  assert.equal((await service.amendment(staff,id)).attempts[0].attempt_id,target);
  assert.equal((await service.evaluate(original,target)).status,"amendment_required");
  assert.equal((await service.evaluate(original,past)).status,"applicable");
  assert.deepEqual(await service.selectCurrent(target),[]);
  await service.detectAffected(staff,id);
  await service.detectAffected(staff,id);
  const [candidate]=await service.queue(staff,{amendmentId:id});
  assert.equal(candidate.question_id,original.id);
  assert.deepEqual(JSON.parse(candidate.answer_ids_json),[original.answerId]);
  await service.reviewCandidate(staff,id,original,"affected","Original answer relies on amended standard");
  assert.deepEqual(await service.queue(staff,{amendmentId:id}),[]);

  const updated=await questionWithAnswer(bank,{input:{...input,id:original.id,expectedRevision:1},answer:"Updated worked answer."});
  await assert.rejects(decide(service,updated,target,"applicable",updated.answerId),/still needs/);
  await service.linkReplacement(staff,{amendmentId:id,original,updated,notes:"Updated answer and question independently verified"});
  await decide(service,updated,target,"applicable",updated.answerId);
  assert.deepEqual((await service.selectCurrent(target)).map(item=>[item.revision,item.answerId]),[[2,updated.answerId]]);
  assert.deepEqual((await service.selectCurrent(past)).map(item=>[item.revision,item.answerId]),[[1,original.answerId]]);
  assert.equal((await bank.getAnswerForReview(staff,original.answerId)).blocks[0].text,"Original worked answer.");
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("historical mode uses original pagination, marks, and an explicitly pinned answer instead of the latest answer",async t=>{
  const {sql,bank,service}=fixture(t);
  const input=example("practical");
  const question=await questionWithAnswer(bank,{input});
  await pinAttempt(service,past);
  await decide(service,question,past,"historical_only");
  sql.prepare(`INSERT INTO cp_source_documents(id,identity_key,taxonomy_revision_id,paper_node_id,scheme_node_id,attempt_id,
      source_type,requires_attempt,supports_series,original_designation,original_paper_label,series_status,rights_state,document_kind)
      VALUES('paper','fixture',?,?,'intermediate.new-scheme',?,'PYQ',1,0,'Fixture sitting','Paper 1','not-stated','authorized','question-paper')`)
    .run(baseRevision,paperId,past);
  sql.prepare(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count)
      VALUES('file','paper',1,'original',?,'original fixture',12,3)`).run("b".repeat(64));
  const id=await bank.addOccurrence(staff,question.id,question.revision,{fileId:"file",candidate:input,originalNumber:"8(b)",
    occurrenceKey:"8(b)",page:2,printedPageLabel:"02",marksHalf:4,evidence:"Compared exact source"});
  assert.equal((await service.historicalPaper("file")).questions[0].answerId,null);
  await service.pinHistoricalAnswer(staff,id,question.answerId,"Pinned original answer");
  sql.exec(`INSERT INTO app_users(user_id) VALUES('historical-student');
    INSERT INTO cp_test_templates VALUES('template',1,'Historical fixture',30,'{}');
    INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at)
    VALUES('frozen','Historical fixture','intermediate','mock',30,'[]','fixture','v1');
    INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES('frozen','template',1);`);
  sql.prepare("INSERT INTO cp_test_paper_items VALUES('frozen','item',1,?,?,?,4)").run(question.id,question.revision,question.answerId);
  sql.exec(`UPDATE cp_test_papers SET state='frozen' WHERE test_id='frozen';
    INSERT INTO centre_attempts(id,user_id,test_id,deadline,submitted_at) VALUES('old-attempt','historical-student','frozen',999,1);
    INSERT INTO cp_test_results(attempt_id,user_id,test_id,awarded_half,available_half,state,released_at_ms)
      VALUES('old-attempt','historical-student','frozen',4,4,'released',2);`);
  const newer=await bank.saveAnswer(staff,question.id,question.revision,{origin:"ca-progress",blocks:[{type:"final-answer",text:"Later answer"}]});
  await bank.publishAnswer(staff,newer,"Reviewed later working");
  await decide(service,question,past,"pending");
  assert.equal((await service.evaluate(question,past)).status,"pending");
  assert.equal((await bank.getReleasedTestAnswer({id:"historical-student"},"old-attempt","item")).id,question.answerId);
  assert.equal(sql.prepare("SELECT awarded_half FROM cp_test_results WHERE attempt_id='old-attempt'").get().awarded_half,4);
  const history=await service.historicalPaper("file");
  assert.equal(history.originalAttemptId,past);
  assert.deepEqual(history.questions.map(({page,printedPageLabel,originalNumber,originalMarksHalf,answerId,applicabilityAtOriginalAttempt})=>
    [page,printedPageLabel,originalNumber,originalMarksHalf,answerId,applicabilityAtOriginalAttempt]),
  [[2,"02","8(b)",4,question.answerId,"historical_only"]]);
  assert.throws(()=>sql.exec("UPDATE cp_historical_answer_pins SET answer_id='new'"),/immutable/);
  assert.equal(await service.historicalPaper("unknown"),null);
});
