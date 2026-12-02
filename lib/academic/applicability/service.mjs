import { createQuestionBank } from "../question-bank/service.mjs";

const statuses = ["applicable","amendment_required","historical_only","pending","outside_syllabus"];
const authorize = (actor, permission) => {
  if (!actor?.id || !actor.capabilities?.includes(permission)) throw new Error("Applicability access denied");
};
const required = (text, limit = 4000) => {
  if (typeof text !== "string" || !text.trim() || text.length > limit) throw new Error("Valid review information required");
  return text.trim();
};
const official = value => {
  const url = new URL(required(value,2048));
  if (url.protocol!=="https:" || url.username || url.password) throw new Error("HTTPS source evidence required");
  return url.href;
};
function date(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? "")) throw new Error("Effective date required");
  const parsed=new Date(value+"T00:00:00Z");
  if (!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==value) throw new Error("Invalid effective date");
  return value;
}

const tree = `WITH RECURSIVE question_scope(question_id,revision,taxonomy_revision_id,node_id,parent_id) AS (
  SELECT b.question_id,b.revision,m.revision_id,m.node_id,m.parent_id FROM cp_question_bank_versions b
  JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(b.taxonomy_revision_id,b.chapter_node_id)
  UNION ALL SELECT q.question_id,q.revision,m.revision_id,m.node_id,m.parent_id FROM question_scope q
  JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(q.taxonomy_revision_id,q.parent_id)
)`;

const matchScope = `EXISTS(SELECT 1 FROM question_scope qx WHERE (qx.question_id,qx.revision)=(b.question_id,b.revision)
    AND qx.node_id=m.paper_node_id)
  AND (json_array_length(m.scope_json)=0 OR EXISTS(
    SELECT 1 FROM json_each(m.scope_json) scope WHERE
      EXISTS(SELECT 1 FROM question_scope qs WHERE (qs.question_id,qs.revision)=(b.question_id,b.revision)
        AND qs.node_id=json_extract(scope.value,'$.nodeId'))
      OR EXISTS(SELECT 1 FROM cp_question_academic_links l
        WHERE (l.question_id,l.question_revision)=(b.question_id,b.revision) AND l.node_id=json_extract(scope.value,'$.nodeId'))
      OR (json_extract(scope.value,'$.chapterId')=b.chapter_node_id AND NOT EXISTS(
        SELECT 1 FROM cp_question_academic_links l WHERE (l.question_id,l.question_revision)=(b.question_id,b.revision)))
  ))`;

const unresolved = `EXISTS(
  SELECT 1 FROM cp_statutory_amendments m JOIN cp_amendment_attempts at ON at.amendment_id=m.id AND at.attempt_id=p.attempt_id
  WHERE m.state='approved' AND ${matchScope}
  AND NOT EXISTS(SELECT 1 FROM cp_amendment_candidates c WHERE c.amendment_id=m.id
    AND (c.question_id,c.question_revision)=(b.question_id,b.revision) AND c.state='cleared'
    AND EXISTS(SELECT 1 FROM cp_amendment_candidate_answers ca
      WHERE (ca.amendment_id,ca.question_id,ca.question_revision,ca.answer_id)=(c.amendment_id,c.question_id,c.question_revision,d.answer_id)))
  AND NOT EXISTS(SELECT 1 FROM cp_amendment_replacements r WHERE r.amendment_id=m.id
    AND r.original_question_id=b.question_id AND r.updated_question_revision=b.revision AND r.updated_answer_id=d.answer_id)
)`;

const answerReady = `a.state='published' AND ap.reviewer_id IS NOT NULL AND
  (ap.origin='ca-progress' OR (ap.origin='official' AND EXISTS(
    SELECT 1 FROM cp_document_files f JOIN cp_source_documents src ON src.id=f.document_id
    WHERE f.id=a.official_file_id AND src.rights_state='authorized')))`;

