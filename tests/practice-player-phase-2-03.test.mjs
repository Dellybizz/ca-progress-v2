import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { createPracticeBank } from "../lib/academic/practice-bank/service.mjs";
import { createPracticePlayer, gradeObjective } from "../lib/academic/practice-player/service.mjs";
import { readWorkspace } from "../lib/academic/practice-player/workspace-data.mjs";
import { createStudentAnalytics } from "../lib/academic/student-data/service.mjs";
import { createApplicabilityService } from "../lib/academic/applicability/service.mjs";
import { parseFilters } from "../lib/academic/practice-bank/filters.mjs";
import { example } from "./fixtures/phase-1-06/questions.mjs";

const staff={ id:"staff",capabilities:["academic.read","academic.edit","academic.publish"] };
const scope="intermediate.new-scheme:";
function setup(t) {
  const sql=new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec("PRAGMA foreign_keys=ON");
  for(const id of ["0001_phase2_platform","0002_phase2_billing_mentor_catalog","0095_resource_workspace","0096_resource_workspace_lifecycle","0097_resource_transfers_previews","0099_curated_resource_library",
    "0100_question_bank","0101_test_centre","0102_centre_self_evaluation","0105_centre_revision","0106_centre_live_mocks","0107_curated_archive_controls","0108_resource_ai_usage",
    "0109_academic_repository_foundation","0110_document_repository","0111_ingestion_review","0112_universal_question_bank","0117_answer_repository","0114_question_intelligence","0115_syllabus_applicability","0116_student_activity","0118_practice_selection","0119_practice_player","0120_practice_self_assessment","0121_practice_mistake_evidence"]) {
    sql.exec(readFileSync(new URL(`../d1/migrations/${id}.sql`,import.meta.url),"utf8"));
  }
  for(const {sql:statement,params} of taxonomySeed()) sql.prepare(statement).run(...params);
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
  return {sql,db,bank:createQuestionBank({db})};
}

