import { approvedEditionMatches, editionReviewEvidence } from "./edition-review.mjs";
import { DOCUMENT_STORAGE, documentObjectKey, putImmutable } from "./storage.mjs";

const transitions = {
  discovered: ["rejected", "archived"],
  imported: ["extracted", "under-review", "rejected", "archived"],
  extracted: ["under-review", "rejected", "archived"],
  "under-review": ["verified", "rejected", "archived"],
  verified: ["approved", "under-review", "rejected", "archived"],
  approved: ["published", "under-review", "rejected", "archived"],
  published: ["archived", "superseded"],
  rejected: ["under-review", "archived"],
  archived: [],
  superseded: [],
};

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}

function requireCapability(actor, capability) {
  if (!actor?.id || !actor.capabilities?.includes(capability)) fail("Repository access denied", 403);
}

function required(value, label, maximum = 512) {
  if (typeof value !== "string" || !value.trim() || value.length > maximum) fail(`Invalid ${label}`);
  return value.trim();
}

function optional(value, label, maximum) {
  return value == null ? null : required(value, label, maximum);
}

function officialUrl(value) {
  if (value == null) return null;
  let url;
  try { url = new URL(required(value, "official URL", 4096)); } catch { fail("Invalid official URL"); }
  if (url.protocol !== "https:" || url.username || url.password) fail("Invalid official URL");
  return url.href;
}

function publicationDate(value) {
  if (value == null) return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) fail("Invalid publication date");
  const parsed = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== value) fail("Invalid publication date");
  return value;
}

function inspectPayload(role, filename, bytes) {
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > DOCUMENT_STORAGE.maxPdfBytes) fail("Invalid file size");
  if (/[\\/\u0000-\u001f\u007f]/.test(filename)) fail("Invalid filename");
  if (role === "extraction") {
    if (!/\.zip$/i.test(filename) || bytes[0] !== 80 || bytes[1] !== 75 || bytes[2] !== 3 || bytes[3] !== 4) fail("Invalid asset archive");
    return "application/zip";
  }
  const decoder = new TextDecoder();
  if (!/\.pdf$/i.test(filename) || !/^%PDF-\d\.\d[\r\n]/.test(decoder.decode(bytes.subarray(0, 12)))
    || !/%%EOF\s*$/.test(decoder.decode(bytes.subarray(-1024)))) fail("Invalid PDF");
  return "application/pdf";
}