const inSyllabus = `EXISTS(SELECT 1 FROM cp_taxonomy_memberships x WHERE x.revision_id=p.taxonomy_revision_id AND x.node_id=b.chapter_node_id)
    AND NOT EXISTS(SELECT 1 FROM cp_question_academic_links l WHERE (l.question_id,l.question_revision)=(b.question_id,b.revision)
      AND NOT EXISTS(SELECT 1 FROM cp_taxonomy_memberships x WHERE x.revision_id=p.taxonomy_revision_id AND x.node_id=l.node_id))`;

export const eligibilityCte = `${tree}, p AS (
      SELECT * FROM cp_attempt_syllabus_pins WHERE attempt_id=? ORDER BY generation DESC LIMIT 1
    ), current_decisions AS (
      SELECT d.*,row_number() OVER(PARTITION BY question_id,question_revision ORDER BY d.rowid DESC) AS position
      FROM cp_applicability_decisions d JOIN p ON (d.attempt_id,d.syllabus_generation)=(p.attempt_id,p.generation)
    ), eligibility AS (
      SELECT b.question_id AS id,b.revision,b.chapter_node_id AS chapterId,q.title,q.subject,b.format,
        a.id AS answerId,p.generation,p.taxonomy_revision_id AS taxonomyRevisionId,d.id AS decisionId,
        CASE
          WHEN NOT (${inSyllabus}) OR d.status='outside_syllabus' THEN 'outside_syllabus'
          WHEN d.status='historical_only' THEN 'historical_only'
          WHEN ${unresolved} OR d.status='amendment_required' THEN 'amendment_required'
          WHEN d.status='applicable' AND b.reviewer_id IS NOT NULL AND (${answerReady}) THEN 'applicable'
          ELSE 'pending'
        END AS status
      FROM p JOIN cp_attempt_keys at ON at.id=p.attempt_id
      JOIN cp_taxonomy_revisions tr ON tr.scheme_node_id=at.scheme_node_id
      JOIN cp_question_bank_versions b ON b.taxonomy_revision_id=tr.id
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(b.question_id,b.revision)
      LEFT JOIN current_decisions d ON (d.question_id,d.question_revision)=(b.question_id,b.revision) AND d.position=1
      LEFT JOIN cp_answer_versions a ON a.id=d.answer_id
      LEFT JOIN cp_answer_provenance ap ON ap.answer_id=a.id
    )`;

