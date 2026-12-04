import { createApplicabilityService } from "../lib/academic/applicability/service.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { classifyPair } from "../lib/academic/intelligence/repetition.mjs";
import { INITIAL_RULE, scoreDifficulty, scorePriority, validateRule } from "../lib/academic/intelligence/rules.mjs";
import { computeMetrics, createQuestionIntelligence } from "../lib/academic/intelligence/service.mjs";
import { example } from "./fixtures/phase-1-06/questions.mjs";

const staff = { id:"staff",capabilities:["academic.read","academic.edit","academic.publish"] };
const scope="intermediate.new-scheme:";
const target=scope+"2026-09";
const observations={conceptComplexity:60,reasoning:50,solvingSteps:70,solvingTime:50,traps:30};

function setup(t) {
  const sql=new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec("PRAGMA foreign_keys=ON");
  for(const id of ["0001_phase2_platform","0002_phase2_billing_mentor_catalog","0099_curated_resource_library",
    "0100_question_bank","0101_test_centre","0105_centre_revision","0107_curated_archive_controls","0108_resource_ai_usage",
    "0109_academic_repository_foundation","0110_document_repository","0111_ingestion_review","0112_universal_question_bank","0117_answer_repository","0114_question_intelligence","0115_syllabus_applicability","0127_direct_question_submissions","0128_direct_verified_occurrences"]) {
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
  return {sql,db,bank:createQuestionBank({db}),service:createQuestionIntelligence({db,now:()=>new Date("2026-08-01T12:00:00Z")})};
}

const sample=(text,{fingerprint,format="descriptive",topics=[]}={})=>({
  fingerprint,academicLinks:topics.map(nodeId=>({nodeId})),
  parts:[{format,options:[],children:[],blocks:[{type:"text",text}]}],
});

test("detects all five reviewed candidate types without masking statutory changes as repeats",()=>{
  const rule=INITIAL_RULE.detector;
  const base=sample("Calculate annual depreciation for equipment purchased for INR 90,000 with residual value INR 5,000.",{fingerprint:"original"});
  assert.equal(classifyPair(base,{...base},rule).kind,"exact_repeat");
  const restated=sample("Compute yearly depreciation for machinery acquired for INR 90,000 with salvage value INR 5,000.");
  assert.equal(classifyPair(base,restated,rule).kind,"reworded_repeat");
  const numeric=sample("Calculate annual depreciation for equipment purchased for INR 95,000 with residual value INR 5,000.");
  const detection=classifyPair(base,numeric,rule);
  assert.equal(detection.kind,"numeric_variant");
  assert.deepEqual(detection.evidence.numbers,{left:["90000","5000"],right:["95000","5000"]});
  assert.equal(classifyPair(base,sample("Explain annual depreciation for equipment purchased for INR 90,000 with residual value INR 5,000."),rule).kind,"structural_variant");
  assert.equal(classifyPair(base,{...restated,parts:restated.parts.map(p=>({...p,format:"legal-case"}))},rule).kind,"structural_variant");
  const legal=sample("Calculate depreciation expense for equipment under provision Section 32(1).");
  const amendment=sample("Calculate depreciation expense for equipment under provision Section 32(2).");
  const statutory=classifyPair(legal,amendment,rule);
  assert.equal(statutory.kind,"structural_variant");
  assert.deepEqual(statutory.evidence.provisions,{left:["section32(1)"],right:["section32(2)"]});
  const topic=sample("Recognise impairment loss for goodwill.",{topics:["assets"]});
  const concept=sample("Disclose carrying amount for investment property.",{topics:["assets"]});
  assert.equal(classifyPair(topic,concept,rule).kind,"concept_related");
  assert.equal(classifyPair(topic,sample("Resolve shareholder voting disputes."),rule),null);
});

test("reproduces the model illustrations and distinguishes missing information from zero",()=>{
  const config=validateRule(INITIAL_RULE);
  const difficulty=scoreDifficulty(config.difficulty,{subject:"Advanced Accounting",factors:observations,eligible:true});
  assert.equal(difficulty.score,54);
  assert.equal(difficulty.category,"medium");
  const adjusted={...config.difficulty,subjectAdjustments:{"Advanced Accounting":20}};
  assert.equal(scoreDifficulty(adjusted,{subject:"Advanced Accounting",factors:observations,eligible:true}).category,"hard");
  assert.equal(scoreDifficulty(config.difficulty,{subject:"Law",factors:{...observations,traps:null},eligible:true}).score,null);
  const result=scorePriority({...config.priority,recencyHorizonMonths:40},{
    eligibility:"applicable",targetMonth:"2026-09",syllabusImportance:70,amendmentRelevance:50,
    coverage:{pyqAttempts:["1","2","3","4","5"],rtpMtpAttempts:["1","2","3","4","5"]},
    metrics:{distinctPyqAttempts:4, distinctSupplementAttempts:3,lastAppearance:"2026-05"},
  });
  assert.equal(result.score,74);
  assert.equal(result.category,"important");
  const thin=scorePriority(config.priority,{eligibility:"applicable",coverage:{pyqAttempts:[],rtpMtpAttempts:[]},metrics:{},targetMonth:"2026-09"});
  assert.equal(thin.status,"provisional");
  assert.equal(thin.score,null);
  assert.equal(scorePriority(config.priority,{eligibility:"pending"}).status,"ineligible");
  const invalid=structuredClone(config);
  invalid.priority.weights.recency=22;
  assert.throws(()=>validateRule(invalid),/total/);
});

test("keeps PYQ, RTP and MTP counts separate across overlapping dates",()=>{
  const result=computeMetrics([
    {sourceType:"PYQ",attempt:"2025-05"},{sourceType:"PYQ",attempt:"2025-05"},
    {sourceType:"RTP",attempt:"2026-05"},{sourceType:"MTP",attempt:"2026-05"},
  ],2,8);
  assert.deepEqual(result,{pyqAppearances:2,rtpAppearances:1,mtpAppearances:1,totalVerifiedOccurrences:4,
    distinctExaminationAttempts:2,distinctPyqAttempts:1,distinctSupplementAttempts:1,
    exactRepeatCount:3,variantCount:2,conceptFrequency:8,lastAppearance:"2026-05"});
});

async function publish(bank,input) {
  const pin=await bank.saveQuestion(staff,input);
  await bank.publishQuestion(staff,pin.id,pin.revision,"Fixture checked");
  return pin;
}

function original(sql,id,type,attempt) {
  sql.prepare(`INSERT INTO cp_source_documents(id,identity_key,taxonomy_revision_id,paper_node_id,scheme_node_id,
    attempt_id,source_type,requires_attempt,supports_series,original_designation,original_paper_label,series_status,rights_state,document_kind)
    SELECT ?,?,'intermediate.new-scheme.bos-2026-05.r1','intermediate.new-scheme.p1','intermediate.new-scheme',?,
    code,requires_attempt,supports_series,'Fixture','Paper 1','not-stated','authorized','question-paper'
    FROM cp_source_types WHERE code=?`).run(id,id,scope+attempt,type);
  sql.prepare(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count)
    VALUES(?,?,1,'original',?,'fixture',12,1)`).run(id+"-file",id,"a".repeat(64));
  sql.prepare(`INSERT INTO cp_document_repository_state(document_id,stage,current_original_id,actor_id,evidence)
    VALUES(?,'verified',?,'fixture','Whole paper reconciled')`).run(id,id+"-file");
}

test("persists candidates and evidence, gates families and counts, and filters pinned score runs",async t=>{
  const {sql,db,bank,service}=setup(t);
  await service.registerRule(staff,1);
  const input=example("mcq");
  const left=await publish(bank,input);
  const right=await publish(bank,{...input,title:"Earlier version in another source"});
  original(sql,"pyq","PYQ","2025-05");
  original(sql,"rtp","RTP","2026-05");
  await bank.addOccurrence(staff,left.id,left.revision,{fileId:"pyq-file",candidate:input,originalNumber:"A",occurrenceKey:"A",page:1,evidence:"checked"});
  await bank.addOccurrence(staff,right.id,right.revision,{fileId:"rtp-file",candidate:input,originalNumber:"B",occurrenceKey:"B",page:1,evidence:"checked"});
  const [a]=await service.suggestNeighbors(staff,left,1);
  assert.equal(a.kind,"exact_repeat");
  assert.equal((await service.candidate(staff,right,left,1)).id,a.id);
  assert.equal((await service.reviewQueue(staff))[0].id,a.id);
  assert.equal((await service.metrics(staff,left)).rtpAppearances,0);
  await assert.rejects(service.createFamily(staff,"Pending family",a.id),/verified/);
  await service.reviewCandidate(staff,a.id,"verified","Compared the prompts and options");
  const familyId=await service.createFamily(staff,"Depreciation",a.id);
  assert.equal((await service.family(staff,familyId)).members.length,2);
  const totals=await service.metrics(staff,left);
  assert.equal(totals.pyqAppearances,1);
  assert.equal(totals.rtpAppearances,1);
  assert.equal(totals.exactRepeatCount,1);
  await service.recordCoverage(staff,"pyq","pyq-file","Verified complete paper");
  const applicability=createApplicabilityService({db});
  const answerId=await bank.saveAnswer(staff,left.id,left.revision,{origin:"ca-progress",blocks:[{type:"text",text:"Fixture answer"}]});
  await bank.publishAnswer(staff,answerId,"Verified fixture answer");
  await applicability.pinAttempt(staff,{attemptId:target,taxonomyRevisionId:input.taxonomyRevisionId,expectedGeneration:0,notes:"Fixture syllabus"});
  await applicability.decide(staff,left,{attemptId:target,expectedGeneration:1,status:"applicable",answerId,evidenceUrl:"https://example.org/fixture",notes:"Verified fixture"});
  const priority=await service.calculate(staff,left,{attemptId:target,ruleRevision:1,kind:"priority",
    observations:{syllabusImportance:80,amendmentRelevance:0,evidence:"Fixture academic review"}});
  assert.equal(priority.status,"provisional");
  assert.equal(priority.inputs.coverage.documents.length,1);
  const difficulty=await service.calculate(staff,left,{attemptId:target,ruleRevision:1,kind:"difficulty",
    observations:{factors:observations,evidence:"Fixture worked independently"}});
  assert.equal((await service.explain(staff,difficulty.id)).recalculated.score,54);
  const matches=await service.filter(staff,{attemptId:target,ruleRevision:1,difficulty:"medium",formats:["mcq"],sourceType:"RTP",
    sourceAttemptId:scope+"2026-05",chapterId:input.chapterId,minimumMarksHalf:4,mostRepeated:true});
  assert.deepEqual(matches.map(match=>match.id),[left.id]);
  assert.deepEqual(await service.filter(staff,{attemptId:target,ruleRevision:1,hot:true}),[]);
  for(const [document,type,date] of [
    ["old-pyq","PYQ","2025-01"],["mid-pyq","PYQ","2025-09"],["new-pyq","PYQ","2026-05"],
    ["old-rtp","RTP","2025-09"],["mtp","MTP","2026-05"],["future","PYQ","2027-01"],
  ]) {
    original(sql,document,type,date);
    await service.recordCoverage(staff,document,document+"-file","Whole paper reviewed");
  }
  await service.recordCoverage(staff,"rtp","rtp-file","Verified full revision test paper");
  const final=await service.calculate(staff,left,{attemptId:target,ruleRevision:1,kind:"priority",
    observations:{syllabusImportance:100,amendmentRelevance:100,evidence:"Fixture academic review"}});
  assert.equal(final.status,"scored");
  assert.equal(final.inputs.coverage.pyqAttempts.length,4);
  assert.equal(final.inputs.coverage.rtpMtpAttempts.length,2);
  assert.equal(final.inputs.metrics.distinctPyqAttempts,1);
  assert.equal(final.inputs.metrics.distinctSupplementAttempts,1);
  assert.equal((await service.explain(staff,final.id)).recalculated.score,final.score);
  assert.deepEqual(await service.filter(staff,{sourceType:"RTP",sourceAttemptId:scope+"2025-05"}),[]);
  await assert.rejects(service.filter({id:"learner",capabilities:[]},{}),/denied/);
  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});