/** Server-side only. Actors come from authenticated authorization context, never request data. */
export function createDocumentRepository({ db, bucket }) {
  const query = (sql, ...params) => db.prepare(sql).bind(...params);
  const row = (sql, ...params) => query(sql, ...params).first();
  const getState = id => row(`SELECT d.*,s.stage,s.generation,s.current_original_id,s.approved_file_id,
    s.rights_evidence,s.adaptation_allowed FROM cp_source_documents d JOIN cp_document_repository_state s
    ON s.document_id=d.id WHERE d.id=?`, id);
  async function requireDocument(id) {
    const document = await getState(id);
    if (!document) fail("Document unavailable", 404);
    return document;
  }

  async function discover(actor, input) {
    requireCapability(actor, "academic.edit");
    const identity = required(input.identityKey, "source identity");
    const source = await row("SELECT * FROM cp_source_types WHERE code=?", input.sourceType);
    if (!source) fail("Unknown source type");
    if (!["question-paper", "answer", "combined", "reference"].includes(input.kind)) fail("Invalid document kind");
    const section = input.sectionId ?? null;
    if (section !== null && !await row(`SELECT 1 FROM cp_taxonomy_memberships m JOIN cp_taxonomy_nodes n ON n.id=m.node_id
      WHERE m.revision_id=? AND m.node_id=? AND m.parent_id=? AND n.kind='section'`, input.taxonomyRevisionId, section, input.paperId)) {
      fail("Section does not belong to the paper revision");
    }
    const values = [input.taxonomyRevisionId, input.paperId, input.schemeId, input.attemptId ?? null, source.code,
      required(input.originalDesignation, "source designation"), required(input.paperLabel, "paper label"),
      officialUrl(input.officialUrl), publicationDate(input.publicationDate), input.seriesStatus ?? "pending",
      input.seriesNumber ?? null, input.kind, section, optional(input.seriesDesignation, "series designation")];
    const columns = ["taxonomy_revision_id","paper_node_id","scheme_node_id","attempt_id","source_type","original_designation",
      "original_paper_label","official_url","publication_date","series_status","series_number","document_kind",
      "section_node_id","original_series_designation"];
    await db.batch([
      query(`INSERT INTO cp_source_documents(id,identity_key,requires_attempt,supports_series,${columns.join(",")})
        VALUES(?,?,?,?,${columns.map(() => "?").join(",")}) ON CONFLICT(identity_key) DO NOTHING`,
      crypto.randomUUID(), identity, source.requires_attempt, source.supports_series, ...values),
      query(`INSERT INTO cp_document_repository_state(document_id,actor_id,evidence)
        SELECT id,?,'Source discovery' FROM cp_source_documents WHERE identity_key=? AND ${columns.map(c => c + " IS ?").join(" AND ")}
        ON CONFLICT(document_id) DO NOTHING`, actor.id, identity, ...values),
    ]);
    const found = await row("SELECT * FROM cp_source_documents WHERE identity_key=?", identity);
    if (!columns.every((column, i) => found[column] === values[i])) fail("Source identity already has different metadata", 409);
    return found.id;
  }

  async function setRights(actor, id, { state, evidence, adaptationAllowed = false, expectedGeneration }) {
    requireCapability(actor, "academic.publish");
    const document = await requireDocument(id);
    if (document.generation !== expectedGeneration) fail("Document changed during review", 409);
    if (!["pending", "link-only", "authorized"].includes(state) || (adaptationAllowed && state !== "authorized")) fail("Invalid rights decision");
    if (state === "link-only" && !document.official_url) fail("An official URL is required");
    const reference = required(evidence, "rights evidence", 2048);
    const [changed] = await db.batch([
      query(`UPDATE cp_source_documents SET rights_state=? WHERE id=? AND EXISTS(
        SELECT 1 FROM cp_document_repository_state WHERE document_id=? AND generation=?)`, state, id, id, expectedGeneration),
      query(`UPDATE cp_document_repository_state SET rights_evidence=?,adaptation_allowed=?,approved_file_id=NULL,
        stage=CASE WHEN stage IN ('approved','published') THEN 'under-review' ELSE stage END,
        actor_id=?,evidence='Rights decision',generation=generation+1 WHERE document_id=? AND generation=?`,
      reference, adaptationAllowed ? 1 : 0, actor.id, id, expectedGeneration),
    ]);
    if (changed.meta.changes !== 1) fail("Document changed during review", 409);
  }

  async function importFile(actor, id, input) {
    requireCapability(actor, "academic.edit");
    const document = await requireDocument(id);
    const role = input.role ?? "original";
    if (!["original", "edition", "extraction"].includes(role)) fail("Invalid file role");
    const filename = required(input.filename, "filename", 255);
    const contentType = inspectPayload(role, filename, input.bytes);
    const bytes = new Uint8Array(input.bytes);
    const pageCount = input.pageCount ?? null;
    if (pageCount !== null && (role === "extraction" || !Number.isSafeInteger(pageCount) || pageCount < 1)) fail("Invalid page count");
    if (document.rights_state !== "authorized" || (role === "edition" && !document.adaptation_allowed)) fail("File rights are unavailable", 403);
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), n => n.toString(16).padStart(2, "0")).join("");
    const parent = input.originalFileId ?? null;
    const duplicates = () => role === "original"
      ? row(`SELECT * FROM cp_document_files WHERE role='original' AND sha256=? AND (original_filename IS NOT NULL OR document_id=?)
        ORDER BY document_id<>? LIMIT 1`, digest, id, id)
      : row("SELECT * FROM cp_document_files WHERE document_id=? AND role=? AND sha256=?", id, role, digest);
    function existingId(file) {
      if (file.document_id !== id || file.derived_from_file_id !== parent) fail("File checksum already registered to a different source", 409);
      return file.id;
    }
    const duplicate = await duplicates();
    if (duplicate) {
      const duplicateId = existingId(duplicate);
      const key = documentObjectKey(role, digest);
      if (duplicate.object_key === key) await putImmutable(bucket, key, bytes, digest, contentType);
      return duplicateId;
    }
    if (document.identity_key.startsWith("prepared:") && await row(
      "SELECT 1 FROM cp_document_files WHERE document_id=? AND role=? AND original_filename=?", id, role, filename)) {
      fail("Changed PDF bytes require a new filename edition", 409);
    }
    if (["archived", "superseded"].includes(document.stage)) fail("Document is closed", 409);
    if (role === "original" ? parent !== null : !parent || parent !== document.current_original_id) fail("Invalid original file reference");
    const key = documentObjectKey(role, digest);
    await putImmutable(bucket, key, bytes, digest, contentType);

    const fileId = crypto.randomUUID();
    try {
      const [inserted] = await db.batch([
        query(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count,derived_from_file_id,original_filename)
          SELECT ?,?,coalesce((SELECT max(revision) FROM cp_document_files WHERE document_id=? AND role=?),0)+1,?,?,?,?,?,?,?
          FROM cp_document_repository_state WHERE document_id=? AND generation=?`,
        fileId, id, id, role, role, digest, key, bytes.byteLength, pageCount, parent, filename, id, document.generation),
        ...(role === "original" ? [query(`UPDATE cp_document_repository_state SET current_original_id=?,approved_file_id=NULL,
          stage='imported',actor_id=?,evidence='Original imported',generation=generation+1 WHERE document_id=? AND generation=?
          AND EXISTS(SELECT 1 FROM cp_document_files WHERE id=?)`, fileId, actor.id, id, document.generation, fileId)] : []),
      ]);
      if (inserted.meta.changes === 1) return fileId;
    } catch (error) {
      const concurrent = await duplicates();
      if (concurrent) return existingId(concurrent);
      throw error;
    }
    const concurrent = await duplicates();
    if (concurrent) return existingId(concurrent);
    fail("Document changed during import. Retry with the same bytes.", 409);
  }

  async function transition(actor, id, { stage, evidence, releaseFileId = null, expectedGeneration, editionReview = null }) {
    requireCapability(actor, ["approved", "published", "archived", "superseded"].includes(stage) ? "academic.publish" : "academic.edit");
    const document = await requireDocument(id);
    if (document.generation !== expectedGeneration) fail("Document changed during review", 409);
    if (document.identity_key.startsWith("prepared:") && document.identity_key.split(":")[3] === "AI-DRAFT"
      && ["approved", "published"].includes(stage)) fail("AI drafts cannot be approved for publication", 403);
    const linkOnly = document.rights_state === "link-only" && document.official_url;
    const linkReview = document.stage === "discovered" && stage === "under-review" && linkOnly;
    if (!transitions[document.stage].includes(stage) && !linkReview) fail("Invalid lifecycle transition", 409);
    if (stage === "extracted" && !await row("SELECT 1 FROM cp_document_files WHERE role='extraction' AND derived_from_file_id=?", document.current_original_id)) {
      fail("Extraction artifact required");
    }
    if (stage === "verified" && !linkOnly && !document.current_original_id) fail("Original file required");
    let release = null;
    let reviewEvidence = required(evidence, "review evidence", 2048);
    if (stage === "approved" || stage === "published") {
      release = stage === "published" ? document.approved_file_id : releaseFileId;
      if (linkOnly) {
        if (release) fail("Link-only records cannot release files");
      } else {
        if (document.rights_state !== "authorized" || !document.rights_evidence || !release) fail("Release requires recorded rights and a file", 403);
        const file = await row("SELECT * FROM cp_document_files WHERE id=? AND document_id=?", release, id);
        if (!file || (file.id !== document.current_original_id && !(file.role === "edition"
          && file.derived_from_file_id === document.current_original_id && document.adaptation_allowed && document.official_url))) fail("Invalid release file");
        if (file.role === "edition") {
          if (stage === "approved") reviewEvidence = editionReviewEvidence(file, editionReview, reviewEvidence);
          else {
            const approval = await row(`SELECT evidence FROM cp_document_repository_events WHERE document_id=?
              AND generation=? AND stage='approved' AND release_file_id=?`, id, expectedGeneration, release);
            if (!approval || !approvedEditionMatches(approval.evidence, file)) fail("Edition visual approval is missing", 409);
          }
        }
      }
    }
    const result = await query(`UPDATE cp_document_repository_state SET stage=?,approved_file_id=?,
      actor_id=?,evidence=?,generation=generation+1 WHERE document_id=? AND generation=? RETURNING generation`,
    stage, release, actor.id, reviewEvidence, id, expectedGeneration).first();
    if (!result) fail("Document changed during review", 409);
  }

  async function retrieve(actor, id, { fileId = null, original = false } = {}) {
    const document = await requireDocument(id);
    const staff = actor?.id && actor.capabilities?.includes("academic.read");
    // Publication selects one file. The source button can use the official URL.
    if (!staff && (document.stage !== "published" || fileId)) fail("Document unavailable", 404);
    if ((!staff && original) || document.rights_state === "link-only") {
      if (document.official_url) return { officialUrl: document.official_url };
      fail("Original link unavailable", 404);
    }
    const selected = fileId ?? (staff && (original || document.stage !== "published")
      ? document.current_original_id : document.approved_file_id);
    if (!selected || (!staff && document.rights_state !== "authorized")) fail("Document unavailable", 404);
    const file = await row("SELECT * FROM cp_document_files WHERE id=? AND document_id=?", selected, id);
    if (!file || (file.role === "edition" && !document.adaptation_allowed) || document.rights_state !== "authorized") {
      fail("Document unavailable", 404);
    }
    if (!file.original_filename || file.object_key !== documentObjectKey(file.role, file.sha256)) fail("Document unavailable", 404);
    const object = await bucket.get(file.object_key);
    if (!object || object.size !== file.byte_count) fail("Repository object unavailable", 503);
    if ((await getState(id))?.generation !== document.generation) {
      await object.body.cancel();
      fail("Document unavailable", 404);
    }
    return { body: object.body, size: file.byte_count, sha256: file.sha256,
      pageCount: file.page_count, filename: file.original_filename, revision: file.revision,
      contentType: file.role === "extraction" ? "application/zip" : "application/pdf" };
  }

  async function linkDocuments(actor, source, target, relationship) {
    requireCapability(actor, "academic.edit");
    const [from, to] = await Promise.all([requireDocument(source), requireDocument(target)]);
    if (relationship === "suggested_answer_to" && (!["answer","combined"].includes(from.document_kind)
      || !["question-paper","combined"].includes(to.document_kind) || from.paper_node_id !== to.paper_node_id
      || from.attempt_id !== to.attempt_id)) fail("Answer and question paper do not match");
    await query(`INSERT INTO cp_document_relationships(source_id,target_id,relationship)
      VALUES(?,?,?) ON CONFLICT(source_id,target_id,relationship) DO NOTHING`, source, target, relationship).run();
  }

  async function metadata(actor, id) {
    requireCapability(actor, "academic.read");
    const document = await requireDocument(id);
    const [files, relationships, hierarchy] = await Promise.all([
      query(`SELECT id,revision,role,sha256,byte_count,page_count,original_filename,derived_from_file_id
        FROM cp_document_files WHERE document_id=? ORDER BY role,revision`, id).all(),
      query(`SELECT source_id,target_id,relationship FROM cp_document_relationships
        WHERE source_id=? OR target_id=?`, id, id).all(),
      query(`WITH RECURSIVE lineage(node_id,parent_id,label) AS (
        SELECT node_id,parent_id,label FROM cp_taxonomy_memberships WHERE revision_id=? AND node_id=?
        UNION ALL SELECT m.node_id,m.parent_id,m.label FROM cp_taxonomy_memberships m JOIN lineage l ON m.node_id=l.parent_id
          WHERE m.revision_id=?
      ) SELECT l.node_id,l.label,n.kind FROM lineage l JOIN cp_taxonomy_nodes n ON n.id=l.node_id ORDER BY n.kind_rank`,
      document.taxonomy_revision_id, document.section_node_id ?? document.paper_node_id, document.taxonomy_revision_id).all(),
    ]);
    return { document, files: files.results, relationships: relationships.results, hierarchy: hierarchy.results };
  }

  return Object.freeze({ discover, setRights, importFile, transition, retrieve, linkDocuments, metadata });
}
