import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { QUESTION_FORMATS, hierarchy } from "../lib/academic/question-bank/content.mjs";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { example, paragraph, taxonomyRevisionId } from "./fixtures/phase-1-06/questions.mjs";

const staff = { id: "staff", capabilities: ["academic.edit","academic.publish"] };
const student = { id: "student" };

const migrations = ["0001_phase2_platform","0002_phase2_billing_mentor_catalog","0099_curated_resource_library",
  "0100_question_bank","0101_test_centre","0102_centre_self_evaluation","0105_centre_revision","0106_centre_live_mocks","0107_curated_archive_controls","0108_resource_ai_usage",
  "0109_academic_repository_foundation","0110_document_repository","0111_ingestion_review","0112_universal_question_bank","0117_answer_repository"]
  .map(name => readFileSync(new URL(`../d1/migrations/${name}.sql`, import.meta.url), "utf8"));

async function fixture(t) {
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec("PRAGMA foreign_keys=ON");
  for (const migration of migrations) sql.exec(migration);
  for (const { sql: command, params } of taxonomySeed()) sql.prepare(command).run(...params);
  sql.exec("INSERT INTO app_users(user_id) VALUES ('student'),('other')");
  const db = {
    prepare(command) {
      const statement = sql.prepare(command);
      return { bind(...params) {
        return { first: () => statement.get(...params) ?? null, all: () => ({ results: statement.all(...params) }),
          run: () => ({ meta: statement.run(...params) }) };
      } };
    },
    async batch(items) {
      sql.exec("BEGIN");
      try {
        const values = items.map(item => item.run());
        sql.exec("COMMIT");
        return values;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return { sql, bank: createQuestionBank({ db }) };
}

async function publish(bank, input) {
  const pin = await bank.saveQuestion(staff, input);
  await bank.publishQuestion(staff, pin.id, pin.revision, "Compared source and reviewed academic content");
  return pin;
}

function source(sql, id, attempt, sourceType = "PYQ") {
  sql.prepare(`INSERT INTO cp_source_documents(id,identity_key,taxonomy_revision_id,paper_node_id,scheme_node_id,
    attempt_id,source_type,requires_attempt,supports_series,original_designation,original_paper_label,series_status,rights_state,document_kind)
    VALUES (?,?,?,'intermediate.new-scheme.p1','intermediate.new-scheme',?,?,?,?,'Fixture original','Paper 1','not-stated','authorized',?)`)
    .run(id, id, taxonomyRevisionId, "intermediate.new-scheme:" + attempt, sourceType, sourceType === "SA" ? 0 : 1, sourceType === "SA" ? 1 : 0, sourceType === "SA" ? "answer" : "question-paper");
  sql.prepare(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count)
    VALUES(?,?,1,'original',?,'fixture',12,5)`).run(id + "-file", id, "a".repeat(64));
  return id + "-file";
}

test("all formats round trip with the styled content allowlist and question-only payload", async t => {
  const { bank } = await fixture(t);
  const scenario = await bank.saveScenario(staff, { content: [paragraph("Atlas Ltd acquired the equipment.")] });
  for (const format of QUESTION_FORMATS) {
    const input = example(format, scenario);
    input.parts[0].blocks[0].rubric = "SECRET RUBRIC";
    input.parts[0].options?.forEach(option => { option.blocks[0].correct = true; });
    const { id, revision } = await publish(bank, input);
    const loaded = await bank.getQuestion(id, revision);
    assert.equal(loaded.format, format);
    assert.equal(loaded.reviewStatus, "verified");
    assert.equal(loaded.parts[0].blocks.length, input.parts[0].blocks.length);
    assert.doesNotMatch(JSON.stringify(loaded), /SECRET|correct|answer|rubric/);
    if (format === "case-mcq") assert.match(loaded.parts[0].scenario[0].text, /Atlas Ltd/);
    if (format === "multi-part") {
      assert.equal(loaded.marksHalf, 28);
      assert.equal(loaded.parts[0].children[1].children.length, 2);
      assert.equal((await bank.getQuestion(id, revision, { partKey: "a" })).marksHalf, 12);
      assert.equal(await bank.getQuestion(id, revision, { partKey: "bi" }), null);
    }
    if (format === "table") assert.deepEqual(loaded.parts[0].blocks[1].rows, input.parts[0].blocks[1].rows);
  }
});

test("structured marking validates parents, totals and alternative groups without counting children twice", () => {
  const valid = example("multi-part");
  assert.equal(hierarchy(valid).marksHalf, 28);
  const invalid = structuredClone(valid);
  invalid.parts[3].parentKey = "missing";
  assert.throws(() => hierarchy(invalid), /Invalid parent/);
  invalid.parts[3].parentKey = "b";
  invalid.parts[3].marksHalf = 6;
  assert.throws(() => hierarchy(invalid), /marks do not reconcile/);
  valid.parts[1].choiceGroup = "optional";
  valid.parts.push({ ...valid.parts[1], key: "alternative" });
  assert.equal(hierarchy(valid).marksHalf, 28);
  valid.parts.at(-1).marksHalf = 8;
  assert.throws(() => hierarchy(valid), /equal marks/);
});

test("original occurrences retain printed numbering and attempts while numerical variants get their own identity", async t => {
  const { sql, bank } = await fixture(t);
  const paper = source(sql,"paper","2026-05");
  const other = source(sql,"other-paper","2025-09");
  const input = example("mcq");
  const { id, revision } = await publish(bank,input);
  const provenance = { fileId: paper, page: 3, occurrenceKey: "section-a:4", originalNumber: "4", marksHalf: 4,
    evidence: "Compared question wording and all numerical figures", candidate: input };
  await bank.addOccurrence(staff,id,revision,provenance);
  const same = structuredClone(input);
  same.parts[0].label = "7";
  await bank.addOccurrence(staff,id,revision,{ ...provenance, candidate: same, fileId: other, originalNumber: "7" });
  assert.deepEqual((await bank.getQuestion(id, revision)).occurrences.map(item => [item.attemptId.slice(-7),item.originalNumber,item.page]),
    [["2025-09","7",3],["2026-05","4",3]]);
  const changed = structuredClone(input);
  changed.parts[0].blocks[0].text = "Calculate depreciation on equipment costing INR 95,000.";
  await assert.rejects(bank.addOccurrence(staff,id,revision,{ ...provenance, candidate: changed }), /equivalence/);
  const variant = await publish(bank,changed);
  assert.notEqual(id,variant.id);
  await bank.recordVariant(staff,id,variant.id,"numeric_variant");
  assert.equal(sql.prepare("SELECT review_state FROM cp_question_relationships").get().review_state,"verified");
  await bank.recordApplicability(staff,id,revision,{ attemptId:"intermediate.new-scheme:2026-05",
    status:"applicable", evidenceUrl:"https://example.org/synthetic-applicability" });
  assert.equal((await bank.getQuestion(id,revision,{targetAttemptId:"intermediate.new-scheme:2026-05"})).applicability.status,"applicable");
  await assert.rejects(bank.addOccurrence(staff,id,revision,{ ...provenance, occurrenceKey: "bad-page", page: 6 }), /original page/);
  const later = await publish(bank,{ ...input, id, expectedRevision: 1, title: "Updated question" });
  assert.equal(later.revision,2);
  assert.equal((await bank.getQuestion(id,1)).title,input.title);
  assert.equal((await bank.getQuestion(id,2)).occurrences.length,0);
  assert.throws(() => sql.exec("UPDATE cp_question_occurrences SET original_number='8'"), /immutable/);
});

test("answer provenance, review and practice versus released test access are enforced", async t => {
  const { sql, bank } = await fixture(t);
  const input = example("mcq");
  const { id, revision } = await publish(bank,input);
  const answer = await bank.saveAnswer(staff,id,revision,{ origin: "ca-progress", blocks: [
    { type: "final-answer", text: "EXACT ANSWER" }, { type: "working-note", text: "Divide cost by useful life." },
    { type: "statutory-provision", text: "Fixture provision" }, { type: "alternative-method", text: "Equivalent calculation" },
    { type: "common-mistake", text: "Using gross carrying amount" }],
    keys: [{ partKey: "root", optionKey: "b" }], rubric: [{ partKey: "root", marksHalf: 4, criterion: "Fixture rubric" }] });
  await bank.publishAnswer(staff,answer,"Reviewed workings and marks");
  const ai = await bank.saveAnswer(staff,id,revision,{ origin: "ai-draft", blocks: [{type:"explanation",text:"Unreviewed"}] });
  assert.equal((await bank.getAnswerForReview(staff,ai)).origin,"ai-draft");
  await assert.rejects(bank.publishAnswer(staff,ai,"AI review"),/ineligible/);
  await assert.rejects(bank.getAnswerForReview(student,answer),/denied/);
  const paper = source(sql,"test-paper","2026-05");
  await bank.addOccurrence(staff,id,revision,{fileId:paper, occurrenceKey:"4",originalNumber:"4",page:1,evidence:"Verified",candidate:input});
  const official = source(sql,"suggested","2026-05","SA");
  sql.exec("INSERT INTO cp_document_relationships VALUES('suggested','test-paper','suggested_answer_to')");
  const officialAnswer = await bank.saveAnswer(staff,id,revision,{origin:"official",source:{fileId:official,page:2,originalNumber:"4"},
    blocks:[{type:"final-answer",text:"Verified official answer"}]});
  await bank.publishAnswer(staff,officialAnswer,"Official answer rights and text verified");
  const reference = await bank.saveAnswer(staff,id,revision,{origin:"official-reference",source:{fileId:official,page:2,originalNumber:"4"}});
  await bank.publishAnswer(staff,reference,"Verified source reference");
  sql.exec("UPDATE cp_source_documents SET rights_state='pending' WHERE id='suggested'");
  assert.equal(await bank.getAnswerForReview(staff,officialAnswer),null);
  sql.prepare("INSERT INTO cp_practice_sessions(id,user_id,state) VALUES ('practice','student','active')").run();
  sql.prepare("INSERT INTO cp_practice_session_items VALUES ('item','practice','student',1,?,1)").run(id);
  assert.equal(await bank.getPracticeAnswer(student,"item"),null);
  sql.exec("INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind) VALUES ('reveal','item','student','one','reveal')");
  assert.equal((await bank.getPracticeAnswer(student,"item",answer)).keys[0].optionKey,"b");
  assert.equal(await bank.getPracticeAnswer({id:"other"},"item"),null);
  assert.equal((await bank.revealQuestionInPractice(student,id,revision)).id,answer);
  assert.equal((await bank.revealQuestionInPractice(student,id,revision)).id,answer);
  assert.equal(sql.prepare("SELECT COUNT(*) AS n FROM cp_question_attempts WHERE request_key LIKE 'standalone:%'").get().n,1);
  sql.exec(`INSERT INTO cp_test_templates VALUES ('template',1,'Exam',30,'{}');
    INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at) VALUES ('test','Test','intermediate','mock',30,'[]','staff','v1');
    INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES ('test','template',1);`);
  sql.prepare("INSERT INTO cp_test_paper_items VALUES ('test','q',1,?,1,?,4)").run(id,answer);
  sql.exec(`UPDATE cp_test_papers SET state='frozen' WHERE test_id='test';
    INSERT INTO centre_attempts(id,user_id,test_id,deadline) VALUES ('attempt','student','test',9999999999999);`);
  assert.equal(await bank.getPracticeAnswer(student,"item"),null);
  assert.equal(await bank.getReleasedTestAnswer(student,"attempt","q"),null);
  assert.equal(await bank.revealQuestionInPractice(student,id,revision),null);
  assert.equal(await bank.getTestQuestion({id:"other"},"attempt","q"),null);
  assert.doesNotMatch(JSON.stringify(await bank.getTestQuestion(student,"attempt","q")),/EXACT ANSWER|rubric/);
  sql.exec("UPDATE centre_attempts SET submitted_at=1 WHERE id='attempt'");
  assert.equal(await bank.getReleasedTestAnswer(student,"attempt","q"),null);
  sql.exec(`INSERT INTO cp_test_results(attempt_id,user_id,test_id,awarded_half,available_half,state,released_at_ms)
    VALUES ('attempt','student','test',4,4,'released',2)`);
  assert.equal((await bank.getReleasedTestAnswer(student,"attempt","q")).id,answer);
  assert.equal(await bank.getReleasedTestAnswer({id:"other"},"attempt","q"),null);
  sql.exec("INSERT INTO centre_live_mocks(test_id,starts_at,ends_at,scheduled_by) VALUES ('test',1,2,'staff')");
  assert.equal(await bank.getReleasedTestAnswer(student,"attempt","q"),null);
  sql.exec("UPDATE centre_live_mocks SET published_at=3 WHERE test_id='test'");
  assert.equal((await bank.getReleasedTestAnswer(student,"attempt","q")).id,answer);

  assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(),[]);
});


test("Cloudflare-compatible migration and evidence-gated writes", { skip: !process.env.CA_QUESTION_BANK_MINIFLARE }, async t => {
  const { Miniflare, convertV4MiniflareOptions } = await import(process.env.CA_QUESTION_BANK_MINIFLARE);
  const runtime = new Miniflare(convertV4MiniflareOptions({ modules: true, script: "export default {}",
    compatibilityDate: "2026-01-01", d1Databases: ["DB"] }));
  t.after(() => runtime.dispose());
  const db = await runtime.getD1Database("DB");
  const seed = readFileSync(new URL("../d1/migrations/0113_academic_taxonomy_seed.sql", import.meta.url), "utf8");
  for (const sql of [...migrations, seed]) {
    const split = spawnSync("python3", ["-c", `import json, sqlite3, sys
batch, pending = [], ""
for line in sys.stdin:
    if not line.strip() or line.lstrip().startswith("--"):
        continue
    pending += line
    if sqlite3.complete_statement(pending):
        batch.append(pending)
        pending = ""
assert not pending.strip()
print(json.dumps(batch))
`], { input: sql, encoding: "utf8" });
    assert.equal(split.status, 0, split.stderr);
    await db.batch(JSON.parse(split.stdout).map(statement => db.prepare(statement)));
  }
  assert.equal((await db.prepare("SELECT count(*) AS n FROM cp_taxonomy_nodes").first()).n, 168);
  const bank = createQuestionBank({db});
  const {id,revision} = await publish(bank,example("mcq"));
  const answer = await bank.saveAnswer(staff,id,revision,{origin:"ca-progress",keys:[{partKey:"root",optionKey:"b"}]});
  await bank.publishAnswer(staff,answer,"Verified");
  assert.equal((await bank.getAnswerForReview(staff,answer)).keys[0].optionKey,"b");
  assert.doesNotMatch(JSON.stringify(await bank.getQuestion(id,revision)),/optionKey|keys|rubric/);
});
