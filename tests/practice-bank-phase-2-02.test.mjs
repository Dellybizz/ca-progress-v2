import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { createQuestionIntelligence } from "../lib/academic/intelligence/service.mjs";
import { createApplicabilityService } from "../lib/academic/applicability/service.mjs";
import { createPracticeBank } from "../lib/academic/practice-bank/service.mjs";
import { readStudentInsights } from "../lib/academic/intelligence/student-insights.mjs";
import { parseFilters } from "../lib/academic/practice-bank/filters.mjs";
import { example } from "./fixtures/phase-1-06/questions.mjs";

const staff={ id:"staff",capabilities:["academic.read","academic.edit","academic.publish"] };
const scope="intermediate.new-scheme:";
const target=scope+"2026-09";
const topic="fixture.depreciation.topic";
function setup(t) {
  const sql=new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec("PRAGMA foreign_keys=ON");
  for(const id of ["0001_phase2_platform","0002_phase2_billing_mentor_catalog","0099_curated_resource_library",
    "0100_question_bank","0101_test_centre","0105_centre_revision","0107_curated_archive_controls","0108_resource_ai_usage",
    "0109_academic_repository_foundation","0110_document_repository","0111_ingestion_review","0112_universal_question_bank","0117_answer_repository","0114_question_intelligence","0115_syllabus_applicability","0116_student_activity","0118_practice_selection","0119_practice_player"]) {
    sql.exec(readFileSync(new URL(`../d1/migrations/${id}.sql`,import.meta.url),"utf8"));
  }
  for(const {sql:statement,params} of taxonomySeed()) {
    if (statement.startsWith("UPDATE cp_taxonomy_revisions")) {
      sql.prepare("INSERT INTO cp_taxonomy_nodes(id,kind) VALUES (?,'topic')").run(topic);
      sql.prepare(`INSERT INTO cp_taxonomy_memberships(revision_id,node_id,kind_rank,parent_id,parent_rank,label,ordinal)
        SELECT m.revision_id,n.id,n.kind_rank,m.node_id,m.kind_rank,'Fixture depreciation topic',99
        FROM cp_taxonomy_memberships m CROSS JOIN cp_taxonomy_nodes n WHERE m.revision_id=? AND m.node_id=? AND n.id=?`)
        .run(example("mcq").taxonomyRevisionId,example("mcq").chapterId,topic);
    }
    sql.prepare(statement).run(...params);
  }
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
  return {sql,db,bank:createQuestionBank({db}),service:createQuestionIntelligence({db,now:()=>new Date("2026-08-01T12:00:00Z")})};
}

