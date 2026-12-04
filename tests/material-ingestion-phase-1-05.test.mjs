import {publishPreparedUpload} from "../lib/academic/publishing/intake.mjs";
import {academicPublication} from "../lib/academic/publishing/service.mjs";
import {analyseWeightage} from "../lib/resources/weightage-metrics.ts";
import {preparedAnswerLinks} from "../lib/resources/material-rows.ts";
import assert from "node:assert/strict";
import {createAnswerWorkflow} from "../lib/academic/answers/service.mjs";
import {createAnswerCoverage} from "../lib/academic/answers/coverage.mjs";
import {resolveAnswerReference} from "../lib/academic/answers/reference.mjs";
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

async function weightageReader(db){
  const {transform}=await import("esbuild");
  const modules={
    "server-only":{},
    "@/lib/academic/applicability/service.mjs":await import("../lib/academic/applicability/service.mjs"),
    "./weightage-metrics":{analyseWeightage},
    "@/lib/academic/publishing/paper-marks.mjs":await import("../lib/academic/publishing/paper-marks.mjs"),
    "./material-rows":await import("../lib/resources/material-rows.ts"),
    "@/lib/data/d1/client":{getD1RuntimeDatabase:()=>({
      prepare(sql){
        const indexes=[];
        let next=0;
        const query=sql.replace(/\?(\d*)/g,(_,number)=>{
          const index=number?Number(number)-1:next;
          indexes.push(index);
          next=Math.max(next,index+1);
          return "?";
        });
        return {bind(...args){return db.prepare(query).bind(...(indexes.length?indexes.map(i=>args[i]):args));}};
      },
    })},
  };
  const {code}=await transform(readFileSync(new URL("../lib/resources/academic-weightage.ts",import.meta.url),"utf8"),{loader:"ts",format:"cjs"});
  const exported={exports:{}};
  new Function("module","require",code)(exported,name=>modules[name]);
  return exported.exports.getAcademicWeightage;
}

const fixture = name => readFileSync(new URL("./fixtures/phase-1-05/" + name, import.meta.url));
const pageFixture = name => JSON.parse(fixture(name + "-page.json"));
const actor = { id: "fixture-staff", capabilities: ["academic.read", "academic.edit", "academic.publish"] };
const labels = ["1", "2", "2(a)", "2(a)(i)"];

const migrationSql = ["0001_phase2_platform", "0002_phase2_billing_mentor_catalog", "0099_curated_resource_library",
  "0100_question_bank", "0101_test_centre", "0102_centre_self_evaluation", "0105_centre_revision","0106_centre_live_mocks", "0107_curated_archive_controls",
  "0108_resource_ai_usage", "0109_academic_repository_foundation", "0110_document_repository", "0111_ingestion_review", "0112_universal_question_bank", "0114_question_intelligence", "0115_syllabus_applicability", "0117_answer_repository","0126_automatic_academic_publication",
  "0127_direct_question_submissions","0128_direct_verified_occurrences","0129_direct_verified_occurrence_details"]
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

import { edgeExtractor } from "../lib/academic/ingestion/edge-extractor.mjs";
import { preparedDocument, confirmedBoundaries } from "../lib/academic/ingestion/prepared.mjs";

