import { noOpenStrictTestSql as activeTestLock } from "../assessment/answer-embargo.mjs";
import { blocks, fingerprint, hierarchy, marks, text } from "./content.mjs";

function authorize(actor, capability) {
  if (!actor?.id || !actor.capabilities?.includes(capability)) throw new Error("Question bank access denied");
}

const scenarioKey = ({ id, revision }) => JSON.stringify([id, revision]);
const decode = (json, answer = false) => blocks(JSON.parse(json), answer);
const canonical = value => value && typeof value === "object" && !Array.isArray(value)
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]))
  : Array.isArray(value) ? value.map(canonical) : value;

async function submissionDigest(input) {
  const encoded = new TextEncoder().encode(JSON.stringify(canonical(input)));
  const hash = await crypto.subtle.digest("SHA-256", encoded);
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}


export const officialSource = `EXISTS(SELECT 1 FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
    WHERE f.id=a.official_file_id AND f.role='original' AND d.document_kind IN ('answer','combined')
    AND (f.page_count IS NULL OR p.source_page<=f.page_count)
    AND (d.rights_state='authorized' OR (p.origin='official-reference' AND d.rights_state='link-only' AND d.official_url IS NOT NULL))
    AND EXISTS(SELECT 1 FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
      JOIN cp_document_files original ON original.id=o.original_file_id
      WHERE o.question_id=a.question_id AND o.question_revision=a.question_revision
      AND (original.document_id=d.id OR EXISTS(SELECT 1 FROM cp_document_relationships l WHERE l.source_id=d.id
        AND l.target_id=original.document_id AND l.relationship='suggested_answer_to'))))`;

export const artifactRights = `(artifact.file_id IS NULL OR EXISTS(
    SELECT 1 FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
    WHERE f.id=artifact.file_id AND d.rights_state='authorized'))`;

