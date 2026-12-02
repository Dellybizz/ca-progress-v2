import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";
import { createDocumentRepository } from "../lib/academic/repository/service.mjs";

const fixtureSql = ["0001_phase2_platform", "0002_phase2_billing_mentor_catalog", "0099_curated_resource_library",
  "0100_question_bank", "0101_test_centre", "0105_centre_revision", "0107_curated_archive_controls", "0108_resource_ai_usage",
  "0109_academic_repository_foundation", "0110_document_repository"];
const staff = { id: "staff", capabilities: ["academic.read", "academic.edit", "academic.publish"] };
const editor = { id: "editor", capabilities: ["academic.read", "academic.edit"] };
const student = { id: "student", capabilities: [] };
const schemeId = "intermediate.new-scheme";
const details = { identityKey: "fixture:paper-1:2026-05:pyq", schemeId, paperId: schemeId + ".p1",
  taxonomyRevisionId: schemeId + ".bos-2026-05.r1", attemptId: schemeId + ":2026-05",
  sourceType: "PYQ", kind: "question-paper", originalDesignation: "May 2026", paperLabel: "Paper 1",
  officialUrl: "https://example.org/fixture/original.pdf" };

function sample(label = "original") {
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 210 297] >>",
  ];
  let pdf = `%PDF-1.4\n%${label}\n`;
  const offsets = [];
  for (const [index, object] of objects.entries()) {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += "xref\n0 4\n0000000000 65535 f \n";
  for (const offset of offsets) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return { bytes: new TextEncoder().encode(pdf), filename: "sample.pdf", pageCount: 1 };
}

async function fixture(t) {
  let db;
  let bucket;
  let sqlDb;
  if (process.env.CA_REPOSITORY_MINIFLARE) {
    const { Miniflare, convertV4MiniflareOptions } = await import(process.env.CA_REPOSITORY_MINIFLARE);
    const worker = new Miniflare(convertV4MiniflareOptions({ workers: [{ name: "repository-test", modules: true, script: "export default {}",
      compatibilityDate: "2026-01-01", d1Databases: ["DB"], r2Buckets: ["FILES"] }] }));
    t.after(() => worker.dispose());
    db = await worker.getD1Database("DB", "repository-test");
    bucket = await worker.getR2Bucket("FILES", "repository-test");
  } else {
    sqlDb = new DatabaseSync(":memory:");
    t.after(() => sqlDb.close());
    sqlDb.exec("PRAGMA foreign_keys=ON");
    db = {
      prepare(sql) {
        return { bind(...params) {
          const statement = sqlDb.prepare(sql);
          return {
            run: async () => ({ meta: { changes: statement.run(...params).changes } }),
            first: async () => statement.get(...params) ?? null,
            all: async () => ({ results: statement.all(...params) }),
          };
        } };
      },
      async batch(statements) {
        sqlDb.exec("BEGIN");
        try {
          const results = [];
          for (const statement of statements) results.push(await statement.run());
          sqlDb.exec("COMMIT");
          return results;
        } catch (error) {
          sqlDb.exec("ROLLBACK");
          throw error;
        }
      },
    };
    const files = new Map();
    bucket = {
      async put(key, bytes, options) {
        assert.equal(options.onlyIf.get("if-none-match"), "*");
        if (files.has(key)) return null;
        const checksum = await crypto.subtle.digest("SHA-256", bytes);
        const file = { bytes: bytes.slice(), size: bytes.length, checksums: { sha256: checksum } };
        files.set(key, file);
        return file;
      },
      async head(key) { return files.get(key) ?? null; },
      async get(key) {
        const file = files.get(key);
        return file ? { ...file, body: new Blob([file.bytes]).stream() } : null;
      },
    };
  }
  for (const name of fixtureSql) {
    const sql = readFileSync(new URL(`../d1/migrations/${name}.sql`, import.meta.url), "utf8");
    if (sqlDb) sqlDb.exec(sql);
    else {
      // These fixture migrations contain triggers and multiline statements.
      const response = await db.withSession().prepare("PRAGMA foreign_keys").first();
      assert.equal(response.foreign_keys, 1);
      await db.batch(splitMigration(sql).map(statement => db.prepare(statement)));
    }
  }
  await db.batch(taxonomySeed().map(({ sql, params }) => db.prepare(sql).bind(...params)));
  return { repository: createDocumentRepository({ db, bucket }), db, bucket };
}