function rewrittenPdf(pages, attachment = false) {
  const objects = ["", "<< /Type /Pages /Kids [" + pages.map((_,i) => (4+i*2)+" 0 R").join(" ") + "] /Count " + pages.length + " >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
  for (const [i,lines] of pages.entries()) {
    const stream = "BT /F1 12 Tf 40 760 Td " + lines.map((line,index) =>
      (index ? "0 -20 Td " : "") + "(" + line.replace(/[\\()]/g, "\\$&") + ") Tj").join(" ") + " ET";
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (5+i*2) + " 0 R >>");
    objects.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
  }
  objects[0] = "<< /Type /Catalog /Pages 2 0 R" + (attachment ? " /Names << /EmbeddedFiles << /Names [(original.pdf) " + (objects.length+1) + " 0 R] >> >>" : "") + " >>";
  if (attachment) {
    const embedded = rewrittenPdf([["Question 99 Embedded original (99 marks)"]]).toString("ascii");
    objects.push("<< /Type /Filespec /F (original.pdf) /EF << /F " + (objects.length+2) + " 0 R >> >>");
    objects.push("<< /Type /EmbeddedFile /Length " + embedded.length + " >>\nstream\n" + embedded + "\nendstream");
  }
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object,index) => {
    const offset = pdf.length;
    pdf += (index+1) + " 0 obj\n" + object + "\nendobj\n";
    return offset;
  });
  const xref = pdf.length;
  return Buffer.from(pdf + "xref\n0 " + (objects.length+1) + "\n0000000000 65535 f \n"
    + offsets.map(value => String(value).padStart(10,"0") + " 00000 n \n").join("")
    + "trailer\n<< /Size " + (objects.length+1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
}
const preparedInput = {
  filename:"CP-INT-NS-P01-AA-2026-05-PYQ-QP.pdf", schemeId:"intermediate.new-scheme",
  paperId:"intermediate.new-scheme.p1", attemptId:"intermediate.new-scheme:2026-05",
  taxonomyRevisionId:"intermediate.new-scheme.bos-2026-05.r1", sourceType:"PYQ",
  originalDesignation:"Synthetic May 2026", paperLabel:"Paper 1", seriesStatus:"not-stated",
  kind:"question-paper", officialUrl:"https://www.icai.org/example-reference",
};
const selection = { confirmed:true, pageCount:4, ranges:[
  {from:1,to:1,role:"cover"}, {from:2,to:3,role:"questions"}, {from:4,to:4,role:"original"},
]};
test("R2 validates names, independent answer identity and exhaustive nonoverlapping boundaries", () => {
  const input = preparedDocument(preparedInput);
  assert.equal(preparedDocument({...input,filename:input.filename.replace("-QP","-V02-QP")}).identityKey,input.identityKey);
  const answer = preparedDocument({...input,filename:input.filename.replace("-QP","-CP-PART01-ANS"),kind:"answer"});
  assert.notEqual(answer.identityKey,input.identityKey);
  assert.throws(()=>preparedDocument({...input,paperId:"intermediate.new-scheme.p2"}),/metadata disagree/);
  assert.deepEqual(confirmedBoundaries(selection,input.kind,4).extraction,[2,3]);
  assert.throws(()=>confirmedBoundaries({...selection,confirmed:false},input.kind,4),/Confirm/);
  assert.throws(()=>confirmedBoundaries({...selection,ranges:[...selection.ranges,{from:3,to:4,role:"original"}]},input.kind,4),/exactly once/);
});
test("R2 native prepared ingestion excludes cover, appended and embedded originals and blocks pages missing text", async t => {
  const {db,repository} = await connections(t);
  const input = preparedDocument(preparedInput);
  const id = await repository.discover(actor,input);
  await repository.setRights(actor,id,{state:"authorized",expectedGeneration:0,evidence:"Synthetic fixture"});
  const pages = [["CA PROGRESS","Question 98 Cover"],["CA PROGRESS","Read all instructions.","Question 1 Calculate (6 marks)","(a) First part (4 marks)","(i) Sum = 90,000","Particulars   Amount","Equipment   90,000"],
    ["continued 1 April 2026","Case Scenario 1","Shared background","Question 2 Choose (2 marks)","(A) First","(B) Second"],
    ["Question 99 Appended original (99 marks)"]];
  const bytes = rewrittenPdf(pages,true);
  const file = await repository.importFile(actor,id,{filename:input.filename,pageCount:4,bytes});
  assert.equal(await repository.importFile(actor,id,{filename:input.filename,pageCount:4,bytes}),file);
  const service = createIngestionService({db,repository,extractor:edgeExtractor});
  await assert.rejects(service.enqueue(actor,file),/Confirm/);
  const job = await service.enqueue(actor,file,{boundaries:selection});
  assert.equal(await service.enqueue(actor,file,{boundaries:selection}),job);
  await drain(service);
  const review = await service.getReview(actor,job);
  assert.deepEqual(review.draft.pages.map(page=>page.page),[2,3]);
  assert.deepEqual(review.draft.paper.questions.map(question=>question.label),["1","1(a)","1(a)(i)","2"]);
  assert.deepEqual(review.draft.paper.questions.at(-1).options.map(option=>option.label),["A","B"]);
  assert.match(JSON.stringify(review.draft.paper),/90,000.*1 April 2026/);
  assert.doesNotMatch(JSON.stringify(review.draft.paper),/Appended original|Embedded original|CA PROGRESS|Question 98/);
  assert.equal(review.draft.sources.paper.official_url,input.officialUrl);
  assert.equal(review.draft.sources.answer,undefined);
  const resolutions=Object.fromEntries(review.issues.map(x=>[x.id,"Verified fixture layout"]));
  await service.decide(actor,job,{expectedRevision:0,action:"approved",evidence:"Verified fixture",resolutions});
  assert.equal((await service.status(actor,job)).state,"complete");

  const bank = createQuestionBank({db});
  const draft = await service.approvedHandoff(actor,job);
  const item = draft.data.paper.questions.find(q=>q.label==="2");
  const taxonomy = taxonomySeed().find(x=>x.params.includes("intermediate.new-scheme.p1") && x.params.includes("paper"));
  assert.ok(taxonomy);
  const chapter = await db.prepare(`WITH RECURSIVE children(id) AS (
    SELECT node_id FROM cp_taxonomy_memberships WHERE parent_id=?
    UNION ALL SELECT m.node_id FROM cp_taxonomy_memberships m JOIN children c ON c.id=m.parent_id)
    SELECT c.id FROM children c JOIN cp_taxonomy_nodes n ON n.id=c.id WHERE n.kind='chapter' LIMIT 1`)
    .bind(input.paperId).first();
  const candidate = { taxonomyRevisionId:input.taxonomyRevisionId, chapterId:chapter.id,
    title:"Synthetic MCQ",format:"mcq",parts:[{key:"root",label:"2",format:"mcq",marksHalf:item.marksHalf,
      blocks:item.blocks.map(({type,text})=>({type,text})),
      options:item.options.map(({label,blocks})=>({key:label,label,blocks:blocks.map(({type,text})=>({type,text}))}))}]};
  const pin = await bank.saveQuestion(actor,candidate);
  await bank.publishQuestion(actor,pin.id,pin.revision,"Synthetic review");
  const occurrence = {candidate,fileId:file,originalNumber:"2",occurrenceKey:"fixture:2",page:3,marksHalf:4,evidence:"Fixture"};
  await bank.addOccurrence(actor,pin.id,pin.revision,occurrence);
  const verified=await db.prepare("SELECT id,original_number AS label,marks_half AS marks,pdf_page AS page FROM cp_question_occurrences WHERE question_id=? AND verification_state='verified'").bind(pin.id).first();
  const weightage=analyseWeightage([{id,attemptId:input.attemptId,label:"May 2026",month:"2026-05",series:null,href:null,
    available:true,expected:true,reviewed:false,attemptable:null,structure:draft.data.paper.questions,
    entries:[{...verified,questionId:pin.id,revision:pin.revision,chapter:"Fixture chapter",topics:[],applicability:null}]}]);
  assert.equal(weightage.total,4,"Only the two marks printed on the verified selectable-text source question contribute");
  assert.equal(weightage.complete,0,"Unmapped parts and excluded originals do not establish complete coverage");

  for(const stage of ["under-review","verified","approved","published"]){
    const current=(await repository.metadata(actor,id)).document;
    await repository.transition(actor,id,{stage,evidence:"Synthetic library fixture",expectedGeneration:current.generation,releaseFileId:file});
  }
  const readWeightage=await weightageReader(db);
  const model=await readWeightage({level:"intermediate",scheme:input.schemeId,subject:"Advanced Accounting",
    source:"PYQ",range:"all",attempt:input.attemptId,from:"",to:"",target:"",chapter:""});
  assert.equal(model.report.available,1);
  assert.equal(model.report.total,4);
  assert.deepEqual(model.report.rows[0].cells,[{marks:4,complete:false}]);
  assert.equal(model.report.papers[0].pageLinks,true);


  await assert.rejects(bank.addOccurrence(actor,pin.id,pin.revision,{...occurrence,occurrenceKey:"alternate-key"}),/occurrence must be new/);
  const official = await repository.discover(actor,{...input,identityKey:"legacy:official-fixture"});
  await repository.setRights(actor,official,{state:"authorized",expectedGeneration:0,evidence:"Synthetic reference"});
  const officialFile = await repository.importFile(actor,official,{filename:"official.pdf",pageCount:1,bytes:rewrittenPdf([["Question 2 Official fixture"]])});
  await assert.rejects(bank.addOccurrence(actor,pin.id,pin.revision,{...occurrence,fileId:officialFile,page:1}),/occurrence must be new/);
  const counts = await db.prepare("SELECT count(*) AS n FROM cp_question_occurrences WHERE question_id=?").bind(pin.id).first();
  assert.equal(counts.n,1);

  const corrected = rewrittenPdf([pages[0],pages[1],[],pages[3]]);
  await assert.rejects(repository.importFile(actor,id,{filename:input.filename,pageCount:4,bytes:corrected}),/new filename edition/);
  const version = await repository.importFile(actor,id,{filename:input.filename.replace("-QP","-V02-QP"),pageCount:4,bytes:corrected});
  assert.notEqual(version,file);
  assert.equal((await repository.metadata(actor,id)).files.length,2);
  assert.equal(await service.approvedHandoff(actor,job),null);
  const retry = await service.enqueue(actor,version,{boundaries:selection});
  await drain(service);
  const incomplete = await service.getReview(actor,retry);
  assert.ok(incomplete.issues.some(issue=>issue.code==="blank-extraction"&&issue.key===3&&issue.blocking));
  await assert.rejects(service.decide(actor,retry,{expectedRevision:0,action:"approved",evidence:"Fixture"}),/Resolve/);

  const reference = await repository.discover(actor,{...input,identityKey:"reference:fixture",kind:"reference"});
  await repository.setRights(actor,reference,{state:"authorized",expectedGeneration:0,evidence:"Synthetic reference"});
  const referenceFile = await repository.importFile(actor,reference,{filename:"original.pdf",pageCount:1,bytes:rewrittenPdf([pages[3]])});
  await assert.rejects(service.enqueue(actor,referenceFile),/authorized academic PDF/);
});

test("R3 independently uploaded answers match only the verified family, create one draft and update coverage", async t => {
  const {db,repository} = await connections(t);
  const ingestion = createIngestionService({db,repository,extractor:edgeExtractor});
  const answers=createAnswerWorkflow({db,repository,ingestion});
  const coverage=createAnswerCoverage({db});
  const bank=createQuestionBank({db});
  async function prepare(metadata,lines,role) {
    const info=preparedDocument(metadata);
    const doc=await repository.discover(actor,info);
    await repository.setRights(actor,doc,{state:"authorized",expectedGeneration:0,evidence:"Synthetic"});
    const file=await repository.importFile(actor,doc,{filename:info.filename,pageCount:1,bytes:rewrittenPdf([lines])});
    const job=await ingestion.enqueue(actor,file,{boundaries:{confirmed:true,pageCount:1,ranges:[{from:1,to:1,role}]}});
    await drain(ingestion);
    const review=await ingestion.getReview(actor,job);
    await ingestion.decide(actor,job,{expectedRevision:0,action:"approved",evidence:"Synthetic pages reviewed",
      resolutions:Object.fromEntries(review.issues.map(issue=>[issue.id,"Synthetic fixture checked"]))});
    return {doc,file,job};
  }
  const ansInput={...preparedInput,filename:preparedInput.filename.replace("-QP","-CP-ANS"),kind:"answer"};
  const answer=await prepare(ansInput,["Answer 2 Explanation for the fixture"],"answers");
  assert.equal((await answers.matches(actor,answer.job)).matched[0].status,"missing-question");
  const paper=await prepare(preparedInput,["Question 2 Explain the fixture (2 marks)"],"questions");
  const chapter=await db.prepare("SELECT id FROM cp_taxonomy_nodes WHERE kind='chapter' AND id LIKE 'intermediate.new-scheme.p1.%' LIMIT 1").bind().first();
  const candidate={taxonomyRevisionId:preparedInput.taxonomyRevisionId,chapterId:chapter.id,title:"Fixture",format:"descriptive",
    parts:[{key:"root",label:"2",format:"descriptive",marksHalf:4,blocks:[{type:"text",text:"Explain the fixture"}]}]};
  const q=await bank.saveQuestion(actor,candidate);
  await bank.publishQuestion(actor,q.id,q.revision,"Synthetic");
  assert.equal((await coverage.list(actor,new URLSearchParams()))[0].answer_status,"missing");
  const occurrenceId=await bank.addOccurrence(actor,q.id,q.revision,{candidate,fileId:paper.file,originalNumber:"2",occurrenceKey:"fixture:2",page:1,marksHalf:4,evidence:"Synthetic"});
  assert.equal((await answers.matches(actor,answer.job)).matched[0].occurrenceId,occurrenceId);
  const intelligence=createQuestionIntelligence({db});
  const applicability=createApplicabilityService({db});
  await intelligence.registerRule(actor,1);
  const initialMetrics=await intelligence.metrics(actor,q);
  assert.equal(initialMetrics.totalVerifiedOccurrences,1);
  assert.equal(initialMetrics.exactRepeatCount,0);
  const wrong={...ansInput,filename:"CP-INT-NS-P01-AA-2026-05-MTP-S02-CP-ANS.pdf",sourceType:"MTP",seriesStatus:"verified",seriesNumber:2};
  const unrelated=await prepare(wrong,["Answer 2 Unrelated series"],"answers");
  assert.equal((await answers.matches(actor,unrelated.job)).matched[0].status,"missing-question");
  const partialPdf=await prepare({...ansInput,filename:ansInput.filename.replace("-ANS","-PART01-ANS")},["Answer 2(a) Partial fixture"],"answers");
  assert.ok((await answers.matches(actor,partialPdf.job)).matched.every(row=>row.status!=="matched"));
  const payload={jobId:answer.job,occurrenceId,labels:["2"],coverage:"complete",blocks:[{type:"explanation",text:"Verified solution"}],
    rubric:[{partKey:"root",criterion:"Explains the fixture",marksHalf:4}]};
  assert.equal(await coverage.list(actor,new URLSearchParams("number=2")).then(rows=>rows.length),1);
  await assert.rejects(answers.register(actor,{...payload,jobId:unrelated.job}),/unique academic match/);
  const partial = await prepare({...ansInput,filename:ansInput.filename.replace("-ANS","-PART02-ANS")},["Answer 2 Partial explanation"],"answers");
  const partialAnswer=await answers.register(actor,{...payload,jobId:partial.job,coverage:"partial"});
  await bank.publishAnswer(actor,partialAnswer.answerId,"Partial synthetic verifier");
  assert.equal((await coverage.list(actor,new URLSearchParams()))[0].answer_status,"partially-answered");
  const first=await answers.register(actor,payload);
  assert.deepEqual(await answers.register(actor,payload),first);
  assert.equal((await coverage.list(actor,new URLSearchParams()))[0].answer_status,"partially-answered");
  const draft=await bank.getAnswerForReview(actor,first.answerId);
  assert.equal(await resolveAnswerReference(db,draft),null);
  await bank.publishAnswer(actor,first.answerId,"Synthetic verifier");
  await applicability.pinAttempt(actor,{attemptId:preparedInput.attemptId,taxonomyRevisionId:preparedInput.taxonomyRevisionId,
    expectedGeneration:0,notes:"Synthetic R4 syllabus"});
  await applicability.decide(actor,q,{attemptId:preparedInput.attemptId,expectedGeneration:1,status:"applicable",answerId:first.answerId,
    evidenceUrl:"https://example.org/synthetic-r4",notes:"Synthetic R4 eligibility"});
  assert.equal((await applicability.evaluate(q,preparedInput.attemptId)).status,"applicable");
  const difficulty=await intelligence.calculate(actor,q,{attemptId:preparedInput.attemptId,ruleRevision:1,kind:"difficulty",
    observations:{factors:{},evidence:"Synthetic PDF review"}});
  assert.ok(difficulty.id);
  const priority=await intelligence.calculate(actor,q,{attemptId:preparedInput.attemptId,ruleRevision:1,kind:"priority",
    observations:{syllabusImportance:70,amendmentRelevance:10,evidence:"Synthetic PDF review"}});
  assert.ok(priority.id);
  const afterOneDay=new Date(Date.parse(priority.calculatedAt)+25*60*60*1000);
  const refresher=createQuestionIntelligence({db,now:()=>afterOneDay});
  await refresher.refreshPriority(actor);
  await refresher.refreshPriority(actor);
  const refreshed=await db.prepare(`SELECT id,calculated_at,rule_revision,inputs_json FROM cp_intelligence_score_runs
    WHERE question_id=? AND question_revision=? AND score_kind='priority'
    ORDER BY calculated_at,id`).bind(q.id,q.revision).all();
  assert.equal(refreshed.results.length,2,"A fresh run is not recalculated twice");
  assert.equal(refreshed.results[0].id,priority.id,"The previous score keeps its provenance");
  assert.equal(refreshed.results[1].calculated_at,afterOneDay.toISOString());
  assert.equal(refreshed.results[1].rule_revision,1);
  assert.equal(JSON.parse(refreshed.results[1].inputs_json).syllabusImportance,70);



  assert.deepEqual(await coverage.list(actor,new URLSearchParams()),[]);
  const total=await coverage.list(actor,new URLSearchParams("group=attempt"),true);
  assert.deepEqual(total.map(x=>[x.answer_status,x.occurrences,x.master_questions]),[["verified-ca-progress",1,1]]);
  assert.equal(await resolveAnswerReference(db,draft),null);
  const publishDocument=async ({doc,file})=>{
    for(const stage of ["under-review","verified","approved","published"]){
      const current=(await repository.metadata(actor,doc)).document;
      await repository.transition(actor,doc,{stage,evidence:"Synthetic",expectedGeneration:current.generation,releaseFileId:file});
    }
  };
  const catalogueLinks=async()=>preparedAnswerLinks((await db.prepare(`SELECT d.id,d.identity_key AS identity,
    d.paper_node_id AS paperId,d.scheme_node_id AS schemeId,d.attempt_id AS attemptId,d.series_number AS series,
    d.document_kind AS kind FROM cp_source_documents d JOIN cp_document_repository_state s ON s.document_id=d.id
    WHERE s.stage='published'`).bind().all()).results);
  await publishDocument(paper);
  assert.deepEqual(await catalogueLinks(),[],"Uploaded or extracted answers are still private");
  await assert.rejects(repository.retrieve(null,answer.doc),/unavailable/);
  await publishDocument(answer);
  assert.deepEqual(await catalogueLinks(),[{paper:paper.doc,answer:answer.doc}]);
  const listedPdf=await repository.retrieve(null,answer.doc);
  assert.equal(listedPdf.contentType,"application/pdf");
  await listedPdf.body.cancel();
  const reference=await resolveAnswerReference(db,draft);
  assert.equal(reference.documentId,answer.doc);
  assert.equal(reference.page,1);
  assert.equal(reference.fileId,answer.file);
  const init = async (label,answerId) => {
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO cp_test_templates VALUES ('r3-template',1,'Exam',30,'{}')").bind(),
      db.prepare("INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at) VALUES (?,'Exam','intermediate','mock',30,'[]','staff','v1')").bind(label),
      db.prepare("INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES (?,'r3-template',1)").bind(label),
      db.prepare("INSERT INTO cp_test_paper_items VALUES (?,'q',1,?,?,?,4)").bind(label,q.id,q.revision,answerId),
    ]);
  };
  const freeze=label=>db.prepare("UPDATE cp_test_papers SET state='frozen' WHERE test_id=?").bind(label).run();
  await init("partial-test",partialAnswer.answerId);
  await assert.rejects(async()=>freeze("partial-test"),/verified complete/);
  await init("complete-test",first.answerId);
  await freeze("complete-test");

  const file2=await repository.importFile(actor,answer.doc,{filename:ansInput.filename.replace("-ANS","-V02-ANS"),
    pageCount:1,bytes:rewrittenPdf([["Answer 2 Corrected explanation"]])});
  const job2=await ingestion.enqueue(actor,file2,{boundaries:{confirmed:true,pageCount:1,ranges:[{from:1,to:1,role:"answers"}]}});
  await drain(ingestion);
  const extracted2=await ingestion.getReview(actor,job2);
  await ingestion.decide(actor,job2,{expectedRevision:0,action:"approved",evidence:"Reviewed corrected PDF",
    resolutions:Object.fromEntries(extracted2.issues.map(issue=>[issue.id,"Verified"]))});
  const second=await answers.register(actor,{...payload,jobId:job2,coverage:"partial",blocks:[{type:"explanation",text:"Corrected partial"}]});
  assert.notEqual(second.answerId,first.answerId);
  await bank.publishAnswer(actor,second.answerId,"Verified correction");
  assert.equal((await db.prepare("SELECT answer_id FROM cp_test_paper_items WHERE test_id='complete-test'").bind().first()).answer_id,first.answerId);
  assert.equal((await bank.getAnswerForReview(actor,first.answerId)).blocks[0].text,"Verified solution");
  assert.equal(await resolveAnswerReference(db,draft),null);
  await db.prepare("INSERT INTO app_users(user_id) VALUES('r4-pilot-student')").bind().run();
  const student={id:"r4-pilot-student"};
  assert.equal((await bank.revealQuestionInPractice(student,q.id,q.revision)).id,first.answerId);
  const rights=(await repository.metadata(actor,answer.doc)).document;
  await repository.setRights(actor,answer.doc,{state:"pending",expectedGeneration:rights.generation,evidence:"Synthetic rights withdrawal"});
  assert.equal((await bank.revealQuestionInPractice(student,q.id,q.revision)).id,partialAnswer.answerId);
  await assert.rejects(repository.importFile(actor,paper.doc,{filename:"CP-INT-NS-P01-AA-2026-05-PYQ-V02-QP.pdf",bytes:Buffer.from("%PDF-1.4\npartial")}),/Invalid PDF/);
  assert.equal((await repository.metadata(actor,paper.doc)).document.current_original_id,paper.file);
});

