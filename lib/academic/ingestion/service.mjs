import { parsePages, matchAnswers } from "./parse.mjs";
import { validateExtraction } from "./validate.mjs";
import { confirmedBoundaries, excludeDecorations } from "./prepared.mjs";

const VERSION = "native-layout-v1";
const MAX_FAILURES = 3;
const LEASE_MS = 120_000;
const activeInput = `EXISTS(SELECT 1 FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
  JOIN cp_document_repository_state s ON s.document_id=d.id
  WHERE f.id=? AND f.role='original' AND d.rights_state='authorized' AND s.current_original_id=f.id
  AND s.stage NOT IN ('archived','superseded','rejected'))`;

function need(actor, capability) {
  if (!actor?.id || !actor.capabilities?.includes(capability)) throw new Error("Ingestion access denied");
}

function encode(value) {
  const json = JSON.stringify(value);
  if (new TextEncoder().encode(json).length > 650_000) throw new Error("Extraction exceeds review payload limit");
  return json;
}

export function createIngestionService({ db, repository, extractor, now = Date.now, pipelineVersion = VERSION }) {
  const query = (sql, ...parameters) => db.prepare(sql).bind(...parameters);
  const row = (sql, ...parameters) => query(sql, ...parameters).first();
  const job = id => row("SELECT * FROM cp_ingestion_jobs WHERE id=?", id);
  const verified = id => row(`SELECT f.id,f.document_id,f.page_count,f.sha256,d.attempt_id,d.source_type,d.document_kind,
    d.identity_key,d.paper_node_id,d.scheme_node_id,d.original_designation,d.original_paper_label,
    d.official_url,d.publication_date,d.original_series_designation,d.series_number
    FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id WHERE f.id=? AND ${activeInput}`, id, id);

  async function enqueue(actor, fileId, options = {}) {
    need(actor, "academic.edit");
    const paper = await verified(fileId);
    const prepared = paper?.identity_key.startsWith("prepared:");
    if (!paper || !(prepared ? ["question-paper","answer"] : ["question-paper","combined"]).includes(paper.document_kind)) throw new Error("Current authorized academic PDF required");
    if (!prepared && options.boundaries) throw new Error("Boundaries require a registered prepared document");
    const boundaries = prepared ? confirmedBoundaries(options.boundaries, paper.document_kind, options.boundaries?.pageCount) : null;
    if (boundaries && paper.page_count !== null && boundaries.pageCount !== paper.page_count) throw new Error("Confirmed page count differs from PDF");
    const answerFileId = options.answerFileId ?? null;
    if (prepared && answerFileId) throw new Error("Register and extract prepared answers independently");
    if (answerFileId) {
      const answer = await verified(answerFileId);
      if (!answer || !await row(`SELECT 1 FROM cp_document_relationships
        WHERE source_id=? AND target_id=? AND relationship='suggested_answer_to'`, answer.document_id, paper.document_id)) {
        throw new Error("Linked authorized answer required");
      }
    }
    const settings = encode({ ...(boundaries ? { boundaries } : {}), answerFileId, expectedQuestionLabels: options.expectedQuestionLabels ?? null,
      expectedMarksHalf: options.expectedMarksHalf ?? null, requireAnswers: options.requireAnswers ?? Boolean(answerFileId) });
    await query(`INSERT INTO cp_ingestion_jobs(id,file_id,pipeline_version,state,options_json)
      VALUES(?,?,?,'queued',?) ON CONFLICT(file_id,pipeline_version) DO NOTHING`, crypto.randomUUID(), fileId, pipelineVersion, settings).run();
    const found = await row("SELECT id,options_json FROM cp_ingestion_jobs WHERE file_id=? AND pipeline_version=?", fileId, pipelineVersion);
    if (found.options_json !== settings) throw new Error("Existing job has different pinned inputs");
    return found.id;
  }

  async function recordFailure(run, code) {
    const attempt = run.retry_count + 1;
    await db.batch([
      query(`INSERT INTO cp_ingestion_errors(job_id,failure_number,checkpoint,code)
        SELECT j.id,(SELECT COALESCE(MAX(failure_number),0)+1 FROM cp_ingestion_errors WHERE job_id=j.id),
          j.checkpoint,? FROM cp_ingestion_jobs j WHERE j.id=? AND j.lease_token=?`, code, run.id, run.lease_token),
      query(`UPDATE cp_ingestion_jobs SET retry_count=?,state=?,last_error_code=?,lease_token=NULL,lease_until_ms=NULL,
        updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_token=?`,
      attempt, attempt >= MAX_FAILURES ? "failed" : "queued", code, run.id, run.lease_token),
    ]);
  }

  async function load(actor, source) {
    const object = await repository.retrieve(actor, source.document_id, { fileId: source.id });
    const bytes = await new Response(object.body).arrayBuffer();
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)), n => n.toString(16).padStart(2, "0")).join("");
    if (digest !== source.sha256) throw new Error("Source checksum mismatch");
    return bytes;
  }

  async function runNext(actor) {
    need(actor, "academic.read");
    need(actor, "academic.edit");
    const expired = await row(`SELECT * FROM cp_ingestion_jobs WHERE pipeline_version=? AND state='running'
      AND lease_until_ms<=? ORDER BY lease_until_ms LIMIT 1`, pipelineVersion, now());
    if (expired) await recordFailure(expired, "LEASE_EXPIRED");
    const token = crypto.randomUUID();
    const run = await row(`UPDATE cp_ingestion_jobs SET state='running',lease_token=?,lease_until_ms=?,updated_at=CURRENT_TIMESTAMP
      WHERE id=(SELECT id FROM cp_ingestion_jobs WHERE pipeline_version=? AND state='queued' ORDER BY updated_at,id LIMIT 1)
      RETURNING *`, token, now() + LEASE_MS, pipelineVersion);
    if (!run) return null;
    let phase = "SOURCE_UNAVAILABLE";
    try {
      const options = JSON.parse(run.options_json);
      const checkpoint = JSON.parse(run.checkpoint);
      const paper = await verified(run.file_id);
      const answer = options.answerFileId ? await verified(options.answerFileId) : null;
      if (!paper || (options.answerFileId && !answer)) throw new Error("Source unavailable");
      const sources = answer ? { paper, answer } : { paper };
      for (const [role, source] of Object.entries(sources)) {
        const progress = checkpoint[role];
        if (!progress || progress.next <= progress.count) {
          const bytes = await load(actor, source);
          phase = "EXTRACTION_FAILED";
          const page = progress ? await extractor.page(bytes, progress.next) : null;
          const selected = page && options.boundaries ? excludeDecorations(page) : page;
          if (page && page.page !== progress.next) throw new Error("Wrong extracted page");
          if (selected) checkpoint[role].next = options.boundaries && role === "paper"
            ? options.boundaries.extraction.find(number => number > selected.page) ?? progress.count + 1
            : progress.next + 1;
          else {
            const { pageCount } = await extractor.inspect(bytes);
            if (!Number.isInteger(pageCount) || pageCount < 1 || pageCount > 300
              || (source.page_count !== null && source.page_count !== pageCount)) throw new Error("Unexpected page count");
            if (options.boundaries && pageCount !== options.boundaries.pageCount) throw new Error("Confirmed page count differs from PDF");
            checkpoint[role] = { count: pageCount, next: options.boundaries?.extraction[0] ?? 1 };
          }
          await db.batch([
            ...(selected ? [query(`INSERT INTO cp_ingestion_pages(job_id,input_role,page,extraction_json)
              SELECT id,?,?,? FROM cp_ingestion_jobs WHERE id=? AND lease_token=?
              ON CONFLICT(job_id,input_role,page) DO NOTHING`, role, selected.page, encode(selected), run.id, token)] : []),
            query(`UPDATE cp_ingestion_jobs SET checkpoint=?,state='queued',lease_token=NULL,lease_until_ms=NULL,
              last_error_code=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND lease_token=?`, encode(checkpoint), run.id, token),
          ]);
          return { id: run.id, state: "queued" };
        }
      }
      phase = "VALIDATION_FAILED";
      const stored = (await query("SELECT * FROM cp_ingestion_pages WHERE job_id=? ORDER BY page", run.id).all()).results;
      const pages = role => stored.filter(record => record.input_role === role).map(record => JSON.parse(record.extraction_json));
      const paperPages = pages("paper");
      const extracted = parsePages(paperPages,{sparseAnswer:paper.document_kind==='answer' && Boolean(options.boundaries)});
      const answerPages = pages("answer");
      const parsedAnswers = answer ? parsePages(answerPages) : null;
      const data = { sources, pages: paperPages, answerPages, paper: extracted, answers: parsedAnswers,
        ...(options.boundaries ? { boundaries: options.boundaries } : {}),
        mappings: answer ? matchAnswers(extracted, parsedAnswers, answer.id) : [] };
      const issues = issuesFor(data, options, checkpoint);
      const payload = encode(data);
      await db.batch([
        query(`INSERT INTO cp_ingestion_reviews(job_id,baseline_json,draft_json,issues_json)
          SELECT id,?,?,? FROM cp_ingestion_jobs WHERE id=? AND lease_token=?
          ON CONFLICT(job_id) DO NOTHING`, payload, payload, encode(issues), run.id, token),
        query(`UPDATE cp_ingestion_jobs SET state='needs_review',lease_token=NULL,lease_until_ms=NULL,updated_at=CURRENT_TIMESTAMP
          WHERE id=? AND lease_token=?`, run.id, token),
      ]);
      return { id: run.id, state: "needs_review" };
    } catch {
      await recordFailure(run, phase);
      return { id: run.id, state: (await job(run.id)).state, error: phase };
    }
  }

  function issuesFor(data, options, checkpoint, baseline) {
    const issues = validateExtraction(data, { ...options, baseline, expectedPages: checkpoint.paper.count, selectedPages: options.boundaries?.extraction });
    if (data.answers) {
      const answerData = { paper: data.answers, pages: data.answerPages, mappings: [] };
      const answerBaseline = baseline?.answers ? { paper: baseline.answers } : undefined;
      issues.push(...validateExtraction(answerData, { expectedPages: checkpoint.answer.count, baseline: answerBaseline })
        .map(issue => ({ ...issue, id: "answer:" + issue.id })));
    }
    return issues;
  }

  async function listReviews(actor) {
    need(actor, "academic.read");
    return (await query(`SELECT r.job_id,r.revision,r.status,r.issues_json,j.file_id
      FROM cp_ingestion_reviews r JOIN cp_ingestion_jobs j ON j.id=r.job_id
      WHERE r.status='pending' ORDER BY j.updated_at LIMIT 100`).all()).results;
  }

  async function getReview(actor, id) {
    need(actor, "academic.read");
    const found = await row("SELECT * FROM cp_ingestion_reviews WHERE job_id=?", id);
    if (!found) return null;
    const draft = JSON.parse(found.draft_json);
    if (!await verified(draft.sources.paper.id) || (draft.sources.answer && !await verified(draft.sources.answer.id))) {
      throw new Error("Review source unavailable");
    }
    return { revision: found.revision, status: found.status, draft,
      issues: JSON.parse(found.issues_json) };
  }

  async function decide(actor, id, { expectedRevision, action, correctedPaper, correctedAnswers, evidence, resolutions = {} }) {
    need(actor, action === "corrected" ? "academic.edit" : "academic.publish");
    if (!["corrected","approved","rejected"].includes(action) || typeof evidence !== "string" || !evidence.trim()) {
      throw new Error("Recorded academic review required");
    }
    const run = await job(id);
    const review = await row("SELECT * FROM cp_ingestion_reviews WHERE job_id=?", id);
    if (!review || review.status !== "pending" || review.revision !== expectedRevision) throw new Error("Review changed");
    const data = JSON.parse(review.draft_json);
    const baseline = JSON.parse(review.baseline_json);
    if ((correctedPaper || correctedAnswers) && action !== "corrected") throw new Error("Record corrections before approval");
    if (correctedPaper) data.paper = correctedPaper;
    if (correctedAnswers) {
      if (!data.sources.answer) throw new Error("No linked answer to correct");
      data.answers = correctedAnswers;
    }
    if (data.answers) data.mappings = matchAnswers(data.paper, data.answers, data.sources.answer.id);
    const issues = issuesFor(data, JSON.parse(run.options_json), JSON.parse(run.checkpoint), baseline);
    if (action === "approved" && issues.some(issue => issue.blocking || typeof resolutions[issue.id] !== "string" || !resolutions[issue.id].trim())) {
      throw new Error("Resolve extraction issues before approval");
    }
    const guarded = "job_id=? AND revision=? AND status='pending'";
    const revision = expectedRevision + 1;
    const dataJson = encode(data);
    const result = await db.batch([
      query(`INSERT INTO cp_ingestion_review_events(job_id,revision,actor_id,action,evidence)
        SELECT job_id,?,?,?,? FROM cp_ingestion_reviews WHERE ${guarded}
        AND (?<>'approved' OR (${activeInput} AND (? IS NULL OR ${activeInput})))`,
      revision, actor.id, action, encode({ evidence, resolutions }), id, expectedRevision,
      action, run.file_id, data.sources.answer?.id ?? null, data.sources.answer?.id ?? null),
      ...(action === "approved" ? [query(`INSERT INTO cp_ingestion_handoffs(file_id,job_id,approved_json)
        SELECT ?,job_id,? FROM cp_ingestion_review_events WHERE job_id=? AND revision=? AND action='approved'
        ON CONFLICT(file_id) DO UPDATE SET job_id=excluded.job_id,approved_json=excluded.approved_json,
        approved_at=CURRENT_TIMESTAMP`, run.file_id, dataJson, id, revision)] : []),
      query(`UPDATE cp_ingestion_reviews SET status=?,revision=?,draft_json=?,issues_json=? WHERE ${guarded}
        AND EXISTS(SELECT 1 FROM cp_ingestion_review_events WHERE job_id=? AND revision=?)`,
      action === "corrected" ? "pending" : action, revision, dataJson, encode(issues), id, expectedRevision, id, revision),
      query(`UPDATE cp_ingestion_jobs SET state=?,updated_at=CURRENT_TIMESTAMP WHERE id=?
        AND EXISTS(SELECT 1 FROM cp_ingestion_reviews WHERE job_id=? AND revision=? AND status=?)`,
      action === "approved" ? "complete" : action === "rejected" ? "failed" : "needs_review", id, id, revision,
      action === "corrected" ? "pending" : action),
    ]);
    if (!result[0].meta.changes) throw new Error("Review or source changed");
    return revision;
  }

  async function approvedHandoff(actor, id) {
    need(actor,"academic.read");
    const found = await row("SELECT file_id,approved_json FROM cp_ingestion_handoffs WHERE job_id=?",id);
    if (!found || !await verified(found.file_id)) return null;
    const data = JSON.parse(found.approved_json);
    if (data.sources.answer && !await verified(data.sources.answer.id)) return null;
    return { fileId: found.file_id, data };
  }

  async function status(actor, id) {
    need(actor,"academic.read");
    const found = await job(id);
    if (!found) return null;
    const review = await row("SELECT revision,status FROM cp_ingestion_reviews WHERE job_id=?",id);
    const failures = (await query("SELECT failure_number,checkpoint,code FROM cp_ingestion_errors WHERE job_id=? ORDER BY failure_number",id).all()).results;
    return { id, fileId: found.file_id, state: found.state, retryCount: found.retry_count,
      lastError: found.last_error_code, checkpoint: JSON.parse(found.checkpoint), review, failures };
  }

  async function retryFailed(actor, id) {
    need(actor, "academic.publish");
    const found = await job(id);
    if (!found || !await verified(found.file_id)) throw new Error("Active academic input required");
    await query(`UPDATE cp_ingestion_jobs SET state='queued',retry_count=0,last_error_code=NULL,
      updated_at=CURRENT_TIMESTAMP WHERE id=? AND state='failed'
      AND NOT EXISTS (SELECT 1 FROM cp_ingestion_reviews WHERE job_id=? AND status='rejected')`, id, id).run();
  }

  return Object.freeze({ enqueue, runNext, listReviews, getReview, decide, status, approvedHandoff, retryFailed });
}