function splitMigration(sql) {
  const statements = [];
  let pending = "";
  for (const line of sql.split("\n")) {
    if (!line.trim() || line.trimStart().startsWith("--")) continue;
    pending += line + "\n";
    if (/;\s*$/.test(line) && (!/^CREATE TRIGGER/i.test(pending.trim()) || /\bEND;\s*$/i.test(line))) {
      statements.push(pending);
      pending = "";
    }
  }
  assert.equal(pending, "");
  return statements;
}

async function move(repository, id, stage, releaseFileId, actor = staff, editionReview) {
  const { document } = await repository.metadata(staff, id);
  await repository.transition(actor, id, { stage, releaseFileId, editionReview, evidence: "Fixture review evidence",
    expectedGeneration: document.generation });
}

async function rights(repository, id, state, adaptationAllowed = false) {
  const { document } = await repository.metadata(staff, id);
  await repository.setRights(staff, id, { state, adaptationAllowed, evidence: "Synthetic sample grant",
    expectedGeneration: document.generation });
}

test("imports, deduplicates, retrieves and versions an authorized original and links answers", async t => {
  const { repository } = await fixture(t);
  const id = await repository.discover(staff, details);
  assert.equal(await repository.discover(staff, details), id);
  await assert.rejects(repository.discover(student, details), { status: 403 });
  await assert.rejects(repository.importFile(staff, id, sample()), { status: 403 });
  await rights(repository, id, "authorized");
  await assert.rejects(repository.importFile(student, id, sample()), { status: 403 });
  await assert.rejects(repository.importFile(staff, id, { ...sample(), filename: "../sample.pdf" }), { status: 400 });
  await assert.rejects(repository.importFile(staff, id, { ...sample(), bytes: new Uint8Array(0) }), { status: 400 });
  await assert.rejects(repository.importFile(staff, id, { ...sample(), bytes: new Uint8Array(12 * 1024 * 1024 + 1) }), { status: 400 });
  await assert.rejects(repository.importFile(staff, id, { ...sample(), bytes: new TextEncoder().encode("fake") }), { status: 400 });
  const [first, repeated] = await Promise.all([repository.importFile(staff, id, sample()), repository.importFile(staff, id, sample())]);
  assert.equal(repeated, first);
  await assert.rejects(repository.retrieve(student, id), { status: 404 });
  await assert.rejects(repository.retrieve(null, id, { fileId: first }), { status: 404 });
  const result = await repository.retrieve(editor, id);
  assert.deepEqual(new Uint8Array(await new Response(result.body).arrayBuffer()), sample().bytes);
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
  const next = await repository.importFile(staff, id, sample("corrected"));
  const meta = await repository.metadata(staff, id);
  assert.deepEqual(meta.files.map(file => file.revision), [1, 2]);
  assert.equal(meta.document.current_original_id, next);
  const answer = await repository.discover(staff, { ...details, identityKey: "fixture:answer", kind: "answer", sourceType: "SA" });
  await rights(repository, answer, "authorized");
  await assert.rejects(repository.importFile(staff, answer, sample()), { status: 409 });
  await repository.linkDocuments(staff, answer, id, "suggested_answer_to");
  await repository.linkDocuments(staff, answer, id, "suggested_answer_to");
  assert.equal((await repository.metadata(staff, id)).relationships.length, 1);
});

