import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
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
  "0100_question_bank", "0101_test_centre", "0105_centre_revision", "0107_curated_archive_controls",
  "0108_resource_ai_usage", "0109_academic_repository_foundation", "0110_document_repository", "0111_ingestion_review"]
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
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? { size: bytes.byteLength, body: new Blob([bytes]).stream() } : null;
    },
  };
  return { sql, db, repository: createDocumentRepository({ db, bucket }) };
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