test("Phase 4.05 schedules from publication and indexes an exact native-text paper and its later answer",async t=>{
 const {db,repository}=await connections(t);
 let now=100;
 const ingestion=createIngestionService({db,repository,extractor:edgeExtractor,now:()=>now});
 const publication=academicPublication({db,repository,ingestion,now:()=>now});
 const chapter=await db.prepare("SELECT id FROM cp_taxonomy_nodes WHERE kind='chapter' AND id LIKE 'intermediate.new-scheme.p1.%' LIMIT 1").bind().first();
 async function upload(input,lines,role,items,extras={}){
  const info=preparedDocument(input);
  const bytes=rewrittenPdf([lines]);
  const hash=Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex");
  const deps={repository,publication,inspect:bytes=>edgeExtractor.inspect(bytes)};
  const manifest={...extras,version:1,identityKey:info.identityKey,sha256:hash,provenance:input.sourceType==="RTP"?"academic":"historical",
   boundaries:{confirmed:true,pageCount:1,ranges:[{from:1,to:1,role}]},items,reviewEvidence:"Fixture verified by the staff test identity"};
  const submission={document:input,manifest,rightsEvidence:"Original synthetic fixture"};
  const payload={filename:info.filename,bytes,submission};
  await assert.rejects(publishPreparedUpload(deps,{...actor,capabilities:["academic.read"]},payload),/permission/);
  await assert.rejects(publishPreparedUpload(deps,actor,{...payload,submission:{...submission,manifest:{...manifest,sha256:"0".repeat(64)}}}),/checksum/);
  const {documentId:id,fileId,jobs}=await publishPreparedUpload(deps,actor,payload);
  assert.equal(jobs.find(job=>job.fileId===fileId).state,"queued");
  assert.equal((await publishPreparedUpload(deps,actor,payload)).fileId,fileId);
  await Promise.all([publication.runNext(),publication.runNext()]);
  await drain(ingestion);
  now+=20_000;
  await publication.runNext();
  return {id,fileId};
 }
 const paper=await upload(preparedInput,["Question 2 Explain the fixture (2 marks)"],"questions",[
  {label:"2",page:1,marksHalf:4,chapterId:chapter.id,format:"descriptive",
   parts:[{key:"root",label:"2",format:"descriptive",marksHalf:4,blocks:[{type:"text",text:"Explain the fixture"}]}]},
 ]);
 const status=(await publication.status(actor,paper.id))[0];
 assert.equal(status.state,"indexed",JSON.stringify(status.report));
 assert.equal(status.report.indexed,1);
 assert.equal(status.report.readiness.weightage,true);
 const coverage=createAnswerCoverage({db});
 assert.equal((await coverage.list(actor,new URLSearchParams()))[0].answer_status,"missing");
 const answer=await upload({...preparedInput,filename:preparedInput.filename.replace("-QP","-CP-ANS"),kind:"answer"},
  ["Answer 2 Verified response"],"answers",[{label:"2",labels:["2"],page:1,coverage:"complete",
    blocks:[{type:"explanation",text:"Verified response"}],rubric:[{partKey:"root",criterion:"Recognises the principle",marksHalf:4}]}]);
 const resolved=(await publication.status(actor,answer.id))[0];
 assert.equal(resolved.state,"indexed",JSON.stringify(resolved.report));
 assert.equal(resolved.report.answers,1);
 assert.deepEqual(await coverage.list(actor,new URLSearchParams()),[]);
 const item=await db.prepare("SELECT answer_id AS id FROM cp_answer_artifacts WHERE file_id=?").bind(answer.fileId).first();
 const bank=createQuestionBank({db});
 assert.equal((await resolveAnswerReference(db,await bank.getAnswerForReview(actor,item.id))).fileId,answer.fileId);
 const original=await db.prepare("SELECT master_id AS id FROM cp_publication_items WHERE file_id=?").bind(paper.fileId).first();
 const publicQuestion=()=>db.prepare("SELECT question_id FROM cp_public_question_headers WHERE question_id=?").bind(original.id).first();
 assert.ok(await publicQuestion());
 const correction=await upload({...preparedInput,filename:preparedInput.filename.replace("-QP","-V02-QP")},
  ["Question 2 Explain the revised fixture (2 marks)"],"questions",[
  {label:"2",page:1,marksHalf:4,chapterId:chapter.id,format:"descriptive",
   parts:[{key:"root",label:"2",format:"descriptive",marksHalf:4,blocks:[{type:"text",text:"Explain the revised fixture"}]}]},
 ]);
 assert.equal(correction.id,paper.id);
 const replacement=(await publication.status(actor,paper.id)).find(job=>job.fileId===correction.fileId);
 assert.equal(replacement.state,"indexed",JSON.stringify(replacement.report));
 assert.deepEqual({...await db.prepare("SELECT question_id AS id,revision FROM cp_public_question_headers WHERE question_id=?").bind(original.id).first()},
  {id:original.id,revision:2});
 assert.equal((await coverage.list(actor,new URLSearchParams()))[0].answer_status,"missing");
 assert.equal((await resolveAnswerReference(db,await bank.getAnswerForReview(actor,item.id))).fileId,answer.fileId);
 const answerInput={...preparedInput,filename:preparedInput.filename.replace("-QP","-CP-V02-ANS"),kind:"answer"};
 const answerItem={label:"2",labels:["2"],page:1,coverage:"complete",
  blocks:[{type:"explanation",text:"Revised verified response"}],
  rubric:[{partKey:"root",criterion:"Recognises the revised principle",marksHalf:4}]};
 const unpinned=await upload(answerInput,["Answer 2 Revised verified response"],"answers",[answerItem]);
 const stale=(await publication.status(actor,answer.id)).find(job=>job.fileId===unpinned.fileId);
 assert.equal(stale.state,"blocked");
 assert.match(stale.report.issues[0].cause,/question PDF checksum/);
 const questionFile=(await repository.metadata(actor,paper.id)).files.find(file=>file.id===correction.fileId);
 const pinned=await upload({...answerInput,filename:answerInput.filename.replace("V02","V03")},
  ["Answer 2 Revised verified response with evidence"],"answers",[
   {...answerItem,questionSha256:questionFile.sha256,blocks:[{type:"explanation",text:"Revised verified response with evidence"}]},
  ]);
 const revisedAnswer=(await publication.status(actor,answer.id)).find(job=>job.fileId===pinned.fileId);
 assert.equal(revisedAnswer.state,"indexed",JSON.stringify(revisedAnswer.report));
 assert.equal(revisedAnswer.report.answers,1);
 assert.deepEqual(await coverage.list(actor,new URLSearchParams()),[]);
 const intelligence=createQuestionIntelligence({db});
 await intelligence.registerRule(actor,1);
 const scenario=[{key:"receipts",heading:"Case scenario A",page:1,blocks:[{type:"text",text:"The entity records three receipts."}]}];
 const casePaper=await upload({...preparedInput,sourceType:"RTP",filename:preparedInput.filename.replace("-PYQ","-RTP")},
  ["Duration: 10 minutes","Section A","Case scenario A","The entity records three receipts.",
   "Question 1 Identify the count (2 marks)","(A) Two","(B) Three"],"questions",[
  {label:"1",page:1,marksHalf:4,chapterId:chapter.id,format:"case-mcq",
   relationships:[{id:original.id,revision:2,ruleRevision:1,kind:"concept_related",evidence:"Verified synthetic relationship"}],
   assessment:{attemptId:preparedInput.attemptId,ruleRevision:1,evidence:"Verified synthetic factors",
    difficulty:{category:"easy",factors:{conceptComplexity:10,reasoning:10,solvingSteps:10,solvingTime:10,traps:10}},
    priority:{category:"standard",syllabusImportance:10,amendmentRelevance:10}},
   parts:[{key:"root",label:"1",format:"case-mcq",scenarioKey:"receipts",marksHalf:4,blocks:[{type:"text",text:"Identify the count"}],
    options:[{key:"a",label:"A",blocks:[{type:"text",text:"Two"}]},{key:"b",label:"B",blocks:[{type:"text",text:"Three"}]}]}]},
 ],{scenarios:scenario,paper:{durationMinutes:10,offeredMarksHalf:4,attemptableMarksHalf:4,
  instructions:[{type:"instruction",text:"Duration: 10 minutes"}],sections:[{heading:"Section A",page:1}],questionOrder:["1"]}});
 const caseStatus=(await publication.status(actor,casePaper.id))[0];
 assert.equal(caseStatus.state,"indexed",JSON.stringify(caseStatus.report));
 assert.match(caseStatus.report.readiness.paperStructure,/verified/);
 const casePin=await db.prepare("SELECT master_id AS id,revision FROM cp_publication_items WHERE file_id=?").bind(casePaper.fileId).first();
 assert.ok(await db.prepare("SELECT 1 FROM cp_question_parts WHERE question_id=? AND scenario_id IS NOT NULL").bind(casePin.id).first());
 assert.ok(await db.prepare("SELECT 1 FROM cp_intelligence_relationships WHERE state='verified' AND kind='concept_related'").bind().first());
 assert.ok(await db.prepare("SELECT 1 FROM cp_intelligence_score_runs WHERE question_id=? AND score_kind='difficulty' AND category='easy'").bind(casePin.id).first());
 const caseQuestionFile=(await repository.metadata(actor,casePaper.id)).files.find(file=>file.id===casePaper.fileId);
 const applicability=createApplicabilityService({db});
 const syllabusGeneration=await applicability.pinAttempt(actor,{attemptId:preparedInput.attemptId,
  taxonomyRevisionId:preparedInput.taxonomyRevisionId,expectedGeneration:0,notes:"Verified synthetic syllabus"});
 const caseAnswer=await upload({...preparedInput,sourceType:"RTP",kind:"answer",
  filename:preparedInput.filename.replace("-PYQ-QP","-RTP-CP-ANS")},["Answer 1 Correct option: B"],"answers",[
  {label:"1",labels:["1"],page:1,coverage:"complete",questionSha256:caseQuestionFile.sha256,
   applicability:[{attemptId:preparedInput.attemptId,syllabusGeneration,status:"applicable",
    evidenceUrl:preparedInput.officialUrl,notes:"Verified fixture applicability"}],
   blocks:[{type:"explanation",text:"Correct option: B"}],keys:[{partKey:"root",optionKey:"b"}]},
 ]);
 const caseAnswerStatus=(await publication.status(actor,caseAnswer.id))[0];
 assert.equal(caseAnswerStatus.state,"indexed",JSON.stringify(caseAnswerStatus.report));
 assert.equal(caseAnswerStatus.report.answers,1);
 assert.equal((await applicability.evaluate(casePin,preparedInput.attemptId)).status,"applicable");
 const frozenId=caseAnswerStatus.report.readiness.testId;
 assert.equal(typeof frozenId,"string",JSON.stringify(caseAnswerStatus.report));
 assert.equal((await db.prepare("SELECT state FROM cp_test_papers WHERE test_id=?").bind(frozenId).first()).state,"frozen");

 const choicePaper=await upload({...preparedInput,sourceType:"RTP",
  attemptId:preparedInput.attemptId.replace("2026-05","2026-01"),
  filename:preparedInput.filename.replace("2026-05-PYQ","2026-01-RTP")},
  ["Answer either alternative.","Question 1 Choose one (4 marks)",
   "Question 1(a) Explain the first method (4 marks)","OR","Question 1(b) Explain the second method (4 marks)"],"questions",[
  {label:"1",page:1,marksHalf:8,chapterId:chapter.id,format:"multi-part",parts:[
   {key:"root",label:"1",format:"multi-part",marksHalf:8,blocks:[{type:"text",text:"Choose one"}]},
   {key:"a",parentKey:"root",label:"1(a)",format:"descriptive",choiceGroup:"method",marksHalf:8,blocks:[{type:"text",text:"Explain the first method"}]},
   {key:"b",parentKey:"root",label:"1(b)",format:"descriptive",choiceGroup:"method",marksHalf:8,blocks:[{type:"text",text:"Explain the second method"}]},
  ]},
 ],{paper:{durationMinutes:10,offeredMarksHalf:16,attemptableMarksHalf:8,instructions:[{type:"instruction",text:"Answer either alternative."}],
  sections:[],questionOrder:["1"]}});
 const choiceStatus=(await publication.status(actor,choicePaper.id))[0];
 assert.equal(choiceStatus.state,"indexed",JSON.stringify(choiceStatus.report));
 assert.equal(choiceStatus.report.indexed,1);
 assert.equal(choiceStatus.report.readiness.weightage,true);
 const readWeightage=await weightageReader(db);
 const {report}=await readWeightage({level:"intermediate",scheme:preparedInput.schemeId,subject:"Advanced Accounting",
  source:"RTP",range:"all",attempt:preparedInput.attemptId.replace("2026-05","2026-01"),from:"",to:"",target:"",chapter:""});
 assert.equal(report.complete,1);
 assert.equal(report.total,16);
 assert.equal(report.papers[0].offered,16);
 assert.equal(report.papers[0].attemptable,8);
 assert.equal(report.papers[0].compulsory,0);
 assert.equal(report.rows[0].name,"Mixed / unallocated chapter");
 const priorityInputs=async()=>JSON.parse((await db.prepare(`SELECT inputs_json FROM cp_intelligence_score_runs
  WHERE question_id=? AND question_revision=? AND score_kind='priority' ORDER BY calculated_at DESC,rowid DESC LIMIT 1`)
  .bind(casePin.id,casePin.revision).first()).inputs_json);
 const beforeSelection=await priorityInputs();
 const selectionInstruction="Answer any two of Questions 1, 2 and 3.";
 const selectionItems=[4,6,10,2].map((marksHalf,index)=>{
  const label=String(index+1);
  const prompt="Explain method "+label;
  return {label,page:1,marksHalf,chapterId:chapter.id,format:"descriptive",
   parts:[{key:"root",label,format:"descriptive",marksHalf,blocks:[{type:"text",text:prompt}]}]};
 });
 const selectionAttempt=preparedInput.attemptId.replace("2026-05","2026-01");
 const selection=await upload({...preparedInput,attemptId:selectionAttempt,
  filename:preparedInput.filename.replace("2026-05-PYQ","2026-01-PYQ")},
  [selectionInstruction,...selectionItems.map(({label,marksHalf})=>`Question ${label} Explain method ${label} (${marksHalf/2} marks)`)],"questions",
  selectionItems,{paper:{durationMinutes:10,offeredMarksHalf:22,attemptableMarksHalf:18,
   choices:[{labels:["1","2","3"],choose:2,instructionIndex:0}],
   instructions:[{type:"instruction",text:selectionInstruction}],sections:[],questionOrder:["1","2","3","4"]}});
 const selectionStatus=(await publication.status(actor,selection.id))[0];
 assert.equal(selectionStatus.state,"indexed",JSON.stringify(selectionStatus.report));
 assert.equal(selectionStatus.report.readiness.weightage,true);
 const selectionWeightage=await readWeightage({level:"intermediate",scheme:preparedInput.schemeId,subject:"Advanced Accounting",
  source:"PYQ",range:"all",attempt:selectionAttempt,from:"",to:"",target:"",chapter:""});
 const totals=selectionWeightage.report.papers[0];
 assert.deepEqual([totals.offered,totals.compulsory,totals.attemptable],[22,2,18]);
 assert.equal(await db.prepare("SELECT state FROM cp_test_papers WHERE test_id=?").bind(selection.fileId).first(),null);
 const refresh=createQuestionIntelligence({db,now:()=>new Date(Date.now()+25*60*60*1000)});
 await refresh.refreshPriority(actor);
 const afterSelection=await priorityInputs();
 assert.ok(afterSelection.coverage.documents.some(row=>row.file_id===selection.fileId));
 assert.ok(afterSelection.coverage.documents.some(row=>row.file_id===correction.fileId));
 assert.ok(!afterSelection.coverage.documents.some(row=>row.file_id===paper.fileId));
 assert.equal(afterSelection.syllabusImportance,beforeSelection.syllabusImportance);
 assert.equal(afterSelection.evidence,beforeSelection.evidence);
 const {document}=await repository.metadata(actor,paper.id);
 await repository.transition(actor,paper.id,{stage:"archived",expectedGeneration:document.generation,evidence:"Fixture withdrawn"});
 const afterWithdrawal=createQuestionIntelligence({db,now:()=>new Date(Date.now()+50*60*60*1000)});
 await afterWithdrawal.refreshPriority(actor);
 assert.ok(!(await priorityInputs()).coverage.documents.some(row=>row.file_id===correction.fileId));
 assert.ok((await publication.status(actor,paper.id)).every(job=>job.state==="withdrawn"));
 assert.equal(await publicQuestion(),null);
 assert.ok(await db.prepare("SELECT question_id FROM question_versions WHERE question_id=? AND state='published'").bind(original.id).first());

});