test("gates an edition on independent rights, academic review and a pinned release file", async t => {
  const { repository } = await fixture(t);
  const id = await repository.discover(staff, details);
  await rights(repository, id, "authorized");
  const original = await repository.importFile(editor, id, sample());
  const edition = { ...sample("edition"), role: "edition", originalFileId: original };
  await assert.rejects(repository.importFile(editor, id, edition), { status: 403 });
  await rights(repository, id, "authorized", true);
  const file = await repository.importFile(editor, id, edition);
  await assert.rejects(move(repository, id, "verified"), { status: 409 });
  await move(repository, id, "under-review");
  await move(repository, id, "verified");
  await assert.rejects(move(repository, id, "approved", file, editor), { status: 403 });
  await assert.rejects(move(repository, id, "approved", file), /complete rendered visual audit/);
  const { files } = await repository.metadata(staff, id);
  const editionFile = files.find(entry => entry.id === file);
  const checks = Object.fromEntries(["academicStructure","spacingAndMargins","pagination","cover","cornerWatermark",
    "backgroundWatermark","originalLink","attribution","publicationRights"].map(check => [check,true]));
  const review = {sha256:editionFile.sha256,renderedPages:editionFile.page_count,auditReference:"fixture report",checks};
  await assert.rejects(move(repository, id, "approved", file, staff, {...review,sha256:"wrong"}), /exact file/);
  await move(repository, id, "approved", file, staff, review);
  await assert.rejects(repository.retrieve(student, id), { status: 404 });
  await move(repository, id, "published");
  assert.equal((await repository.retrieve(student, id)).filename, "sample.pdf");
  assert.equal((await repository.retrieve(student, id, { original: true })).officialUrl, details.officialUrl);
  await assert.rejects(repository.retrieve(student, id, { fileId: original }), { status: 404 });
  await rights(repository, id, "link-only");
  await assert.rejects(repository.retrieve(student, id), { status: 404 });
  await assert.rejects(repository.transition(staff, id, { stage: "verified", evidence: "stale", expectedGeneration: 0 }), { status: 409 });
});

test("publishes a link-only record without uploading or exposing a file", async t => {
  const { repository } = await fixture(t);
  const id = await repository.discover(staff, details);
  await rights(repository, id, "link-only");
  await assert.rejects(repository.importFile(staff, id, sample()), { status: 403 });
  await move(repository, id, "under-review");
  await move(repository, id, "verified");
  await move(repository, id, "approved");
  await move(repository, id, "published");
  assert.deepEqual(await repository.retrieve(null, id), { officialUrl: details.officialUrl });
  assert.equal((await repository.metadata(staff, id)).files.length, 0);
  await move(repository, id, "archived");
  await assert.rejects(repository.retrieve(null, id), { status: 404 });
});

test("recovers a private object after an interrupted metadata commit and records extraction lineage", async t => {
  const { repository, db, bucket } = await fixture(t);
  const id = await repository.discover(staff, details);
  await rights(repository, id, "authorized");
  const interrupted = createDocumentRepository({
    bucket,
    db: { prepare: db.prepare.bind(db), async batch() { throw new Error("Interrupted commit"); } },
  });
  await assert.rejects(interrupted.importFile(staff, id, sample()), /Interrupted commit/);
  assert.equal((await repository.metadata(staff, id)).files.length, 0);
  await assert.rejects(repository.retrieve(null, id), { status: 404 });
  const original = await repository.importFile(staff, id, sample());
  await assert.rejects(move(repository, id, "extracted"), /Extraction artifact required/);
  const assetArchive = new Uint8Array(Buffer.from(
    "UEsDBBQAAAAAAAAAIQBDv6ajAgAAAAIAAAANAAAAbWFuaWZlc3QuanNvbnt9UEsBAhQDFAAAAAAAAAAhAEO/pqMCAAAAAgAAAA0AAAAAAAAAAAAAAIABAAAAAG1hbmlmZXN0Lmpzb25QSwUGAAAAAAEAAQA7AAAALQAAAAAA", "base64"));
  const extraction = await repository.importFile(staff, id, { bytes: assetArchive,
    filename: "assets.zip", role: "extraction", originalFileId: original });
  await move(repository, id, "extracted");
  const metadata = await repository.metadata(staff, id);
  assert.equal(metadata.document.stage, "extracted");
  assert.equal(metadata.files.find(file => file.id === extraction).derived_from_file_id, original);
  assert.deepEqual(metadata.hierarchy.map(node => node.kind), ["course", "scheme", "group", "paper"]);
});