function original(sql,id,type,attempt,series=null) {
  sql.prepare(`INSERT INTO cp_source_documents(id,identity_key,taxonomy_revision_id,paper_node_id,scheme_node_id,
    attempt_id,source_type,requires_attempt,supports_series,original_designation,original_paper_label,series_status,series_number,rights_state,document_kind)
    SELECT ?,?,'intermediate.new-scheme.bos-2026-05.r1','intermediate.new-scheme.p1','intermediate.new-scheme',?,
    code,requires_attempt,supports_series,'Fixture','Paper 1',?,?,'authorized','question-paper'
    FROM cp_source_types WHERE code=?`).run(id,id,scope+attempt,series ? "verified" : "not-stated",series,type);
  sql.prepare(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count)
    VALUES(?,?,1,'original',?,'fixture',12,1)`).run(id+"-file",id,"a".repeat(64));
  sql.prepare(`INSERT INTO cp_document_repository_state(document_id,stage,current_original_id,actor_id,evidence)
    VALUES(?,'verified',?,'fixture','Whole paper reconciled')`).run(id,id+"-file");
}


test("published question discovery combines filters, pins occurrences, and isolates saved sessions", async t => {
  const { sql, db, bank } = setup(t);
  sql.exec("INSERT INTO app_users(user_id) VALUES ('alice'),('bob')");
  const catalogue = createPracticeBank({db});
  assert.equal((await catalogue.search(parseFilters({}))).count, 0);
  await bank.saveQuestion(staff,{ ...example("mcq"), title: "DRAFT_ONLY_147" });
  assert.equal((await catalogue.search(parseFilters({q:"DRAFT_ONLY_147"}))).count,0);
  const published = [];
  for (let i=0;i<14;i++) {
    const definition = { ...example("mcq"), title: `Fixture depreciation ${i}`,academicLinks:i===0||i===1?[{nodeId:topic,primary:true}]:[] };
    const pin = await bank.saveQuestion(staff,definition);
    await bank.publishQuestion(staff,pin.id,pin.revision,"Fixture checked");
    published.push({ pin, definition });
  }
  const { pin, definition } = published[0];
  const other = published[1].pin;
  original(sql,"exam","PYQ","2026-05");
  original(sql,"rtp","RTP","2026-05");
  const occurrence = await bank.addOccurrence(staff,pin.id,pin.revision,{candidate:definition,fileId:"exam-file",
    originalNumber:"1(a)",occurrenceKey:"1(a)",page:1,marksHalf:4,evidence:"Reviewed"});
  await bank.addOccurrence(staff,pin.id,pin.revision,{candidate:definition,fileId:"rtp-file",
    originalNumber:"1(b)",occurrenceKey:"1(b)",page:1,marksHalf:4,evidence:"Reviewed"});
  const answerId = await bank.saveAnswer(staff,other.id,other.revision,{origin:"ca-progress",keys:[{partKey:"root",optionKey:"a"}],blocks:[{type:"paragraph",text:"PRIVATE_SOLUTION_839"}]});
  await bank.publishAnswer(staff,answerId,"Checked fixture");
  const applicability = createApplicabilityService({db});
  await applicability.pinAttempt(staff,{attemptId:target,taxonomyRevisionId:definition.taxonomyRevisionId,expectedGeneration:0,notes:"Fixture"});
  await applicability.decide(staff,other,{attemptId:target,expectedGeneration:1,status:"applicable",answerId,evidenceUrl:"https://example.org/proof",notes:"Fixture"});
  const eligible=await catalogue.examinationCandidates(parseFilters({target}),"intermediate",true);
  assert.deepEqual(eligible.map(({id,answerId})=>[id,answerId]),[[other.id,answerId]]);
  assert.deepEqual(await catalogue.examinationVariants(eligible),[]);
  assert.deepEqual(await catalogue.examinationCandidates(parseFilters({}),"intermediate",true),[]);
  sql.prepare("INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at,owner_id) VALUES('builder','Fixture','intermediate','chapter',45,'[]','alice','2026','alice')").run();
  sql.exec(`INSERT INTO cp_test_templates VALUES ('builder',1,'Fixture',45,'{"selectionVersion":1}');
    INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES('builder','builder',1)`);
  sql.prepare("INSERT INTO cp_test_paper_items VALUES ('builder','1',1,?,?,?,4)").run(other.id,other.revision,answerId);
  sql.exec("UPDATE cp_test_papers SET state='frozen' WHERE test_id='builder'");
  assert.throws(()=>sql.exec("UPDATE cp_test_paper_items SET ordinal=2 WHERE test_id='builder'"),/immutable/i);
  assert.throws(()=>sql.exec("UPDATE centre_tests SET duration=90 WHERE id='builder'"),/immutable/i);
  assert.equal(sql.prepare("SELECT COUNT(*) AS count FROM centre_attempts WHERE test_id='builder'").get().count,0);
  const mock = published[2];
  original(sql,"mock","MTP","2026-09",2);
  await bank.addOccurrence(staff,mock.pin.id,mock.pin.revision,{candidate:mock.definition,fileId:"mock-file",
    originalNumber:"2",occurrenceKey:"2",page:1,marksHalf:4,evidence:"Reviewed"});
  const scored = createQuestionIntelligence({ db });
  await scored.registerRule(staff,1);
  const difficulty = await scored.calculate(staff,other,{attemptId:target,ruleRevision:1,kind:"difficulty",observations:{
    factors:{conceptComplexity:90,reasoning:90,solvingSteps:90,solvingTime:90,traps:90}, evidence:"Fixture rubric",
  }});
  assert.equal(difficulty.category,"hard");
  assert.deepEqual((await catalogue.search(parseFilters({target,difficulty:"hard",order:"difficulty"}))).questions.map(q=>q.id),[other.id]);
  sql.prepare(`INSERT INTO cp_intelligence_score_runs(id,question_id,question_revision,attempt_id,rule_key,rule_revision,
    score_kind,status,score,category,inputs_json,explanation_json,calculated_at)
    VALUES (?,?,?,?,'academic-intelligence',1,'priority','scored',90,'very-high','{}','{}','2026-08-01')`)
    .run("fixture-priority",other.id,other.revision,target);
  assert.deepEqual((await catalogue.search(parseFilters({target,priority:"very-high",order:"priority"}))).questions.map(q=>q.id),[other.id]);
  sql.prepare("INSERT INTO cp_question_bookmarks(user_id,question_id) VALUES (?,?)").run("alice",pin.id);
  const filtered = parseFilters({q:"costing INR",paper:"intermediate.new-scheme.p1",chapter:definition.chapterId,
    source:["PYQ","MTP"],attempt:scope+"2026-05",format:"mcq",minMarks:"2",maxMarks:"2",repeats:"2",answer:"missing",bookmarked:"1"});
  const found = await catalogue.search(filtered,"alice");
  assert.equal(found.count,1);
  assert.equal(found.questions[0].occurrenceId,occurrence);
  assert.equal(found.questions[0].repeatCount,2);
  assert.match(found.questions[0].preview,/depreciation/);
  assert.equal((await catalogue.search(filtered,"bob")).count,0);
  assert.equal((await catalogue.search(filtered)).count,0);
  assert.equal((await catalogue.search(parseFilters({source:"PYQ",series:"1"}))).count,0);
  const mockResult = await catalogue.search(parseFilters({source:"MTP",series:"2",attempt:target}));
  assert.deepEqual(mockResult.questions.map(q=>q.id),[mock.pin.id]);
  assert.equal((await catalogue.search(parseFilters({q:"PRIVATE_SOLUTION_839"}))).count,0);
  const verified = await catalogue.search(parseFilters({target,applicability:"applicable",answer:"verified"}));
  assert.deepEqual(verified.questions.map(q=>q.id),[other.id]);
  assert.doesNotMatch(JSON.stringify(verified),/PRIVATE_SOLUTION|answerId|rubric|keys_json/);
  assert.equal((await catalogue.search(parseFilters({}))).questions.length,12);
  for (const order of ["newest","repeated","priority","difficulty","random"]) {
    const a = await catalogue.search(parseFilters({order}));
    const b = await catalogue.search(parseFilters({order,page:"2"}));
    assert.equal(b.count,14);
    assert.equal(b.questions.length,2);
    assert.equal(new Set([...a.questions,...b.questions].map(item=>item.id)).size,14);
  }
  const nonce = crypto.randomUUID();
  const [id, replay] = await Promise.all([
    catalogue.createSession("alice",filtered,10,nonce),
    catalogue.createSession("alice",filtered,10,nonce),
  ]);
  assert.equal(replay,id);
  assert.equal(await catalogue.createSession("alice",filtered,10,nonce),id);
  assert.equal(await catalogue.session("bob",id),null);
  assert.equal((await catalogue.latestOpenSession("alice")).id,id);
  assert.equal((await catalogue.latestOpenSession("alice")).ordinal,null);
  assert.equal(await catalogue.latestOpenSession("bob"),null);
  assert.deepEqual((await catalogue.session("alice",id)).questions.map(item=>[item.id,item.revision,item.occurrenceId]),[[pin.id,pin.revision,occurrence]]);
  sql.prepare("INSERT INTO cp_question_revision_queue(user_id,question_id,due_at_ms,state) VALUES (?,?,0,'scheduled')").run("alice",pin.id);
  const event = sql.prepare(`INSERT INTO cp_student_activity(event_id,user_id,request_key,mode,kind,session_id,
    question_id,question_revision,submission_event_id,occurred_ms,details_json) VALUES (?,'alice',?,'practice',?,?,?,?,?,0,?)`);
  event.run("s","s","submission",id,pin.id,pin.revision,null,"{}");
  event.run("e","e","evaluation",id,pin.id,pin.revision,"s",'{"outcome":"incorrect"}');
  for (const activity of ["completed","incorrect"]) {
    assert.deepEqual((await catalogue.search(parseFilters({activity,revisionStatus:"due"}),"alice")).questions.map(q=>q.id),[pin.id]);
    assert.equal((await catalogue.search(parseFilters({activity}),"bob")).count,0);
  }
  await applicability.decide(staff,mock.pin,{attemptId:target,expectedGeneration:1,status:"outside_syllabus",evidenceUrl:"https://example.org/proof",notes:"Fixture"});
  const blocked = await catalogue.search(parseFilters({target,source:"MTP"}),"alice");
  assert.equal(blocked.count,1);
  assert.equal(blocked.eligibleCount,0);
  assert.equal((await catalogue.search(parseFilters({source:"MTP"}),"alice")).eligibleCount,1);
  assert.equal(await catalogue.createSession("alice",parseFilters({target,source:"MTP"}),10,crypto.randomUUID()),null);
  assert.ok(await catalogue.createSession("alice",parseFilters({source:"MTP"}),10,crypto.randomUUID()));
  const duplicate = await scored.candidate(staff,pin,other,1);
  assert.equal(duplicate.kind,"exact_repeat");
  await scored.reviewCandidate(staff,duplicate.id,"verified","Same synthetic question");
  const deduplicated = await catalogue.createSession("alice",parseFilters({}),20,crypto.randomUUID());
  assert.equal((await catalogue.session("alice",deduplicated)).questions.length,13);
  assert.equal(await catalogue.createSession("alice",parseFilters({q:"nothing matches"}),10,crypto.randomUUID()),null);
  assert.equal((await catalogue.facets()).nodes.some(node=>node.id===definition.chapterId),true);
  const starter=await catalogue.categoryCounts(parseFilters({target}),"alice");
  assert.equal(Object.keys(starter).length,13);
  assert.equal(starter["most-repeated"],0,"one PYQ plus an RTP is not an exam repeat");
  assert.equal(starter["latest-pyqs"],1);
  assert.equal(starter.hard,1);
  assert.equal(starter.hot,1);
  assert.equal(starter["important-topics"],1);
  assert.equal(starter["due-for-revision"],1);
  assert.equal((await catalogue.categoryCounts(parseFilters({target}),"bob"))["due-for-revision"],0);
  assert.equal((await catalogue.categoryCounts(parseFilters({target}))).unattempted,0);
  assert.equal((await catalogue.search(parseFilters({category:"latest-pyqs",source:"MTP"}),"alice")).count,0);
  const scoredDetails=await readStudentInsights(db,other.id,other.revision,target);
  assert.equal(scoredDetails.scores.difficulty.category,"hard");
  assert.ok(scoredDetails.scores.difficulty.contributions.some(row=>row.key==="reasoning"));
  assert.equal(scoredDetails.metrics.pyqAppearances,1);
  assert.equal(scoredDetails.metrics.rtpAppearances,1);
  assert.equal(scoredDetails.metrics.mtpAppearances,0);
  assert.equal(scoredDetails.relations.find(row=>row.kind==="exact_repeat").id,pin.id);
  assert.doesNotMatch(JSON.stringify(scoredDetails),/PRIVATE_SOLUTION|Fixture rubric|answerId|optionKey/);
  assert.equal((await readStudentInsights(db,other.id,other.revision)).scores.difficulty,null);
  original(sql,"earlier-exam","PYQ","2025-09");
  await bank.addOccurrence(staff,pin.id,pin.revision,{candidate:definition,fileId:"earlier-exam-file",
    originalNumber:"2(a)",occurrenceKey:"2(a)",page:1,marksHalf:4,evidence:"Reviewed"});
  const repeated=await catalogue.search(parseFilters({category:"most-repeated",q:"capital"}),"alice");
  assert.equal(repeated.count,0);
  const repeatedFilters=parseFilters({category:"most-repeated",format:"mcq"});
  assert.equal((await catalogue.search(repeatedFilters,"alice")).count,2);
  const examPractice=await catalogue.createSession("alice",repeatedFilters,10,crypto.randomUUID());
  assert.equal((await catalogue.session("alice",examPractice)).questions.length,1,"exact repeats are deduplicated when starting");
  for (const [index,entry] of [pin,other].entries()) {
    event.run("verified-s"+index,"verified-s"+index,"submission",id,entry.id,entry.revision,null,"{}");
    event.run("verified-e"+index,"verified-e"+index,"evaluation",id,entry.id,entry.revision,"verified-s"+index,
      '{"outcome":"incorrect","confidence":"verified","method":"objective_key"}');
  }
  assert.equal((await catalogue.categoryCounts(parseFilters({}),"alice"))["weak-topics"],2);
  assert.equal((await catalogue.categoryCounts(parseFilters({}),"bob"))["weak-topics"],0);
  assert.equal((await catalogue.categoryCounts(parseFilters({}),"alice"))["previously-incorrect"],2);
  const amendment=await applicability.registerAmendment(staff,{scopeNodeIds:[topic],attemptIds:[target],
    taxonomyRevisionId:definition.taxonomyRevisionId,paperId:"intermediate.new-scheme.p1",provision:"Fixture provision",title:"Fixture amendment",
    officialUrl:"https://example.org/notice",effectiveDate:"2026-06-01"});
  await applicability.reviewAmendment(staff,amendment,"approved","Academic review");
  await applicability.detectAffected(staff,amendment);
  await applicability.reviewCandidate(staff,amendment,other,"affected","Revision required");
  const amended=await catalogue.search(parseFilters({target,category:"amendments"}),"alice");
  assert.equal(amended.count,1);
  assert.equal(amended.eligibleCount,0);
  assert.equal((await readStudentInsights(db,other.id,other.revision,target)).scores.priority,null);
  const highMarks=await bank.saveQuestion(staff,example("multi-part"));
  await bank.publishQuestion(staff,highMarks.id,highMarks.revision,"Checked marks");
  assert.deepEqual((await catalogue.search(parseFilters({category:"high-marks"}),"alice")).questions.map(row=>row.id),[highMarks.id]);
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});