export function createQuestionBank({ db }) {
  const bind = (sql, ...params) => db.prepare(sql).bind(...params);
  const row = (sql, ...params) => bind(sql, ...params).first();
  const rows = async (sql, ...params) => (await bind(sql, ...params).all()).results;
  const lineage = (revision, nodeId) => rows(`WITH RECURSIVE branch(node_id,parent_id,label) AS (
    SELECT node_id,parent_id,label FROM cp_taxonomy_memberships WHERE revision_id=? AND node_id=?
    UNION ALL SELECT m.node_id,m.parent_id,m.label FROM cp_taxonomy_memberships m JOIN branch b ON m.node_id=b.parent_id WHERE m.revision_id=?
  ) SELECT b.node_id,b.label,n.kind FROM branch b JOIN cp_taxonomy_nodes n ON n.id=b.node_id`, revision, nodeId, revision);

  async function saveScenario(actor, { id = crypto.randomUUID(), revision = 1, content }, {reuseExact=false}={}) {
    authorize(actor, "academic.edit");
    const prompt = blocks(content);
    if (!prompt.length) throw new Error("Scenario requires content");
    const value=JSON.stringify(prompt);
    await bind("INSERT INTO cp_case_versions(scenario_id,revision,state,prompt_blocks) VALUES(?,?,'published',?)"+
      (reuseExact?" ON CONFLICT(scenario_id,revision) DO NOTHING":""),id,revision,value).run();
    if(reuseExact&&value!==(await row("SELECT prompt_blocks FROM cp_case_versions WHERE scenario_id=? AND revision=?",id,revision))?.prompt_blocks){
      throw new Error("Shared scenario version has different content");
    }
    return { id, revision };
  }

  async function describe(input) {
    const pins = new Map();
    for (const part of input.parts ?? []) {
      if (!part.scenario || pins.has(scenarioKey(part.scenario))) continue;
      const scenario = await row("SELECT prompt_blocks FROM cp_case_versions WHERE scenario_id=? AND revision=? AND state='published'",
        part.scenario.id, part.scenario.revision);
      if (scenario) pins.set(scenarioKey(part.scenario), decode(scenario.prompt_blocks));
    }
    const tree = hierarchy(input, { scenarioAvailable: scenario => pins.has(scenarioKey(scenario)) });
    return { ...tree, fingerprint: await fingerprint(tree, scenario => pins.get(scenarioKey(scenario))) };
  }

  async function prepareQuestion(actor, input, {createReserved=false, schemaVersion=null}={}) {
    authorize(actor, "academic.edit");
    const version = await describe(input);
    const path = await lineage(input.taxonomyRevisionId, input.chapterId);
    const nodes = Object.fromEntries(path.map(node => [node.kind, node]));
    if (nodes.chapter?.node_id !== input.chapterId || !nodes.course || !nodes.paper || !nodes.scheme) throw new Error("Invalid chapter association");
    const level = nodes.course.node_id;
    const id = input.id ?? crypto.randomUUID();
    const expected = input.expectedRevision ?? 0;
    const current = await row("SELECT coalesce(max(revision),0) AS revision FROM question_versions WHERE question_id=?", id);
    if (current.revision !== expected || (input.id && !(createReserved && expected===0) && !await row(
      "SELECT 1 FROM cp_question_bank_versions WHERE question_id=? AND revision=?", id, expected))) {
      throw new Error("Question revision changed");
    }
    const revision = expected + 1;
    const statements = [
      bind(`INSERT INTO question_versions(question_id,revision,state,level,subject,chapter,scheme,applicability,difficulty,title,marks_half,content,actor_id,created_at)
        VALUES(?,?,'draft',?,?,?,?,'pending','standard',?,?,?,?,CURRENT_TIMESTAMP)`,
      id, revision, level, nodes.paper.label, nodes.chapter.label, nodes.scheme.label, text(input.title,"question title",400),
      Math.max(1, version.marksHalf ?? 1), JSON.stringify({ structuredBank: true, ...(schemaVersion >= 2 && { schemaVersion }), ...(schemaVersion===3 && {difficultyScore:input.assessment.difficultyScore,estimatedMinutes:input.assessment.estimatedMinutes,timeLengthinessScore:input.assessment.timeLengthinessScore}) }), actor.id),
      bind(`INSERT INTO cp_question_bank_versions(question_id,revision,format,marks_half,taxonomy_revision_id,chapter_node_id,fingerprint)
        VALUES(?,?,?,?,?,?,?)`, id, revision, input.format, version.marksHalf, input.taxonomyRevisionId, input.chapterId, version.fingerprint),
    ];
    for (const part of version.parts) {
      statements.push(bind(`INSERT INTO cp_question_parts(question_id,revision,part_key,depth,parent_key,parent_depth,label,
        ordinal,choice_group,marks_half,prompt_blocks,scenario_id,scenario_revision) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, revision, part.key, part.depth, part.parentKey, part.depth ? part.depth - 1 : null, part.label, part.ordinal,
      part.choiceGroup, part.marksHalf, JSON.stringify(part.blocks), part.scenario?.id ?? null, part.scenario?.revision ?? null));
      statements.push(bind("INSERT INTO cp_question_bank_parts VALUES(?,?,?,?,?)", id, revision, part.key, part.format, +part.independent));
      part.options.forEach((option, index) => statements.push(bind("INSERT INTO cp_mcq_options VALUES(?,?,?,?,?,?,?)",
        id, revision, part.key, option.key, option.label, index + 1, JSON.stringify(option.blocks))));
    }
    for (const link of input.academicLinks ?? []) {
      const linked = await lineage(input.taxonomyRevisionId, link.nodeId);
      const kind = linked[0]?.kind;
      if (schemaVersion===3) {
        if (!linked.length || !linked.some(node=>node.kind==="paper" && node.node_id===nodes.paper.node_id)) throw new Error("Invalid academic association");
        if (!["topic","concept"].includes(kind)) continue;
      } else if (!["topic","concept"].includes(kind) || !linked.some(node => node.node_id === input.chapterId)) throw new Error("Invalid academic association");
      statements.push(bind("INSERT INTO cp_question_academic_links VALUES(?,?,?,?,?,?)",
        id, revision, input.taxonomyRevisionId, link.nodeId, kind, kind==="topic" && link.primary === true ? 1 : 0));
    }
    return { id, revision, statements };
  }

  async function saveQuestion(actor, input, options) {
    const { id, revision, statements } = await prepareQuestion(actor, input, options);
    await db.batch(statements);
    return { id, revision };
  }

  async function saveQuestionBatch(actor, inputs, { validateOnly = false, schemaVersion = 1, paper = null, section = null } = {}) {
    authorize(actor, "academic.edit");
    const prepared = [];
    for (const [index, input] of inputs.entries()) {
      try {
        if (!await row("SELECT 1 FROM cp_taxonomy_revisions WHERE id=? AND state='published'", input.taxonomyRevisionId)) {
          throw new Error("Published taxonomy revision required");
        }
        const digest = await submissionDigest(schemaVersion === 1 ? input : { schemaVersion, question: input, ...(schemaVersion===3 && {paper,section}) });
        const submittedRevision = input.expectedRevision + 1;
        const prior = await row(`SELECT payload_sha256 FROM cp_direct_question_submissions
          WHERE question_id=? AND revision=?`, input.id, submittedRevision);
        if (prior) {
          if (prior.payload_sha256 !== digest) throw new Error("Question revision changed");
          prepared.push({ id: input.id, revision: submittedRevision, statements: [] });
          continue;
        }
        const sources = (input.historicalOccurrences ?? []).map((source, index) => ({
          source, field: "/historicalOccurrences/" + index,
        }));
        if (input.source) sources.unshift({ source: input.source, field: "/source" });
        for (const { source, field } of sources) {
          if (!source.attemptId && !source.documentId) continue;
          const path = await lineage(input.taxonomyRevisionId, input.chapterId);
          const scheme = path.find(node => node.kind === "scheme")?.node_id;
          const paper = path.find(node => node.kind === "paper")?.node_id;

          if (source.attemptId && !await row(
            "SELECT 1 FROM cp_attempt_keys WHERE id=? AND scheme_node_id=?", source.attemptId, scheme)) {
            throw Object.assign(new Error("Source attempt belongs to a different scheme"), { field: field + "/attemptId" });
          }
          if (source.documentId && !await row(`SELECT 1 FROM cp_source_documents WHERE id=?
            AND scheme_node_id=? AND paper_node_id=? AND source_type=? AND attempt_id IS ? AND series_number IS ?`,
            source.documentId, scheme, paper, source.type, source.attemptId ?? null, source.series ?? null)) {
            throw Object.assign(new Error("Source document does not match the question metadata"), { field: field + "/documentId" });
          }
        }
        const question = await prepareQuestion(actor, input, { createReserved: true, schemaVersion });
        if(schemaVersion===3){
          const path=await lineage(input.taxonomyRevisionId,input.chapterId);
          if(path.find(n=>n.kind==="paper")?.node_id!==paper?.paperId) throw new Error("Paper metadata does not match taxonomy");
          question.statements.push(bind(`INSERT INTO cp_question_import_metadata_v3(question_id,revision,paper_json,section_json,assessment_json,academic_links_json)
            VALUES(?,?,?,?,?,?)`,question.id,question.revision,JSON.stringify(paper),JSON.stringify(section),JSON.stringify(input.assessment),JSON.stringify(input.academicLinks??[])));
        }
        question.statements.push(bind(`INSERT INTO cp_direct_question_submissions
          (question_id,revision,schema_version,submitted_by,payload_sha256,source_json) VALUES(?,?,1,?,?,?)`,
          question.id, question.revision, actor.id, digest, sources.length ? JSON.stringify({ primary: input.source ?? null, history: input.historicalOccurrences ?? [] }) : null));
        prepared.push(question);
      } catch (error) {
        throw Object.assign(new Error("Question could not be prepared", { cause: error }), {
          status: 422,
          issues: [{ code: "QUESTION_INVALID", path: "/questions/" + index + (error.field ?? "") }],
        });
      }
    }
    const statements = prepared.flatMap(question => question.statements);
    if (!validateOnly && statements.length) await db.batch(statements);
    return prepared.map(({ id, revision }) => ({ id, revision }));
  }

  async function prepareDirectOccurrenceReview(actor, id, revision, input) {
    authorize(actor, "academic.publish");
    const evidence = text(input?.evidence, "source review evidence");
    const rights = text(input?.rightsReference, "publication rights reference", 2000);
    const pin = await row(`SELECT x.source_json,b.taxonomy_revision_id,b.chapter_node_id
      FROM cp_direct_question_submissions x JOIN cp_question_bank_versions b
        ON (b.question_id,b.revision)=(x.question_id,x.revision)
      WHERE x.question_id=? AND x.revision=?`, id, revision);
    const submitted = pin?.source_json ? JSON.parse(pin.source_json) : null;
    const source = input.historyIndex === undefined ? (submitted?.primary ?? submitted) :
      Number.isSafeInteger(input.historyIndex) && input.historyIndex >= 0 ? submitted?.history?.[input.historyIndex] : null;
    if (!source || source.type === "CUSTOM" || (source.type === "MTP" && !source.series)) {
      throw new Error("An identifiable official source is required for verification");
    }
    const path = await lineage(pin.taxonomy_revision_id, pin.chapter_node_id);
    const paper = path.find(item => item.kind === "paper")?.node_id;
    if (!paper) throw new Error("Question paper taxonomy is unavailable");
    const occurrenceId = crypto.randomUUID();
    const statement = bind(`INSERT INTO cp_direct_verified_occurrences
      (id,question_id,question_revision,paper_node_id,source_type,attempt_id,series_number,original_number,
              reference_url,reviewer_id,review_evidence,rights_reference)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,
      occurrenceId, id, revision, paper, source.type, source.attemptId ?? null, source.series ?? null,
      source.originalNumber, source.referenceUrl, actor.id, evidence, rights);
    return { occurrenceId, statement };
  }


  async function verifyDirectOccurrences(actor, reviews) {
    authorize(actor, "academic.publish");
    if (!Array.isArray(reviews) || !reviews.length || reviews.length > 50) throw new Error("Invalid occurrence review batch");
    const prepared = [];
    for (const review of reviews) {
      prepared.push(await prepareDirectOccurrenceReview(actor, review.id, review.revision, review));
    }
    await db.batch(prepared.map(review => review.statement));
    return prepared.map(review => review.occurrenceId);
  }

  async function verifyDirectOccurrence(actor, id, revision, input) {
    const [occurrenceId] = await verifyDirectOccurrences(actor, [{ ...input, id, revision }]);
    return occurrenceId;
  }
  async function publishQuestion(actor, id, revision, evidence) {
    authorize(actor, "academic.publish");
    const [result] = await db.batch([
      bind(`UPDATE cp_question_bank_versions SET reviewer_id=?,review_evidence=? WHERE question_id=? AND revision=?
        AND reviewer_id IS NULL`, actor.id, text(evidence, "review evidence"), id, revision),
      bind(`UPDATE question_versions SET state='published',published_at=CURRENT_TIMESTAMP WHERE question_id=? AND revision=?
        AND state='draft' AND EXISTS(SELECT 1 FROM cp_question_bank_versions
        WHERE question_id=? AND revision=? AND reviewer_id=?)`, id, revision, id, revision, actor.id),
    ]);
    if (!result.meta.changes) throw new Error("Question revision unavailable");
  }

  async function addOccurrence(actor, id, revision, input, {publishDraft=false}={}) {
    authorize(actor, "academic.publish");
    const candidate = await describe(input.candidate);
    const anchor = await row(`SELECT b.* FROM cp_question_bank_versions b JOIN question_versions q
      ON (q.question_id,q.revision)=(b.question_id,b.revision) WHERE b.question_id=? AND b.revision=?
      AND (q.state='published' OR (?=1 AND q.state='draft' AND b.reviewer_id IS NULL))`, id, revision, Number(publishDraft));
    if (!anchor || anchor.fingerprint !== candidate.fingerprint) throw new Error("Occurrence requires verified substantive equivalence");
    const paper = (await lineage(anchor.taxonomy_revision_id, anchor.chapter_node_id)).find(node => node.kind === "paper");
    const occurrenceId = crypto.randomUUID();
    const key = text(input.occurrenceKey,"occurrence key",200);
    const evidence = text(input.evidence, "occurrence evidence");
    const number = text(input.originalNumber,"printed question number",100);
    const locator = JSON.stringify({ bbox: input.bbox ?? null });
    const source = await row("SELECT d.identity_key FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id WHERE f.id=?",input.fileId);
    if (source?.identity_key.startsWith("prepared:")) {
      const handoff = await row(`SELECT 1 FROM cp_ingestion_handoffs h
        JOIN cp_document_repository_state s ON s.current_original_id=h.file_id
        JOIN json_each(h.approved_json, '$.paper.questions') q
        WHERE h.file_id=? AND json_extract(q.value,'$.label')=? AND json_extract(q.value,'$.locator.page')=?`,input.fileId,number,input.page);
      if (!handoff) throw new Error("Prepared occurrence requires an approved question and page");
    }
    const values = [occurrenceId, id, revision, input.fileId, input.sectionKey ?? null, key, number,
      input.printedPageLabel ?? null, input.page, marks(input.marksHalf), locator];
    const [written] = await db.batch([
      bind(`INSERT INTO cp_question_occurrences(id,question_id,question_revision,original_file_id,section_key,occurrence_key,
        original_number,printed_page_label,pdf_page,marks_half,locator_json,verification_state)
        SELECT ?,?,?,?,?,?,?,?,?,?,?,'verified' FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id
        WHERE f.id=? AND f.role='original' AND d.paper_node_id=? AND (?=0 OR EXISTS(
          SELECT 1 FROM cp_document_repository_state s WHERE s.document_id=d.id AND s.stage='published' AND s.approved_file_id=f.id)) AND d.document_kind IN ('question-paper','combined')
        AND d.rights_state='authorized'
        AND NOT EXISTS(SELECT 1 FROM cp_question_occurrences previous
          JOIN cp_document_files pf ON pf.id=previous.original_file_id
          JOIN cp_source_documents pd ON pd.id=pf.document_id
          WHERE previous.verification_state='verified' AND (d.identity_key LIKE 'prepared:%' OR pd.identity_key LIKE 'prepared:%')
          AND (pd.id=d.id OR (d.attempt_id IS NOT NULL AND pd.scheme_node_id=d.scheme_node_id AND pd.paper_node_id=d.paper_node_id
            AND pd.attempt_id=d.attempt_id AND pd.source_type=d.source_type AND pd.series_number IS d.series_number
            AND (d.source_type<>'MTP' OR (pd.series_status<>'pending' AND d.series_status<>'pending'))))
          AND lower(replace(previous.original_number,' ',''))=lower(replace(?,' ',''))
          AND NOT (?=1 AND pd.id=d.id AND pf.revision<f.revision AND previous.question_id=?
            AND previous.question_revision<?))`, ...values, input.fileId, paper.node_id, Number(publishDraft),
        number, Number(publishDraft), id, revision),
      bind(`INSERT INTO cp_occurrence_verifications(occurrence_id,reviewer_id,evidence,fingerprint)
        SELECT id,?,?,? FROM cp_question_occurrences WHERE id=?`, actor.id, evidence, candidate.fingerprint, occurrenceId),
      ...(publishDraft ? [
        bind(`UPDATE cp_question_bank_versions SET reviewer_id=?,review_evidence=? WHERE question_id=? AND revision=?
          AND reviewer_id IS NULL AND EXISTS(SELECT 1 FROM cp_occurrence_verifications WHERE occurrence_id=?)`,actor.id,evidence,id,revision,occurrenceId),
        bind(`UPDATE question_versions SET state='published',published_at=CURRENT_TIMESTAMP WHERE question_id=? AND revision=?
          AND state='draft' AND EXISTS(SELECT 1 FROM cp_occurrence_verifications WHERE occurrence_id=?)`,id,revision,occurrenceId),
      ] : []),
    ]);
    if (!written.meta.changes) throw new Error("Authorized original paper required and occurrence must be new");
    return occurrenceId;
  }

  async function recordApplicability(actor, id, revision, { attemptId, status, effectiveDate = null, evidenceUrl = null }) {
    authorize(actor, "academic.publish");
    if (evidenceUrl !== null && new URL(evidenceUrl).protocol !== "https:") throw new Error("Invalid applicability evidence");
    const changed = await row(`INSERT INTO cp_question_applicability(question_id,question_revision,attempt_id,status,statutory_effective_date,evidence_url)
      SELECT b.question_id,b.revision,a.id,?,?,? FROM cp_question_bank_versions b
      JOIN cp_taxonomy_revisions t ON t.id=b.taxonomy_revision_id JOIN cp_attempt_keys a ON a.scheme_node_id=t.scheme_node_id
      WHERE b.question_id=? AND b.revision=? AND a.id=?
      ON CONFLICT(question_id,question_revision,attempt_id) DO UPDATE SET status=excluded.status,
        statutory_effective_date=excluded.statutory_effective_date,evidence_url=excluded.evidence_url RETURNING attempt_id`,
    status, effectiveDate, evidenceUrl, id, revision, attemptId);
    if (!changed) throw new Error("Attempt is outside the question scheme");
  }

  async function recordVariant(actor, leftId, rightId, kind) {
    authorize(actor, "academic.publish");
    if (leftId === rightId) throw new Error("Variants require separate question identities");
    const [left, right] = [leftId, rightId].sort();
    await bind(`INSERT INTO cp_question_relationships(left_id,right_id,kind,review_state)
      VALUES(?,?,?,'verified') ON CONFLICT(left_id,right_id,kind) DO UPDATE SET review_state='verified'`, left, right, kind).run();
  }

  async function readQuestion(id, revision, { partKey = null, targetAttemptId = null } = {}, review = false) {
    const pins = [id, revision];
    const header = await row(`SELECT q.question_id AS id,q.revision,q.subject,q.chapter,q.scheme,q.level,q.title,q.state,
      json_extract(q.content, '$.schemaVersion') AS schemaVersion,json_extract(q.content,'$.difficultyScore') AS difficultyScore,
      json_extract(q.content,'$.estimatedMinutes') AS estimatedMinutes,json_extract(q.content,'$.timeLengthinessScore') AS timeLengthinessScore,b.format,b.marks_half AS marksHalf,b.taxonomy_revision_id AS taxonomyRevisionId,b.chapter_node_id AS chapterId
      FROM question_versions q JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
      WHERE q.question_id=? AND q.revision=? ${review ? "" : "AND q.state='published' AND b.reviewer_id IS NOT NULL"}`, ...pins);
    if (!header) return null;
    const [partRows, optionRows, occurrences, academicLinks, classifications, applicability] = await Promise.all([
      rows(`SELECT p.part_key,p.parent_key,p.label,p.ordinal,p.choice_group,p.marks_half,p.prompt_blocks,s.prompt_blocks AS scenario_blocks,
        b.format,b.independent FROM cp_question_parts p JOIN cp_question_bank_parts b
        ON (b.question_id,b.revision,b.part_key)=(p.question_id,p.revision,p.part_key)
        LEFT JOIN cp_case_versions s ON (s.scenario_id,s.revision)=(p.scenario_id,p.scenario_revision) AND s.state='published'
        WHERE p.question_id=? AND p.revision=? ORDER BY p.ordinal`, ...pins),
      rows(`SELECT part_key,option_key,original_label,ordinal,prompt_blocks FROM cp_mcq_options
        WHERE question_id=? AND revision=? ORDER BY ordinal`, ...pins),
      rows(`SELECT o.original_number AS originalNumber,o.original_file_id AS fileId,o.id,o.pdf_page AS page,
        o.printed_page_label AS printedPageLabel,o.marks_half AS marksHalf,d.id AS documentId,d.attempt_id AS attemptId,
        d.source_type AS sourceType,d.original_series_designation AS series FROM cp_question_occurrences o
        JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
        JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
        WHERE o.question_id=? AND o.question_revision=? AND o.verification_state='verified'
        AND d.rights_state='authorized' ORDER BY d.attempt_id,o.pdf_page,o.original_number`, ...pins),
      rows(`SELECT node_id AS nodeId,taxonomy_revision_id AS taxonomyRevisionId,relation,is_primary AS primaryTopic
        FROM cp_question_academic_links WHERE question_id=? AND question_revision=? ORDER BY node_id`, ...pins),
      rows(`SELECT rule_key AS ruleKey,rule_revision AS ruleRevision,attempt_id AS attemptId,score
        FROM cp_question_classifications WHERE question_id=? AND question_revision=? AND review_state='verified'
        AND attempt_id=? ORDER BY rule_key,rule_revision`, ...pins, targetAttemptId),
      row(`SELECT status,statutory_effective_date AS effectiveDate FROM cp_question_applicability
        WHERE question_id=? AND question_revision=? AND attempt_id=?`, ...pins, targetAttemptId),
    ]);
    const byParent = new Map();
    for (const part of partRows) {
      if (!byParent.has(part.parent_key)) byParent.set(part.parent_key, []);
      byParent.get(part.parent_key).push(part);
    }
    const render = part => ({
      key: part.part_key, label: part.label, format: part.format, ordinal: part.ordinal, marksHalf: part.marks_half,
      choiceGroup: part.choice_group, independent: Boolean(part.independent), blocks: decode(part.prompt_blocks),
      scenario: part.scenario_blocks ? decode(part.scenario_blocks) : null,
      options: optionRows.filter(option => option.part_key === part.part_key).map(option => ({
        key: option.option_key, label: option.original_label, ordinal: option.ordinal, blocks: decode(option.prompt_blocks),
      })),
      children: (byParent.get(part.part_key) ?? []).map(render),
    });
    const selected = partKey ? partRows.find(part => part.part_key === partKey && part.independent) : null;
    if (partKey && !selected) return null;
    const { state, ...metadata } = header;
    return { ...metadata, reviewStatus: state === "published" ? "verified" : "pending", marksHalf: selected ? selected.marks_half : header.marksHalf,
      parts: selected ? [render(selected)] : (byParent.get(null) ?? []).map(render),
      occurrences, academicLinks, classifications, applicability: applicability ?? { status: "pending" } };
  }

  function getQuestion(id, revision, options) {
    return readQuestion(id, revision, options);
  }

  async function getQuestionForReview(actor, id, revision) {
    authorize(actor, "academic.edit");
    return readQuestion(id, revision, {}, true);
  }

  async function getTestQuestion(actor, attemptId, itemKey) {
    if (!actor?.id) return null;
    const pin = await row(`SELECT i.question_id,i.question_revision FROM centre_attempts a
      JOIN cp_test_papers p ON p.test_id=a.test_id AND p.state='frozen'
      JOIN cp_test_paper_items i ON i.test_id=a.test_id AND i.item_key=? WHERE a.id=? AND a.user_id=?`,
    itemKey, attemptId, actor.id);
    return pin ? getQuestion(pin.question_id, pin.question_revision) : null;
  }



  async function saveAnswer(actor, id, revision, input, artifact = null, direct = false) {
    authorize(actor, "academic.edit");
    const { origin } = input;
    const official = origin === "official" || origin === "official-reference";
    if (!["official","official-reference","ca-progress","ai-draft"].includes(origin)
      || official !== Boolean(input.source) || (official && (!Number.isInteger(input.source.page) || input.source.page < 1))) {
      throw new Error("Invalid answer provenance");
    }
    const answer = blocks(input.blocks ?? [], true);
    const keys = input.keys ?? [];
    const rubric = input.rubric ?? [];
    if (origin === "official-reference" ? answer.length || keys.length || rubric.length : !answer.length && !keys.length && !rubric.length) {
      throw new Error("Invalid answer content");
    }
    const question = await row("SELECT 1 FROM cp_question_bank_versions WHERE question_id=? AND revision=?", id, revision);
    if (!question) throw new Error("Question unavailable");
    const answerId = direct ? "direct-" + await submissionDigest({id,revision,input}) : crypto.randomUUID();
    if (direct && await row("SELECT 1 FROM cp_answer_versions WHERE id=?", answerId)) return answerId;
    const originNumber = official ? text(input.source.originalNumber,"answer source number",100) : null;
    const statements = [
      bind(`INSERT INTO cp_answer_versions(id,question_id,question_revision,revision,state,official_file_id,solution_blocks)
        SELECT ?,?,?,coalesce(max(revision),0)+1,'draft',?,? FROM cp_answer_versions WHERE question_id=? AND question_revision=?`,
      answerId, id, revision, input.source?.fileId ?? null, JSON.stringify(answer), id, revision),
      bind(`INSERT INTO cp_answer_provenance(answer_id,origin,source_page,original_number) VALUES(?,?,?,?)`,
      answerId, origin, input.source?.page ?? null, originNumber),
    ];
    if (artifact) statements.push(bind(`INSERT INTO cp_answer_artifacts(answer_id,file_id,occurrence_id,page,coverage,labels_json,match_evidence)
      VALUES(?,?,?,?,?,?,?)`,answerId,artifact.fileId,artifact.occurrenceId,artifact.page,artifact.coverage,JSON.stringify(artifact.labels),artifact.matchEvidence));
    for (const key of keys) statements.push(bind("INSERT INTO cp_answer_keys VALUES(?,?,?,?,?)", answerId, id, revision, key.partKey, key.optionKey));
    const ordinals = new Map();
    for (const item of rubric) {
      const ordinal = (ordinals.get(item.partKey) ?? 0) + 1;
      ordinals.set(item.partKey, ordinal);
      statements.push(bind("INSERT INTO cp_marking_rubrics VALUES(?,?,?,?,?,?,?)",
        answerId, id, revision, item.partKey, ordinal, text(item.criterion,"rubric criterion"), marks(item.marksHalf)));
    }
    try {
      await db.batch(statements);
    } catch(error) {
      if (!direct || !await row("SELECT 1 FROM cp_answer_versions WHERE id=?",answerId)) throw error;
    }
    return answerId;
  }

  // Prepared text shares the rights scope of its pinned PDF, even if authored by CA Progress.


  async function publishAnswer(actor, answerId, evidence) {
    authorize(actor, "academic.publish");
    const [changed] = await db.batch([
      bind(`UPDATE cp_answer_provenance AS p SET reviewer_id=?,review_evidence=? WHERE p.answer_id=? AND p.reviewer_id IS NULL
        AND p.origin<>'ai-draft' AND EXISTS(SELECT 1 FROM cp_answer_versions a
          JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(a.question_id,a.question_revision)
          LEFT JOIN cp_answer_artifacts artifact ON artifact.answer_id=a.id
          WHERE a.id=p.answer_id AND a.state='draft' AND ${artifactRights} AND (p.origin='ca-progress' OR ${officialSource}))`,
      actor.id, text(evidence,"answer review evidence"), answerId),
      bind(`UPDATE cp_answer_versions SET state='published' WHERE id=? AND state='draft'
        AND EXISTS(SELECT 1 FROM cp_answer_provenance WHERE answer_id=? AND reviewer_id=?)`, answerId, answerId, actor.id),
    ]);
    if (!changed.meta.changes) throw new Error("Answer provenance or review is ineligible");
  }

  async function readAnswer(where, params, { review = false } = {}) {
    const result = await row(`SELECT a.id,a.question_id AS questionId,a.question_revision AS questionRevision,a.revision,
      a.state,p.origin,a.solution_blocks,a.official_file_id AS sourceFileId,p.source_page AS sourcePage,
      p.original_number AS sourceNumber,artifact.coverage,
      (SELECT json_group_array(json_object('partKey',part_key,'optionKey',option_key)) FROM cp_answer_keys WHERE answer_id=a.id) AS keys_json,
      (SELECT json_group_array(json_object('partKey',part_key,'criterion',criterion,'marksHalf',marks_half,'ordinal',ordinal))
        FROM cp_marking_rubrics WHERE answer_id=a.id) AS rubrics_json
      FROM cp_answer_versions a JOIN cp_answer_provenance p ON p.answer_id=a.id
      LEFT JOIN cp_answer_artifacts artifact ON artifact.answer_id=a.id
      WHERE (${where}) AND ${artifactRights} AND (p.origin IN ('ca-progress','ai-draft') OR ${officialSource}
        ${review ? "OR (p.origin='official-reference' AND a.state='draft')" : ""})
        ${review ? "" : "AND a.state='published' AND p.reviewer_id IS NOT NULL AND p.origin<>'ai-draft'"}
      ORDER BY CASE WHEN p.origin='official-reference' THEN 2 WHEN artifact.coverage='partial' THEN 1 ELSE 0 END,
        a.revision DESC LIMIT 1`, ...params);
    if (!result) return null;
    const { solution_blocks, keys_json, rubrics_json, ...metadata } = result;
    return { ...metadata, blocks: decode(solution_blocks, true), keys: JSON.parse(keys_json),
      rubric: JSON.parse(rubrics_json).sort((a, b) => a.partKey.localeCompare(b.partKey) || a.ordinal - b.ordinal) };
  }

  async function getAnswerForReview(actor, answerId) {
    authorize(actor, "academic.edit");
    return readAnswer("a.id=?", [answerId], { review: true });
  }

  async function getPracticeAnswer(actor, itemId, answerId = null) {
    if (!actor?.id) return null;
    return readAnswer(`${activeTestLock} AND (? IS NULL OR a.id=?) AND EXISTS(SELECT 1 FROM cp_practice_session_items i
      JOIN cp_question_attempts response ON (response.item_id,response.user_id)=(i.id,i.user_id)
      WHERE i.id=? AND i.user_id=? AND response.request_key NOT LIKE 'player-response:%'
      AND response.request_key NOT LIKE 'player-reveal:%'
      AND (i.question_id,i.question_revision)=(a.question_id,a.question_revision))`,
    [actor.id, answerId, answerId, itemId, actor.id]);
  }

  async function getPlayerAnswer(actor, itemId, { evaluation = false, availability = false, answerId = null } = {}) {
    if (!actor?.id) return null;
    return readAnswer(`${activeTestLock} AND (? IS NULL OR a.id=?) AND EXISTS(SELECT 1 FROM cp_practice_session_items i
      WHERE i.id=? AND i.user_id=? AND (i.question_id,i.question_revision)=(a.question_id,a.question_revision)
      AND (artifact.occurrence_id IS NULL OR artifact.occurrence_id=i.source_occurrence_id)
      AND (i.source_occurrence_id IS NULL OR artifact.occurrence_id IS NOT NULL OR p.origin='ca-progress' OR EXISTS(
        SELECT 1 FROM cp_question_occurrences o JOIN cp_document_files original ON original.id=o.original_file_id
        JOIN cp_document_files source ON source.id=a.official_file_id
        WHERE o.id=i.source_occurrence_id AND (original.document_id=source.document_id OR EXISTS(
          SELECT 1 FROM cp_document_relationships l WHERE l.source_id=source.document_id
            AND l.target_id=original.document_id AND l.relationship='suggested_answer_to'))))
      AND (?=1 OR EXISTS(SELECT 1 FROM cp_question_attempts response
        WHERE (response.item_id,response.user_id)=(i.id,i.user_id) AND response.kind=?)))`,
    [actor.id, answerId, answerId, itemId, actor.id, Number(availability), evaluation ? "response" : "reveal"]);
  }

  async function revealQuestionInPractice(actor, id, revision) {
    if (!actor?.id || !await getQuestion(id, revision)) return null;
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([actor.id, id, revision])));
    const key = "standalone:" + Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
    await db.batch([
      bind(`INSERT INTO cp_practice_sessions(id,user_id,state)
        SELECT ?,?,'active' WHERE EXISTS(SELECT 1 FROM app_users WHERE user_id=?) AND ${activeTestLock}
        ON CONFLICT(id) DO NOTHING`, key, actor.id, actor.id, actor.id),
      bind(`INSERT INTO cp_practice_session_items(id,session_id,user_id,ordinal,question_id,question_revision)
        SELECT ?,id,user_id,1,?,? FROM cp_practice_sessions WHERE id=? AND user_id=? AND ${activeTestLock}
        ON CONFLICT(id) DO NOTHING`, key, id, revision, key, actor.id, actor.id),
      bind(`INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind)
        SELECT ?,id,user_id,?,'reveal' FROM cp_practice_session_items WHERE id=? AND user_id=? AND ${activeTestLock}
        ON CONFLICT(user_id,request_key) DO NOTHING`, key, key, key, actor.id, actor.id),
    ]);
    return getPracticeAnswer(actor, key);
  }

  function getPinnedExamAnswer(id, questionId, revision) {
    return readAnswer("a.id=? AND a.question_id=? AND a.question_revision=?", [id, questionId, revision]);
  }

  async function getReleasedTestAnswer(actor, attemptId, itemKey) {
    if (!actor?.id) return null;
    return readAnswer(`${activeTestLock} AND EXISTS(SELECT 1 FROM centre_attempts t
      JOIN cp_test_papers paper ON paper.test_id=t.test_id AND paper.state='frozen'
      LEFT JOIN cp_test_results r ON (r.attempt_id,r.user_id,r.test_id)=(t.id,t.user_id,t.test_id)
      JOIN cp_test_paper_items i ON i.test_id=t.test_id AND i.item_key=? AND i.answer_id=a.id
      JOIN cp_test_templates template ON (template.id,template.revision)=(paper.template_id,paper.template_revision)
      WHERE t.id=? AND t.user_id=? AND t.submitted_at IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM centre_live_mocks live WHERE live.test_id=t.test_id
        AND (live.published_at IS NULL OR live.published_at>CAST(unixepoch('subsec')*1000 AS INTEGER)))
      AND ((json_extract(template.blueprint,'$.selectionVersion')=1 AND (
          json_extract(template.blueprint,'$.release.mode')='immediate'
          OR (json_extract(template.blueprint,'$.release.mode')='scheduled'
            AND json_extract(template.blueprint,'$.release.resultAt')<=CAST(unixepoch('subsec')*1000 AS INTEGER))))
        OR (r.state='released' AND r.released_at_ms<=CAST(unixepoch('subsec')*1000 AS INTEGER)
          AND (coalesce(json_extract(template.blueprint,'$.release.mode'),'manual') IN ('manual','immediate')
            OR (json_extract(template.blueprint,'$.release.mode')='scheduled'
              AND json_extract(template.blueprint,'$.release.resultAt')<=CAST(unixepoch('subsec')*1000 AS INTEGER)))))
      AND ((coalesce(json_extract(template.blueprint,'$.selectionVersion'),0)<>1 AND json_extract(template.blueprint,'$.release.answers') IS NULL)
        OR json_extract(template.blueprint,'$.release.answers')='on-result-release'
        OR (json_extract(template.blueprint,'$.release.answers')='scheduled'
          AND json_extract(template.blueprint,'$.release.answersAt')<=CAST(unixepoch('subsec')*1000 AS INTEGER))))`,
    [actor.id, itemKey, attemptId, actor.id]);
  }

  return Object.freeze({ saveScenario, saveQuestion, saveQuestionBatch, verifyDirectOccurrence, verifyDirectOccurrences, publishQuestion, addOccurrence, getQuestion, getQuestionForReview, getTestQuestion,
    saveAnswer, publishAnswer, getAnswerForReview, getPinnedExamAnswer, getPracticeAnswer, getPlayerAnswer, getReleasedTestAnswer, revealQuestionInPractice,
    recordApplicability, recordVariant });
}
