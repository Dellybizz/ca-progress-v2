import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync,readFileSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup,DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { createQuestionBank } from "../lib/academic/question-bank/service.mjs";
import { createQuestionIntelligence } from "../lib/academic/intelligence/service.mjs";
import { createApplicabilityService } from "../lib/academic/applicability/service.mjs";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createDocumentRepository } from "../lib/academic/repository/service.mjs";
import { createIngestionService } from "../lib/academic/ingestion/service.mjs";
import { createLocalExtractor } from "../lib/academic/ingestion/local-extractor.mjs";
import { matchAnswers, parsePages } from "../lib/academic/ingestion/parse.mjs";
import { validateExtraction } from "../lib/academic/ingestion/validate.mjs";

const fixture = name => readFileSync(new URL("./fixtures/phase-1-05/" + name, import.meta.url));
const pageFixture = name => JSON.parse(fixture(name + "-page.json"));
const actor = { id: "fixture-staff", capabilities: ["academic.read", "academic.edit", "academic.publish"] };
const labels = ["1", "2", "2(a)", "2(a)(i)"];

const migrationSql = ["0001_phase2_platform", "0002_phase2_billing_mentor_catalog", "0099_curated_resource_library",
  "0100_question_bank", "0101_test_centre", "0102_centre_self_evaluation", "0105_centre_revision", "0107_curated_archive_controls",
  "0108_resource_ai_usage", "0109_academic_repository_foundation", "0110_document_repository", "0111_ingestion_review", "0112_universal_question_bank", "0114_question_intelligence", "0115_syllabus_applicability"]
  .map(name => readFileSync(new URL(`../d1/migrations/${name}.sql`, import.meta.url), "utf8"));

async function connections(t) {
  if (process.env.CA_INGESTION_MINIFLARE) {
    const { Miniflare, convertV4MiniflareOptions } = await import(process.env.CA_INGESTION_MINIFLARE);
    const worker = new Miniflare(convertV4MiniflareOptions({ modules: true, script: "export default {}",
      compatibilityDate: "2026-01-01", d1Databases: ["DB"], r2Buckets: ["FILES"] }));
    t.after(() => worker.dispose());
    const db = await worker.getD1Database("DB");
    const bucket = await worker.getR2Bucket("FILES");
    for (const sql of migrationSql) {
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
    await db.batch(taxonomySeed().map(({ sql, params }) => db.prepare(sql).bind(...params)));
    return { db, repository: createDocumentRepository({ db, bucket }) };
  }
  const sql = new DatabaseSync(":memory:");
  t.after(() => sql.close());
  sql.exec("PRAGMA foreign_keys=ON");
  for (const migration of migrationSql) sql.exec(migration);
  for (const { sql: query, params } of taxonomySeed()) sql.prepare(query).run(...params);
  const db = {
    prepare(query) {
      const statement = sql.prepare(query);
      return { bind(...args) {
        return { run: () => ({ meta: statement.run(...args) }), first: () => statement.get(...args) ?? null,
          all: () => ({ results: statement.all(...args) }) };
      } };
    },
    async batch(statements) {
      sql.exec("BEGIN");
      try {
        const result = statements.map(statement => statement.run());
        sql.exec("COMMIT");
        return result;
      } catch (error) {
        sql.exec("ROLLBACK");
        throw error;
      }
    },
  };
  const objects = new Map();
  const bucket = {
    async put(key, bytes) {
      if (objects.has(key)) return null;
      objects.set(key, bytes);
      return {};
    },
    async head(key) {
      const bytes=objects.get(key);
      return bytes ? {size:bytes.byteLength,checksums:{sha256:await crypto.subtle.digest("SHA-256",bytes)}} : null;
    },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? { size: bytes.byteLength, body: new Blob([bytes]).stream() } : null;
    },
  };
  return { sql, db, objects, repository: createDocumentRepository({ db, bucket }) };
}

async function register(repository, role) {
  const answer = role === "answer";
  const schemeId = "intermediate.new-scheme";
  const id = await repository.discover(actor, { identityKey: "synthetic-105:" + role, schemeId,
    paperId: schemeId + ".p1", taxonomyRevisionId: schemeId + ".bos-2026-05.r1", attemptId: schemeId + ":2026-05",
    sourceType: answer ? "SA" : "PYQ", kind: answer ? "answer" : "question-paper",
    originalDesignation: "May 2026 synthetic fixture", paperLabel: "Paper 1" });
  await repository.setRights(actor, id, { state: "authorized", expectedGeneration: 0, evidence: "Created for project testing" });
  const file = await repository.importFile(actor, id, { filename: role + ".pdf", pageCount: 1, bytes: fixture(role + ".pdf") });
  return { id, file };
}