function original(sql,id,type,attempt,series=null,kind="question-paper") {
  sql.prepare(`INSERT INTO cp_source_documents(id,identity_key,taxonomy_revision_id,paper_node_id,scheme_node_id,
    attempt_id,source_type,requires_attempt,supports_series,original_designation,original_paper_label,series_status,series_number,rights_state,document_kind)
    SELECT ?,?,'intermediate.new-scheme.bos-2026-05.r1','intermediate.new-scheme.p1','intermediate.new-scheme',?,
    code,requires_attempt,supports_series,'Fixture','Paper 1',?,?,'authorized',?
    FROM cp_source_types WHERE code=?`).run(id,id,scope+attempt,series ? "verified" : "not-stated",series,kind,type);
  sql.prepare(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count)
    VALUES(?,?,1,'original',?,'fixture',12,1)`).run(id+"-file",id,"a".repeat(64));
  sql.prepare(`INSERT INTO cp_document_repository_state(document_id,stage,current_original_id,actor_id,evidence)
    VALUES(?,'verified',?,'fixture','Whole paper reconciled')`).run(id,id+"-file");
}



test("the owned player handles all pinned formats and separates writing, completion, objective grading and reveal",async t=>{
  const {sql,db,bank}=setup(t);
  sql.exec("INSERT INTO app_users(user_id) VALUES ('alice'),('bob')");
  let clock=Date.parse("2026-08-01T12:00:00Z");
  const player=createPracticePlayer({db,now:()=>clock});
  const catalogue=createPracticeBank({db});
  const analytics=createStudentAnalytics({db,now:()=>clock});
  const scenario=await bank.saveScenario(staff,{content:[{type:"paragraph",text:"Scenario: Equipment invoice."}]});
  const published=new Map();
  for(const format of ["mcq","case-mcq","true-false","descriptive","practical","legal-case","multi-part","table"]){
    const definition=example(format,scenario);
    const pin=await bank.saveQuestion(staff,definition);
    await bank.publishQuestion(staff,pin.id,pin.revision,"Fixture questions checked");
    published.set(format,{pin,definition});
  }
  const mcq=published.get("mcq");
  original(sql,"exam","PYQ","2026-05");
  const occurrence=await bank.addOccurrence(staff,mcq.pin.id,mcq.pin.revision,{
    candidate:mcq.definition,fileId:"exam-file",originalNumber:"4(a)",occurrenceKey:"4(a)",page:1,marksHalf:4,evidence:"Fixture original",
  });
  const answer=await bank.saveAnswer(staff,mcq.pin.id,mcq.pin.revision,{origin:"ca-progress",
    keys:[{partKey:"root",optionKey:"a"}],blocks:[{type:"paragraph",text:"REVIEWED_KEY_146"}]});
  await bank.publishAnswer(staff,answer,"Fixture answer checked");
  const sessionId=await catalogue.createSession("alice",parseFilters({}),10,crypto.randomUUID());
  assert.ok(sessionId);
  assert.equal(await player.read("bob",sessionId),null);
  const saved=(await catalogue.session("alice",sessionId)).questions;
  const ordinal=format=>saved.find(item=>item.id===published.get(format).pin.id).ordinal;
  for(const format of published.keys()){
    const view=await player.read("alice",sessionId,ordinal(format));
    assert.equal(view.question.id,published.get(format).pin.id);
    assert.equal(view.question.parts[0].format,format);
    assert.doesNotMatch(JSON.stringify(view),/REVIEWED_KEY_146|optionKey/);
  }
  const at=ordinal("mcq");
  const written=ordinal("descriptive");
  const act=(position,action,input={})=>player.command("alice",sessionId,position,{action,requestKey:crypto.randomUUID(),...input});
  const before=await player.read("alice",sessionId,at);
  assert.equal(before.item.occurrenceId,occurrence);
  await assert.rejects(player.command("bob",sessionId,at,{action:"done",requestKey:crypto.randomUUID()}),/unavailable/);
  await act(at,"open");
  await act(at,"open");
  assert.equal(sql.prepare("SELECT count(*) AS n FROM cp_student_activity WHERE user_id='alice' AND item_key=? AND kind='view'").get(before.item.id).n,1);
  assert.equal((await player.read("alice",sessionId)).item.ordinal,at);
  await act(written,"open");
  await act(written,"skip");
  assert.equal((await player.read("alice",sessionId,written)).item.skipped,1);
  await act(written,"done");
  const done=await player.read("alice",sessionId,written);
  assert.equal(done.item.done,1);
  assert.equal(done.item.submitted,0);
  assert.equal(done.item.skipped,0);
  assert.equal((await analytics.readActivity({id:"alice"})).practice.evaluated,0);
  assert.deepEqual(await act(written,"reveal"),{solutionStatus:"unavailable"});
  assert.equal((await player.read("alice",sessionId,written)).item.revealed,0);

  await act(at,"select",{part:"root",option:"a"});
  assert.deepEqual((await player.read("alice",sessionId,at)).item.selections,{root:"a"});
  assert.equal((await analytics.readActivity({id:"alice"})).practice.totalAttempts,0);
  await act(at,"submit");
  await act(at,"submit");
  const stats=(await analytics.readActivity({id:"alice"})).practice;
  assert.equal(stats.totalAttempts,1);
  assert.equal(stats.mcqAccuracy,1);
  const item=(await player.read("alice",sessionId,at)).item;
  assert.equal(await bank.getPracticeAnswer({id:"alice"},item.id),null);
  sql.exec(`INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at)
    VALUES ('strict','Strict','intermediate','mock',30,'[]','staff','v1');
    INSERT INTO centre_attempts(id,user_id,test_id,deadline) VALUES ('strict-attempt','alice','strict',1);`);
  assert.deepEqual(await act(at,"reveal"),{solutionStatus:"locked"});
  assert.equal(await bank.getPracticeAnswer({id:"alice"},item.id),null);
  sql.exec("UPDATE centre_attempts SET submitted_at=1 WHERE id='strict-attempt'");
  assert.equal((await act(at,"reveal")).answer.blocks[0].text,"REVIEWED_KEY_146");
  await assert.rejects(act(at,"select",{part:"root",option:"b"}),/Invalid option/);

  await act(at,"bookmark",{active:true});
  assert.equal(sql.prepare("SELECT count(*) AS n FROM cp_question_bookmarks WHERE user_id='alice'").get().n,1);
  await act(at,"timer",{active:true});clock+=4500;await act(at,"timer",{active:false});
  assert.equal((await player.read("alice",sessionId,at)).session.elapsedMs,4500);

  const [file,pdf,foreign,shared]=Array.from({length:4},()=>crypto.randomUUID());
  const store=sql.prepare(`INSERT INTO uploaded_resources(id,owner_user_id,owner_label,title,original_filename,safe_filename,storage_bucket,
    storage_path,mime_type,extension,size_bytes,visibility,moderation_status) VALUES (?,?, 'Student', ?, ?, ?, 'fixture', ?, ?, 'bin', 10, ?, 'private')`);
  for(const [id,owner,type,visibility] of [[file,"alice","image/png","private"],[pdf,"alice","application/pdf","private"],
    [foreign,"bob","image/png","private"],[shared,"alice","image/png","shared"]]) store.run(id,owner,id,id,id,id,type,visibility);
  await assert.rejects(act(written,"attach",{resourceId:foreign}),/owned private/);
  await assert.rejects(act(written,"attach",{resourceId:shared}),/owned private/);
  await act(written,"attach",{resourceId:file});
  await act(written,"attach",{resourceId:pdf});
  await act(written,"attach",{resourceId:file});
  await act(written,"reorder",{resources:[pdf,file]});
  assert.deepEqual((await player.read("alice",sessionId,written)).attachments.map(value=>value.id),[pdf,file]);
  await act(written,"detach",{resourceId:pdf});
  assert.deepEqual((await player.read("alice",sessionId,written)).attachments.map(value=>value.id),[file]);
  assert.equal((await player.read("alice",sessionId,written)).item.done,1);
  const {readPracticeReport}=await import("../lib/academic/student-data/practice-report.mjs");
  const report=await readPracticeReport(db,"alice",{now:clock});
  assert.equal(report.totals.completed,2);
  assert.equal(report.totals.submitted,1);
  assert.equal(report.totals.evaluated,1);
  assert.equal(report.totals.handwritten,1);
  assert.equal(report.totals.first,1);
  assert.equal(report.totals.repeat,null);
  assert.equal(report.totals.activeMs,4500);
  assert.deepEqual(report.breakdown,[1,0,1]);
  const writtenView=await player.read("alice",sessionId,written);
  const noteId=crypto.randomUUID();
  sql.prepare(`INSERT INTO notes(id,user_id,owner_label,title,body_html,body_text,visibility,moderation_status)
    VALUES (?,'alice','Student','Saved reasoning','<p>Working</p>','Working','private','draft')`).run(noteId);
  sql.prepare("INSERT INTO cp_question_note_links VALUES (?,'alice',?)").run(noteId,writtenView.item.questionId);
  sql.prepare("UPDATE cp_practice_player_items SET note_id=? WHERE item_id=? AND user_id='alice'").run(noteId,writtenView.item.id);
  const work=(await readWorkspace(db,"alice","notes")).notes;
  assert.deepEqual(work.map(value=>[value.noteId,value.excerpt,value.attachments,value.sessionId]),[[noteId,"Working",1,sessionId]]);
  assert.deepEqual((await readWorkspace(db,"bob","notes")).notes,[]);
  await act(written,"timer",{active:true});
  clock+=1500;
  await act(written,"pause");
  await act(written,"pause");
  const paused=await player.read("alice",sessionId);
  assert.equal(paused.item.ordinal,written);
  assert.equal(paused.session.state,"paused");
  assert.equal(paused.session.elapsedMs,6000);
  assert.equal(paused.session.timerStartedMs,null);
  assert.equal((await readWorkspace(db,"alice","history")).sessions[0].completed,2);
  assert.deepEqual((await readWorkspace(db,"bob","history")).sessions,[]);
  await assert.rejects(act(written,"done"),/read-only/);
  await act(written,"resume");
  assert.equal((await player.read("alice",sessionId)).session.state,"active");
  assert.equal((await player.read("alice",sessionId)).item.noteId,noteId);
  await act(at,"finish");
  await act(at,"finish");
  assert.equal((await player.read("alice",sessionId,at)).session.state,"completed");
  assert.equal((await player.read("alice",sessionId,at)).item.revealed,1);
  assert.equal((await readWorkspace(db,"alice","history")).sessions[0].state,"completed");
  await assert.rejects(act(written,"done"),/read-only/);
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("partial, descriptive, or unmarked solutions never gain an invented score",()=>{
  const part={key:"q",marksHalf:4,children:[],options:[{key:"a"},{key:"b"}]};
  const answer={keys:[{partKey:"q",optionKey:"a"}]};
  assert.equal(gradeObjective({parts:[part],marksHalf:4},{q:"a"},{...answer,coverage:"partial"}),null);
  assert.equal(gradeObjective({parts:[{...part,options:[]}],marksHalf:4},{},answer),null);
  assert.equal(gradeObjective({parts:[part],marksHalf:null},{q:"a"},answer),null);
});

test("solution versions, PDF pins and private assessment respect owner and exam scope",async t=>{
  const {sql,db,bank}=setup(t);
  sql.exec("INSERT INTO app_users(user_id) VALUES ('alice'),('bob')");
  const player=createPracticePlayer({db,now:()=>Date.parse("2026-08-01T12:00:00Z")});
  const catalogue=createPracticeBank({db});
  const question=example("descriptive");
  const pin=await bank.saveQuestion(staff,question);
  await bank.publishQuestion(staff,pin.id,pin.revision,"Checked question");
  original(sql,"source","PYQ","2026-05",null,"combined");
  const occurrence=await bank.addOccurrence(staff,pin.id,pin.revision,{
    candidate:question,fileId:"source-file",originalNumber:"4",occurrenceKey:"4",page:1,marksHalf:4,evidence:"Original",
  });
  const session=await catalogue.createSession("alice",parseFilters({}),1,crypto.randomUUID());
  const action=(action,input={},owner="alice")=>player.command(owner,session,1,{action,requestKey:crypto.randomUUID(),...input});
  assert.deepEqual(await action("reveal"),{solutionStatus:"unavailable"});
  const partial=await bank.saveAnswer(staff,pin.id,pin.revision,{
    origin:"ca-progress",blocks:[{type:"working-note",text:"Verified working"}],
  },{fileId:"source-file",occurrenceId:occurrence,page:1,coverage:"partial",labels:["4"],matchEvidence:"Fixture"});
  assert.deepEqual(await action("reveal"),{solutionStatus:"unavailable"});
  await bank.publishAnswer(staff,partial,"Checked partial");
  assert.equal((await action("reveal")).answer.coverage,"partial");
  sql.exec("UPDATE cp_document_repository_state SET stage='published', approved_file_id='source-file', generation=generation+1 WHERE document_id='source'");
  const full=await bank.saveAnswer(staff,pin.id,pin.revision,{origin:"official",
    source:{fileId:"source-file",page:1,originalNumber:"4"},
    blocks:[{type:"explanation",text:"Official reviewed working"},{type:"final-answer",text:"Reviewed result"}],
    rubric:[{partKey:"root",criterion:"Reasoning",marksHalf:2}]});
  await bank.publishAnswer(staff,full,"Checked full answer");
  assert.equal(await player.answerForPdf("alice",session,1,full).then(x=>x.id),full);
  const {answer}=await action("reveal");
  assert.equal(answer.version,2);
  assert.equal(answer.origin,"official");
  assert.equal(answer.rubric[0].criterion,"Reasoning");
  assert.equal(answer.reference.page,1);
  assert.match(answer.reference.href,new RegExp(full));
  assert.equal(await player.answerForPdf("bob",session,1,full),null);
  assert.equal(await player.answerForPdf("alice",session,2,full),null);
  await assert.rejects(action("assess",{answerId:full,marksHalf:-1}),/Invalid self-assessment/);
  await assert.rejects(action("assess",{rating:"incorrect"},"bob"),/unavailable/);
  const values={answerId:full,rating:"mostly_correct",marksHalf:2,confidence:4,revisionRequested:true};
  await action("assess",values);
  await action("assess",values);
  const {item}=await player.read("alice",session,1);
  const {assessment}=await action("reveal");
  assert.deepEqual({...assessment},{rating:"mostly_correct",marksHalf:2,confidence:4});
  assert.equal(item.submitted,0);
  assert.equal(item.done,null);
  assert.equal(await bank.getPracticeAnswer({id:"alice"},item.id,full),null);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM cp_question_revision_queue WHERE user_id='alice'").get().n,1);
  assert.equal((await createStudentAnalytics({db}).readActivity({id:"alice"})).practice.evaluated,0);
  const {readPracticeReport}=await import("../lib/academic/student-data/practice-report.mjs");
  await action("assess",{...values,rating:"partially_correct"});
  await action("assess",{...values,rating:"fully_correct"});
  const report=await readPracticeReport(db,"alice");
  assert.equal(report.totals.self,1);
  assert.equal(report.totals.evaluated,0);
  assert.equal(report.totals.completed,0);
  assert.equal(report.mistakes[0].self,1);
  assert.equal(report.mistakes[0].objective,0);
  assert.equal(report.revisions.length,1);
  await action("reschedule-revision",{days:3});
  const rescheduled=(await readPracticeReport(db,"alice")).revisions[0];
  assert.equal(rescheduled.manual,true);
  assert.ok(rescheduled.dueAt>report.revisions[0].dueAt);
  await action("complete-revision",{dueAt:rescheduled.dueAt});
  const reviewed=await readPracticeReport(db,"alice");
  assert.equal(reviewed.totals.reviewed,1);
  assert.equal(reviewed.revisions.length,0);
  assert.equal((await readPracticeReport(db,"bob")).mistakes.length,0);
  sql.exec(`INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at)
    VALUES ('strict','Strict','intermediate','mock',30,'[]','staff','v1');
    INSERT INTO centre_attempts(id,user_id,test_id,deadline) VALUES ('strict-attempt','alice','strict',1);`);
  assert.deepEqual(await action("reveal"),{solutionStatus:"locked"});
  assert.equal(await player.answerForPdf("alice",session,1,full),null);
  sql.exec("UPDATE centre_attempts SET submitted_at=1 WHERE id='strict-attempt'");
  const applicability=createApplicabilityService({db});
  await applicability.pinAttempt(staff,{attemptId:scope+"2026-05",taxonomyRevisionId:"intermediate.new-scheme.bos-2026-05.r1",
    expectedGeneration:0,notes:"Checked syllabus"});
  sql.prepare("UPDATE cp_practice_sessions SET target_attempt_id=? WHERE id=?").run(scope+"2026-05",session);
  await applicability.decide(staff,pin,{attemptId:scope+"2026-05",expectedGeneration:1,
    status:"applicable",answerId:full,notes:"Current source",evidenceUrl:"https://www.icai.org/"});
  assert.equal((await action("reveal")).answer.version,2);
  await applicability.decide(staff,pin,{attemptId:scope+"2026-05",expectedGeneration:1,
    status:"historical_only",notes:"Historic source",evidenceUrl:"https://www.icai.org/"});
  assert.deepEqual(await action("reveal"),{solutionStatus:"outdated"});
  assert.equal(await player.answerForPdf("alice",session,1,full),null);
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});