export function createApplicabilityService({db}) {
  const query=(sql,...parameters)=>db.prepare(sql).bind(...parameters);
  const row=(sql,...parameters)=>query(sql,...parameters).first();
  const list=async(sql,...parameters)=>(await query(sql,...parameters).all()).results;
  const bank=createQuestionBank({db});

  async function cloneSyllabus(actor,{id,baseRevisionId,sourceUrl,removeNodeIds=[]}) {
    authorize(actor,"academic.edit");
    const base=await row("SELECT * FROM cp_taxonomy_revisions WHERE id=? AND state='published'",baseRevisionId);
    if (!base || !Array.isArray(removeNodeIds)||removeNodeIds.length>100) throw new Error("Published base syllabus required");
    const removed=JSON.stringify(removeNodeIds);
    const count=await row(`SELECT count(DISTINCT m.node_id) AS total FROM json_each(?) removed
      JOIN cp_taxonomy_memberships m ON m.revision_id=? AND m.node_id=removed.value
      JOIN cp_taxonomy_nodes n ON n.id=m.node_id WHERE n.kind NOT IN ('course','scheme')`,removed,baseRevisionId);
    if (count.total!==removeNodeIds.length) throw new Error("Invalid removed syllabus node");
    await db.batch([
      query("INSERT INTO cp_taxonomy_revisions(id,scheme_node_id,source_url) VALUES(?,?,?)",
        required(id,200),base.scheme_node_id,official(sourceUrl)),
      query(`WITH RECURSIVE removed(node_id) AS (
        SELECT value FROM json_each(?) UNION SELECT m.node_id FROM cp_taxonomy_memberships m
        JOIN removed r ON m.parent_id=r.node_id WHERE m.revision_id=?
      )
      INSERT INTO cp_taxonomy_memberships(revision_id,node_id,kind_rank,parent_id,parent_rank,label,ordinal,
        official_designation,official_subdivision,source_url,official_paper_number)
      SELECT ?,node_id,kind_rank,parent_id,parent_rank,label,ordinal,official_designation,official_subdivision,source_url,official_paper_number
      FROM cp_taxonomy_memberships WHERE revision_id=? AND node_id NOT IN (SELECT node_id FROM removed) ORDER BY kind_rank`,
      removed,baseRevisionId,id,baseRevisionId),
      query(`INSERT INTO cp_taxonomy_aliases(revision_id,node_id,alias)
        SELECT ?,a.node_id,a.alias FROM cp_taxonomy_aliases a JOIN cp_taxonomy_memberships m ON m.revision_id=? AND m.node_id=a.node_id
        WHERE a.revision_id=?`,id,id,baseRevisionId),
    ]);
    return id;
  }

  async function reviseDraftNode(actor,{revisionId,nodeId,kind,parentId,label,ordinal,sourceUrl}) {
    authorize(actor,"academic.edit");
    if (!["group","paper","section","module","chapter","unit","topic","subtopic","concept"].includes(kind)
      || !Number.isSafeInteger(ordinal)||ordinal<1) throw new Error("Invalid draft node");
    const parent=await row(`SELECT m.kind_rank FROM cp_taxonomy_memberships m JOIN cp_taxonomy_revisions r ON r.id=m.revision_id
      WHERE r.id=? AND r.state='draft' AND m.node_id=?`,revisionId,parentId);
    if (!parent) throw new Error("Draft syllabus parent required");
    const existing=await row("SELECT kind FROM cp_taxonomy_nodes WHERE id=?",nodeId);
    if (existing && existing.kind!==kind) throw new Error("A stable node cannot change its academic kind");
    const [,written]=await db.batch([
      query("INSERT INTO cp_taxonomy_nodes(id,kind) VALUES(?,?) ON CONFLICT(id) DO NOTHING",required(nodeId,200),kind),
      query(`INSERT INTO cp_taxonomy_memberships(revision_id,node_id,kind_rank,parent_id,parent_rank,label,ordinal,source_url)
        SELECT ?,n.id,n.kind_rank,?,?,?,?,? FROM cp_taxonomy_nodes n WHERE n.id=? AND n.kind=?
        ON CONFLICT(revision_id,node_id) DO UPDATE SET parent_id=excluded.parent_id,parent_rank=excluded.parent_rank,
          label=excluded.label,ordinal=excluded.ordinal,source_url=excluded.source_url`,
      revisionId,parentId,parent.kind_rank,required(label,300),ordinal,official(sourceUrl),nodeId,kind),
    ]);
    if (!written.meta.changes) throw new Error("Draft syllabus node unavailable");
  }

  async function publishSyllabus(actor,id,notes) {
    authorize(actor,"academic.publish");
    const [review]=await db.batch([
      query(`INSERT INTO cp_syllabus_version_reviews(taxonomy_revision_id,reviewer_id,evidence)
        SELECT r.id,?,? FROM cp_taxonomy_revisions r WHERE r.id=? AND r.state='draft'
        AND EXISTS(SELECT 1 FROM cp_taxonomy_memberships m JOIN cp_taxonomy_nodes n ON n.id=m.node_id
          WHERE m.revision_id=r.id AND n.kind='paper')
        AND EXISTS(SELECT 1 FROM cp_taxonomy_memberships m WHERE m.revision_id=r.id AND m.node_id=r.scheme_node_id)
        ON CONFLICT(taxonomy_revision_id) DO NOTHING`,actor.id,required(notes),id),
      query(`UPDATE cp_taxonomy_revisions SET state='published' WHERE id=? AND state='draft'
        AND EXISTS(SELECT 1 FROM cp_syllabus_version_reviews WHERE taxonomy_revision_id=?)`,id,id),
    ]);
    if (!review.meta.changes) throw new Error("Draft syllabus is incomplete or unavailable");
  }

  const syllabus = attemptId => row(`SELECT * FROM cp_attempt_syllabus_pins WHERE attempt_id=? ORDER BY generation DESC LIMIT 1`,attemptId);

  async function pinAttempt(actor,{attemptId,taxonomyRevisionId,expectedGeneration,notes}) {
    authorize(actor,"academic.publish");
    if (!Number.isSafeInteger(expectedGeneration)||expectedGeneration<0) throw new Error("Expected syllabus generation required");
    const updated=await row(`INSERT INTO cp_attempt_syllabus_pins(attempt_id,generation,taxonomy_revision_id,reviewer_id,evidence)
      SELECT ?,?,?,?,? WHERE coalesce((SELECT max(generation) FROM cp_attempt_syllabus_pins WHERE attempt_id=?),0)=?
      RETURNING generation`,attemptId,expectedGeneration+1,taxonomyRevisionId,actor.id,required(notes),attemptId,expectedGeneration);
    if (!updated) throw new Error("Attempt syllabus changed");
    return updated.generation;
  }

  async function registerAmendment(actor,input) {
    authorize(actor,"academic.edit");
    const scopeIds=input.scopeNodeIds??[];
    const attemptIds=input.attemptIds;
    if (!Array.isArray(scopeIds)||scopeIds.length>50||!Array.isArray(attemptIds)||!attemptIds.length||attemptIds.length>30
      ||new Set(scopeIds).size!==scopeIds.length||new Set(attemptIds).size!==attemptIds.length) throw new Error("Explicit amendment scope and attempts required");
    const context=await row(`SELECT r.scheme_node_id FROM cp_taxonomy_revisions r JOIN cp_taxonomy_memberships m ON m.revision_id=r.id
      JOIN cp_taxonomy_nodes n ON n.id=m.node_id WHERE r.id=? AND r.state='published' AND m.node_id=? AND n.kind='paper'`,
    input.taxonomyRevisionId,input.paperId);
    if (!context) throw new Error("Published paper scope required");
    const scope=[];
    for (const nodeId of scopeIds) {
      const ancestors=await list(`WITH RECURSIVE lineage(node_id,parent_id) AS (
        SELECT node_id,parent_id FROM cp_taxonomy_memberships WHERE revision_id=? AND node_id=?
        UNION ALL SELECT m.node_id,m.parent_id FROM cp_taxonomy_memberships m JOIN lineage l ON m.node_id=l.parent_id WHERE m.revision_id=?
      ) SELECT l.node_id,n.kind FROM lineage l JOIN cp_taxonomy_nodes n ON n.id=l.node_id`,
      input.taxonomyRevisionId,nodeId,input.taxonomyRevisionId);
      const chapter=ancestors.find(item=>item.kind==="chapter");
      if (!ancestors.some(item=>item.node_id===input.paperId)||!ancestors.some(item=>item.node_id===nodeId&&["chapter","topic","concept"].includes(item.kind))) {
        throw new Error("Scope nodes must belong to the amendment paper");
      }
      scope.push({nodeId,chapterId:chapter?.node_id??null});
    }
    const id=crypto.randomUUID();
    await db.batch([
      query(`INSERT INTO cp_statutory_amendments(id,scheme_node_id,paper_node_id,scope_json,provision,title,official_url,effective_date,author_id)
        VALUES(?,?,?,?,?,?,?,?,?)`,id,context.scheme_node_id,input.paperId,JSON.stringify(scope),required(input.provision,500),
        required(input.title,500),official(input.officialUrl),date(input.effectiveDate),actor.id),
      ...attemptIds.map(attemptId=>query("INSERT INTO cp_amendment_attempts VALUES(?,?)",id,attemptId)),
    ]);
    return id;
  }

  async function amendment(actor,id) {
    authorize(actor,"academic.read");
    const result=await row("SELECT * FROM cp_statutory_amendments WHERE id=?",id);
    if (!result) return null;
    const attempts=await list(`SELECT a.attempt_id,k.attempt_key,k.label FROM cp_amendment_attempts a
      JOIN cp_attempt_keys k ON k.id=a.attempt_id WHERE a.amendment_id=? ORDER BY k.attempt_key`,id);
    return {...result,scope:JSON.parse(result.scope_json),attempts};
  }

  async function reviewAmendment(actor,id,state,notes) {
    authorize(actor,"academic.publish");
    if (!["approved","rejected"].includes(state)) throw new Error("Invalid amendment decision");
    const result=await row(`UPDATE cp_statutory_amendments SET state=?,reviewer_id=?,reviewer_notes=?,reviewed_at=CURRENT_TIMESTAMP
      WHERE id=? AND state='draft' AND EXISTS(SELECT 1 FROM cp_amendment_attempts WHERE amendment_id=?) RETURNING id`,
    state,actor.id,required(notes),id,id);
    if (!result) throw new Error("Draft amendment unavailable");
  }

  async function detectAffected(actor,id) {
    authorize(actor,"academic.edit");
    await db.batch([
      query(`${tree} INSERT INTO cp_amendment_candidates(amendment_id,question_id,question_revision,reason_json)
      SELECT m.id,b.question_id,b.revision,json_object('reason','matched-academic-scope','provision',m.provision)
      FROM cp_statutory_amendments m CROSS JOIN cp_question_bank_versions b JOIN cp_public_question_headers q
      ON (q.question_id,q.revision)=(b.question_id,b.revision)
      WHERE m.id=? AND m.state IN ('draft','approved') AND ${matchScope}
      ON CONFLICT(amendment_id,question_id,question_revision) DO NOTHING`,id),
      query(`INSERT INTO cp_amendment_candidate_answers(amendment_id,question_id,question_revision,answer_id)
      SELECT c.amendment_id,c.question_id,c.question_revision,a.id FROM cp_amendment_candidates c JOIN cp_answer_versions a
      ON (a.question_id,a.question_revision)=(c.question_id,c.question_revision)
      WHERE c.amendment_id=? AND c.state='pending' AND a.state='published' ON CONFLICT DO NOTHING`,id),
    ]);
  }

  async function queue(actor,{amendmentId=null,limit=50}={}) {
    authorize(actor,"academic.read");
    if (!Number.isInteger(limit)||limit<1||limit>100) throw new Error("Invalid queue limit");
    return list(`SELECT c.*,m.provision,m.title,m.official_url,m.effective_date,m.state AS amendment_state,
      (SELECT json_group_array(answer_id) FROM cp_amendment_candidate_answers a
        WHERE (a.amendment_id,a.question_id,a.question_revision)=(c.amendment_id,c.question_id,c.question_revision)) AS answer_ids_json
      FROM cp_amendment_candidates c JOIN cp_statutory_amendments m ON m.id=c.amendment_id
      WHERE c.state='pending' AND m.state<>'rejected' AND (? IS NULL OR c.amendment_id=?)
      ORDER BY m.effective_date,c.question_id,c.question_revision LIMIT ?`,amendmentId,amendmentId,limit);
  }

  async function reviewCandidate(actor,amendmentId,pin,state,notes) {
    authorize(actor,"academic.publish");
    if (!["affected","cleared"].includes(state)) throw new Error("Invalid candidate decision");
    const reviewed=await row(`UPDATE cp_amendment_candidates SET state=?,reviewer_id=?,review_notes=?,reviewed_at=CURRENT_TIMESTAMP
      WHERE amendment_id=? AND question_id=? AND question_revision=? AND state='pending'
      AND EXISTS(SELECT 1 FROM cp_statutory_amendments WHERE id=? AND state='approved') RETURNING state`,
    state,actor.id,required(notes),amendmentId,pin.id,pin.revision,amendmentId);
    if (!reviewed) throw new Error("Candidate requires an approved amendment");
  }

  async function linkReplacement(actor,{amendmentId,original,updated,notes}) {
    authorize(actor,"academic.publish");
    if (original.id!==updated.id || updated.revision<=original.revision) throw new Error("Replacement requires a newer revision of the same question");
    const linked=await row(`INSERT INTO cp_amendment_replacements(amendment_id,original_question_id,original_question_revision,
      original_answer_id,updated_question_revision,updated_answer_id,reviewer_id,review_notes)
      SELECT c.amendment_id,c.question_id,c.question_revision,original.id,b.revision,a.id,?,?
      FROM cp_amendment_candidates c JOIN cp_statutory_amendments m ON m.id=c.amendment_id AND m.state='approved'
      JOIN cp_question_bank_versions b ON b.question_id=c.question_id AND b.revision=? AND b.reviewer_id IS NOT NULL
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(b.question_id,b.revision)
      JOIN cp_answer_versions original ON (original.question_id,original.question_revision)=(c.question_id,c.question_revision)
        AND original.id=? AND original.state='published'
      JOIN cp_answer_provenance op ON op.answer_id=original.id AND op.reviewer_id IS NOT NULL AND op.origin IN ('ca-progress','official')
      JOIN cp_answer_versions a ON (a.question_id,a.question_revision)=(b.question_id,b.revision) AND a.id=?
      JOIN cp_answer_provenance ap ON ap.answer_id=a.id
      WHERE c.amendment_id=? AND c.question_id=? AND c.question_revision=? AND c.state='affected' AND (${answerReady})
      RETURNING updated_answer_id`,actor.id,required(notes),updated.revision,original.answerId,updated.answerId,
    amendmentId,original.id,original.revision);
    if (!linked) throw new Error("Both versions must be reviewed and the original marked affected");
  }

  async function decide(actor,pin,{attemptId,expectedGeneration,status,answerId=null,evidenceUrl,notes}) {
    authorize(actor,"academic.publish");
    if (!statuses.includes(status)||!Number.isSafeInteger(expectedGeneration)||expectedGeneration<1
      || ((status==="applicable")!==Boolean(answerId))) throw new Error("Invalid applicability decision");
    const result=await row(`${tree}, d(answer_id) AS (SELECT ?) INSERT INTO cp_applicability_decisions(
      id,question_id,question_revision,attempt_id,syllabus_generation,status,answer_id,reviewer_id,evidence_url,review_notes)
      SELECT ?,b.question_id,b.revision,p.attempt_id,p.generation,?,d.answer_id,?,?,?
      FROM cp_question_bank_versions b JOIN cp_taxonomy_revisions tr ON tr.id=b.taxonomy_revision_id
      JOIN cp_attempt_keys at ON at.scheme_node_id=tr.scheme_node_id
      JOIN cp_attempt_syllabus_pins p ON p.attempt_id=at.id AND p.generation=?
      CROSS JOIN d
      LEFT JOIN cp_answer_versions a ON a.id=d.answer_id AND (a.question_id,a.question_revision)=(b.question_id,b.revision)
      LEFT JOIN cp_answer_provenance ap ON ap.answer_id=a.id
      WHERE b.question_id=? AND b.revision=? AND p.attempt_id=?
      AND p.generation=(SELECT max(generation) FROM cp_attempt_syllabus_pins WHERE attempt_id=p.attempt_id)
      AND (?<>'applicable' OR (b.reviewer_id IS NOT NULL AND ${inSyllabus} AND (${answerReady}) AND NOT (${unresolved})))
      RETURNING id`,answerId,crypto.randomUUID(),status,actor.id,official(evidenceUrl),required(notes),
      expectedGeneration,pin.id,pin.revision,attemptId,status);
    if (!result) throw new Error("Syllabus changed or content still needs applicable review");
    return result.id;
  }



  async function evaluate(pin,attemptId) {
    const result=await row(`${eligibilityCte} SELECT * FROM eligibility WHERE id=? AND revision=?`,attemptId,pin.id,pin.revision);
    if (!result) return {id:pin.id,revision:pin.revision,attemptId,status:"pending",answerId:null};
    return {...result,attemptId,answerId:result.status==="applicable"?result.answerId:null};
  }

  async function selectCurrent(attemptId,{chapterId=null,limit=50}={}) {
    if (!Number.isInteger(limit)||limit<1||limit>100) throw new Error("Invalid selection limit");
    return list(`${eligibilityCte} SELECT * FROM eligibility q WHERE q.status='applicable'
      AND (? IS NULL OR q.chapterId=?)
      AND q.revision=(SELECT max(v.revision) FROM eligibility v WHERE v.id=q.id AND v.status='applicable')
      ORDER BY q.chapterId,q.id LIMIT ?`,attemptId,chapterId,chapterId,limit);
  }

  async function pinHistoricalAnswer(actor,occurrenceId,answerId,notes) {
    authorize(actor,"academic.publish");
    const occurrence=await row(`SELECT o.question_id AS id,o.question_revision AS revision,d.attempt_id AS attemptId
      FROM cp_question_occurrences o JOIN cp_document_files f ON f.id=o.original_file_id
      JOIN cp_source_documents d ON d.id=f.document_id WHERE o.id=?`,occurrenceId);
    if (!occurrence) throw new Error("Historical occurrence unavailable");
    const status=occurrence.attemptId?(await evaluate(occurrence,occurrence.attemptId)).status:"pending";
    await query("INSERT INTO cp_historical_answer_pins(occurrence_id,answer_id,original_status,reviewer_id,review_notes) VALUES(?,?,?,?,?)",
      occurrenceId,answerId,status,actor.id,required(notes)).run();
  }

  async function historicalPaper(fileId) {
    const paper=await row(`SELECT f.id AS fileId,d.id AS documentId,d.attempt_id AS originalAttemptId,d.source_type AS sourceType
      FROM cp_document_files f JOIN cp_source_documents d ON d.id=f.document_id WHERE f.id=? AND f.role='original'
      AND d.rights_state='authorized' AND d.document_kind IN ('question-paper','combined')`,fileId);
    if (!paper) return null;
    const original=await list(`SELECT o.id AS occurrenceId,o.question_id AS id,o.question_revision AS revision,o.original_number AS originalNumber,
      o.pdf_page AS page,o.printed_page_label AS printedPageLabel,o.marks_half AS originalMarksHalf,
      CASE WHEN ${answerReady} THEN a.id END AS answerId,h.original_status AS pinnedStatus
      FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(o.question_id,o.question_revision)
      LEFT JOIN cp_historical_answer_pins h ON h.occurrence_id=o.id
      LEFT JOIN cp_answer_versions a ON a.id=h.answer_id LEFT JOIN cp_answer_provenance ap ON ap.answer_id=a.id
      WHERE o.original_file_id=? AND o.verification_state='verified' ORDER BY o.pdf_page,o.rowid`,fileId);
    const questions=await Promise.all(original.map(async ({pinnedStatus,...item})=>({
      ...item,question:await bank.getQuestion(item.id,item.revision),
      applicabilityAtOriginalAttempt:pinnedStatus??(paper.originalAttemptId ? (await evaluate(item,paper.originalAttemptId)).status : "pending"),
    })));
    return {...paper,mode:"historical",questions};
  }

  return {cloneSyllabus,reviseDraftNode,publishSyllabus,pinAttempt,syllabus,registerAmendment,amendment,reviewAmendment,detectAffected,queue,
    reviewCandidate,linkReplacement,decide,evaluate,selectCurrent,pinHistoricalAnswer,historicalPaper};
}