async function drain(service) {
  const results = [];
  for (let index = 0; index < 12; index++) {
    const result = await service.runNext(actor);
    if (!result) return results;
    results.push(result);
  }
  assert.fail("Fixture worker did not finish");
}

test("native extraction preserves instructions, nested labels, ordered MCQ options, table, formula and drawing locations", async () => {
  const extractor = createLocalExtractor();
  const pdf = fixture("paper.pdf");
  assert.deepEqual(await extractor.inspect(pdf), { pageCount: 1 });
  const page = await extractor.page(pdf, 1);
  assert.equal(page.method, "native");
  const paper = parsePages([page]);
  assert.deepEqual(paper.questions.map(question => question.label), labels);
  assert.deepEqual(paper.questions[0].options.map(option => option.label), ["A","B","C","D"]);
  const q = paper.questions[3];
  assert.equal(q.parent, "2(a)");
  assert.equal(q.marksHalf, 8);
  assert.equal(q.locator.page, 1);
  assert.deepEqual(q.blocks.find(block => block.type === "table").rows,
    [["Particulars","Amount"], ["Equipment","90,000"]]);
  assert.ok(q.blocks.some(block => block.type === "formula"));
  assert.ok(q.blocks.some(block => block.type === "footnote"));
  assert.ok(paper.ambiguities.some(issue => issue.code === "graphic-placement"));
  assert.match(paper.instructions[1].text, /GENERAL INSTRUCTIONS/);
  assert.match(paper.scenarios[0].blocks[0].text, /1 April 2026.*90,000/);
});

test("reports malformed hierarchy, missing pages, answer gaps, changes in figures and damaged cells", () => {
  const pages = [pageFixture("paper")];
  const baseline = { paper: parsePages(pages), pages, mappings: [] };
  const draft = structuredClone(baseline);
  draft.paper.questions[3].parent = "3";
  draft.paper.questions[3].blocks.find(block => block.type === "table").rows[1][1] = null;
  draft.paper.scenarios[0].blocks = [];
  const issues = validateExtraction(draft, { expectedPages: 2, expectedQuestionLabels: [...labels, "3"],
    expectedMarksHalf: 999, requireAnswers: true, baseline });
  for (const code of ["missing-page","missing-number","invalid-parent","broken-table","numeric-change",
    "paper-marks-total","missing-answer","incomplete-scenario","graphic-placement"]) assert.ok(issues.some(issue => issue.code === code), code);
  assert.equal(matchAnswers(baseline.paper, parsePages([pageFixture("answer")]), "answer").length, 4);
});

test("resumes after an extractor failure, stages corrected records transactionally, and prevents reprocessing duplicates", async t => {
  const { sql, db, repository } = await connections(t);
  const paper = await register(repository, "paper");
  const answer = await register(repository, "answer");
  await repository.linkDocuments(actor, answer.id, paper.id, "suggested_answer_to");
  const extractor = createLocalExtractor();
  let fails = true;
  const service = createIngestionService({ db, repository, extractor: {
    ...extractor, async page(bytes, number) {
      if (fails) { fails = false; throw new Error("Transient fixture failure"); }
      return extractor.page(bytes, number);
    },
  } });
  const options = { answerFileId: answer.file, expectedQuestionLabels: labels, expectedMarksHalf: 12 };
  const id = await service.enqueue(actor, paper.file, options);
  assert.equal(await service.enqueue(actor, paper.file, options), id);
  assert.ok((await drain(service)).some(result => result.error === "EXTRACTION_FAILED"));
  assert.equal((await db.prepare("SELECT count(*) AS n FROM cp_ingestion_pages").bind().first()).n, 2);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM cp_ingestion_errors").bind().first()).n, 1);
  assert.equal((await service.listReviews(actor)).length, 1);
  await assert.rejects(service.getReview(null, id), /access denied/);
  const review = await service.getReview(actor, id);
  assert.equal(review.draft.mappings.length, 4);
  assert.equal(review.draft.sources.paper.id, paper.file);
  assert.equal(review.draft.sources.answer.id, answer.file);
  assert.ok(review.draft.mappings.every(mapping => mapping.locator.page === 1));
  await assert.rejects(service.decide(actor, id, { expectedRevision: 0, action: "approved", evidence: "Reviewed" }), /Resolve/);
  await service.decide(actor, id, { expectedRevision: 0, action: "corrected", evidence: "Checked diagram source coordinates",
    correctedPaper: review.draft.paper });
  const resolutions = Object.fromEntries(review.issues.map(issue => [issue.id, "Compared with the original figure on page 1"]));
  await service.decide(actor, id, { expectedRevision: 1, action: "approved", evidence: "Compared paper and answers with originals", resolutions });
  assert.equal((await db.prepare("SELECT count(*) AS n FROM cp_ingestion_handoffs").bind().first()).n, 1);
  assert.equal((await db.prepare("SELECT count(*) AS n FROM question_versions").bind().first()).n, 0);
  assert.equal(await service.enqueue(actor, paper.file, options), id);
  assert.equal(await service.runNext(actor), null);
  const next = createIngestionService({ db, repository, extractor, pipelineVersion: "review-fixture-v2" });
  const successor = await next.enqueue(actor, paper.file, options);
  assert.notEqual(successor, id);
  await drain(next);
  await next.decide(actor, successor, { expectedRevision: 0, action: "approved", evidence: "Compared the second extraction", resolutions });
  assert.equal((await db.prepare("SELECT count(*) AS n FROM cp_ingestion_handoffs").bind().first()).n, 1);
  assert.equal((await service.getReview(actor, id)).status, "approved");
  if (sql) assert.deepEqual(sql.prepare("PRAGMA foreign_key_check").all(), []);
});

test("reclaims an expired lease and terminates at the retry limit", async t => {
  const { db, repository } = await connections(t);
  const paper = await register(repository, "paper");
  const service = createIngestionService({ db, repository, now: () => 100,
    extractor: { async inspect() { throw new Error("Unavailable"); } } });
  const id = await service.enqueue(actor, paper.file);
  await db.prepare("UPDATE cp_ingestion_jobs SET state='running',lease_token='abandoned',lease_until_ms=99 WHERE id=?").bind(id).run();
  assert.equal((await drain(service)).length, 2);
  assert.equal((await db.prepare("SELECT state FROM cp_ingestion_jobs WHERE id=?").bind(id).first()).state, "failed");
  assert.deepEqual((await db.prepare("SELECT code FROM cp_ingestion_errors WHERE job_id=? ORDER BY failure_number").bind(id).all()).results.map(row => row.code),
    ["LEASE_EXPIRED", "EXTRACTION_FAILED", "EXTRACTION_FAILED"]);
});

test("uses OCR on a raster-only page and requires review of the result", async () => {
  const raster = spawnSync("python3", ["-c", `import fitz,sys
with fitz.open(stream=sys.stdin.buffer.read(), filetype="pdf") as source:
    page = source[0]
    pixmap = page.get_pixmap(dpi=150)
    with fitz.open() as output:
        output.new_page(width=page.rect.width,height=page.rect.height).insert_image(page.rect,pixmap=pixmap)
        sys.stdout.buffer.write(output.tobytes())
`], { input: fixture("answer.pdf"), maxBuffer: 8 * 1024 * 1024 });
  assert.equal(raster.status, 0, raster.stderr.toString());
  const page = await createLocalExtractor().page(raster.stdout, 1);
  assert.equal(page.method, "ocr");
  assert.equal(page.confidence, "needs-ocr-review");
  assert.match(page.lines.map(line => line.text).join(" "), /18,000/);
  const issues = validateExtraction({ paper: parsePages([page]), pages: [page], mappings: [] }, { expectedPages: 1 });
  assert.ok(issues.some(issue => issue.code === "ocr-review"));
});

test("Phase 1.12 Law RTP/MTP across import, recovered review, bank, classification and amendment eligibility", async t=>{
  const {sql,db,objects,repository}=await connections(t);
  const extractor=createLocalExtractor();
  const service=createIngestionService({db,repository,extractor});
  const bank=createQuestionBank({db});
  const intelligence=createQuestionIntelligence({db});
  const applicability=createApplicabilityService({db});
  const base=schemeId=>"intermediate.new-scheme"+schemeId;
  const taxonomyRevisionId=base(".bos-2026-05.r1");
  const imports=[];
  async function load(sourceType,filename,attempt,answer=false,seriesNumber=null) {
    const bytes=readFileSync(new URL("./fixtures/phase-1-12/"+filename,import.meta.url));
    const id=await repository.discover(actor,{identityKey:"pilot112:"+filename,schemeId:base(""),paperId:base(".p2"),
      taxonomyRevisionId,attemptId:base(":"+attempt),sourceType,kind:answer?"answer":"question-paper",
      originalDesignation:"Synthetic pilot "+attempt,paperLabel:"Paper 2 - Corporate and Other Laws",
      seriesStatus:seriesNumber?"verified":"not-stated",seriesNumber,seriesDesignation:seriesNumber?"Series II":null});
    await repository.setRights(actor,id,{state:"authorized",expectedGeneration:0,evidence:"Project-authored fixture authorised for isolated QA"});
    const input={filename,bytes,pageCount:1};
    const file=await repository.importFile(actor,id,input);
    assert.equal(await repository.importFile(actor,id,input),file);
    await assert.rejects(repository.retrieve(null,id,{fileId:file}),{status:404});
    imports.push({id,file,bytes});
    return {id,file};
  }
  await intelligence.registerRule(actor,1);
  const pins=[];
  for(const [type,paperName,answerName,attempt,number] of [
    ["RTP","law-rtp.pdf","law-suggested-answers.pdf","2026-09",null],
    ["MTP","law-mtp-series-2.pdf","law-mtp-suggested-answers.pdf","2027-01",2],
  ]) {
    const paper=await load(type,paperName,attempt,false,number);
    const answer=await load("SA",answerName,attempt,true,number);
    await repository.linkDocuments(actor,answer.id,paper.id,"suggested_answer_to");
    const id=await service.enqueue(actor,paper.file,{answerFileId:answer.file,expectedQuestionLabels:["1","2","2(a)"],expectedMarksHalf:12});
    await drain(service);
    const review=await service.getReview(actor,id);
    assert.deepEqual(review.draft.paper.questions.map(q=>[q.label,q.parent,q.marksHalf]),
      [["1",null,4],["2",null,8],["2(a)","2",8]]);
    assert.equal(review.draft.mappings.length,3);
    const extracted=review.draft.paper.questions[0];
    const scenario=await bank.saveScenario(actor,{content:review.draft.paper.scenarios[0].blocks.map(({type,text})=>({type,text}))});
    const input={title:"Fictional filing limit "+type,format:"case-mcq",taxonomyRevisionId,
      chapterId:base(".p2.part-ii.c1"),parts:[{key:"root",label:extracted.printedLabel,format:"case-mcq",
        marksHalf:4,blocks:extracted.blocks.map(({type,text})=>({type,text})),scenario,
        options:extracted.options.map(o=>({key:o.label,label:o.label,blocks:o.blocks.map(({type,text})=>({type,text}))}))}]};
    assert.equal(input.parts[0].options[1].blocks[0].text,number?"20 days":"15 days");
    const resolutions=Object.fromEntries(review.issues.map(issue=>[issue.id,"Compared with both synthetic originals"]));
    await service.decide(actor,id,{expectedRevision:0,action:"approved",evidence:"Fixture content and source pins checked",resolutions});
    const pin=await bank.saveQuestion(actor,input);
    await bank.publishQuestion(actor,pin.id,pin.revision,"Manually mapped from fixture handoff; reviewed source wording and keyed option");
    await bank.addOccurrence(actor,pin.id,pin.revision,{candidate:input,fileId:paper.file,originalNumber:"1",
      occurrenceKey:"section-a:1",page:1,marksHalf:4,evidence:"Reviewed against fixture page 1"});
    const answerId=await bank.saveAnswer(actor,pin.id,pin.revision,{origin:"official",source:{fileId:answer.file,page:1,originalNumber:"1"},
      blocks:review.draft.mappings[0].blocks.map(({type,text})=>({type,text})),keys:[{partKey:"root",optionKey:"B"}]});
    await bank.publishAnswer(actor,answerId,"Matched fixture answer and source");
    const question=await bank.getQuestion(pin.id,pin.revision);
    assert.equal(question.occurrences[0].attemptId,base(":"+attempt));
    assert.equal(question.occurrences[0].page,1);
    assert.doesNotMatch(JSON.stringify(question),/correctOption|answerId|solution|rubric/i);
    pins.push({...pin,answerId});
  }
  const match=await intelligence.candidate(actor,pins[0],pins[1],1);
  assert.equal(match.kind,"numeric_variant");
  assert.equal((await intelligence.metrics(actor,pins[0])).variantCount,0);
  await intelligence.reviewCandidate(actor,match.id,"verified","Same fictional provision, deliberately changed days");
  assert.equal((await intelligence.metrics(actor,pins[0])).variantCount,1);
  const attemptId=base(":2026-09");
  await applicability.pinAttempt(actor,{attemptId,taxonomyRevisionId,expectedGeneration:0,notes:"Synthetic syllabus"});
  await applicability.decide(actor,pins[0],{attemptId,expectedGeneration:1,status:"applicable",answerId:pins[0].answerId,
    evidenceUrl:"https://example.org/fictional-fixture",notes:"Before amendment"});
  assert.equal((await applicability.selectCurrent(attemptId))[0].id,pins[0].id);
  const priority=await intelligence.calculate(actor,pins[0],{attemptId,ruleRevision:1,kind:"priority",
    observations:{syllabusImportance:70,amendmentRelevance:10,evidence:"Synthetic QA only"}});
  assert.equal((await applicability.evaluate(pins[0],attemptId)).status,"applicable");
  assert.equal(priority.status,"provisional");
  assert.equal(priority.inputs.eligibility,"applicable");
  const amendment=await applicability.registerAmendment(actor,{taxonomyRevisionId,paperId:base(".p2"),
    scopeNodeIds:[base(".p2.part-ii.c1")],attemptIds:[attemptId],title:"Fixture filing change",provision:"Fixture Rule 7",
    officialUrl:"https://example.org/fictional-fixture",effectiveDate:"2026-08-01"});
  await applicability.reviewAmendment(actor,amendment,"approved","Synthetic rule scope");
  await applicability.detectAffected(actor,amendment);
  assert.equal((await applicability.queue(actor,{amendmentId:amendment})).length,2);
  assert.deepEqual(await applicability.selectCurrent(attemptId),[]);
  const revised=await intelligence.calculate(actor,pins[0],{attemptId,ruleRevision:1,kind:"priority",
    observations:{syllabusImportance:70,amendmentRelevance:10,evidence:"Synthetic QA only"}});
  assert.equal(revised.status,"ineligible");
  assert.ok((await intelligence.filter(actor,{attemptId,ruleRevision:1,amendmentSensitive:true})).some(row=>row.id===pins[0].id));
  if(sql) {
    const dir=mkdtempSync(join(tmpdir(),"ca-pilot-restore-"));
    t.after(()=>rmSync(dir,{recursive:true,force:true}));
    const path=join(dir,"backup.sqlite");
    await backup(sql,path);
    const restored=new DatabaseSync(path);
    try {
      assert.equal(restored.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
      assert.deepEqual(restored.prepare("PRAGMA foreign_key_check").all(),[]);
      const manifest=restored.prepare("SELECT object_key,sha256 FROM cp_document_files ORDER BY id").all();
      const recovered=new Map(manifest.map(entry=>[entry.object_key,objects.get(entry.object_key).slice()]));
      assert.equal(recovered.size,imports.length);
      for(const entry of manifest) {
        const digest=await crypto.subtle.digest("SHA-256",recovered.get(entry.object_key));
        assert.equal(Buffer.from(digest).toString("hex"),entry.sha256);
      }
    } finally { restored.close(); }
  }
});

test("parses OCR split labels without starting questions from numbered instructions or table rows", () => {
  const page = (number, lines) => ({
    page: number, method: "ocr", graphics: [],
    lines: lines.map(text => ({ text })),
  });
  const paper = parsePages([
    page(1, ["PART - II 70 Marks", "1. Answer any five questions.", "2. Show all workings."]),
    page(2, ["(2)", "Code", "1. (a) Calculate depreciation.", "(i) Use the supplied balances."]),
    page(3, ["(3)", "Code", "(b) Explain the adjustment.", "(c) State the disclosure."]),
    page(4, ["(4)", "Code", "2. Prepare the balance sheet.", "Liabilities", "3. Current liabilities", "(a) Trade payables 12,500"]),
  ]);
  assert.deepEqual(paper.questions.map(q => q.label), ["1", "1(a)", "1(b)", "1(c)", "2"]);
  assert.equal(paper.questions[1].printedLabel, "1. (a)");
  assert.equal(paper.questions[1].parent, "1");
  assert.ok(paper.questions.flatMap(q => q.blocks).some(block => block.text === "(a) Trade payables 12,500"));
  assert.ok(paper.questions.every(q => q.confidence === "needs-review"));
});
