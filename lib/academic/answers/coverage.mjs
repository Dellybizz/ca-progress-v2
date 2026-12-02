function authorize(actor,capability) {
  if (!actor?.id || !actor.capabilities?.includes(capability)) throw new Error("Answer coverage access denied");
}

const records = `WITH scopes AS (SELECT question_id,question_revision,id AS occurrence_id FROM cp_question_occurrences WHERE verification_state='verified'
  UNION ALL SELECT question_id,question_revision,NULL FROM cp_missing_answer_tasks
  WHERE NOT EXISTS(SELECT 1 FROM cp_question_occurrences o WHERE (o.question_id,o.question_revision)=(cp_missing_answer_tasks.question_id,cp_missing_answer_tasks.question_revision) AND o.verification_state='verified')
), readiness AS (
  SELECT a.question_id,a.question_revision,scope.occurrence_id,
    max(CASE WHEN a.state='published' AND p.reviewer_id IS NOT NULL AND p.origin IN ('official','ca-progress')
      AND (a.official_file_id IS NULL OR EXISTS (SELECT 1 FROM cp_document_files f JOIN cp_source_documents s ON s.id=f.document_id
        WHERE f.id=a.official_file_id AND s.rights_state='authorized'))
      AND (r.file_id IS NULL OR EXISTS(SELECT 1 FROM cp_document_files f JOIN cp_source_documents s ON s.id=f.document_id
        WHERE f.id=r.file_id AND s.rights_state='authorized'))
      THEN CASE WHEN r.coverage='partial' THEN 1 ELSE 2 END ELSE 0 END) AS verified,
    max(CASE WHEN a.state='published' AND p.reviewer_id IS NOT NULL AND p.origin='official'
      AND coalesce(r.coverage,'complete')='complete' AND EXISTS(SELECT 1 FROM cp_document_files f JOIN cp_source_documents s ON s.id=f.document_id
        WHERE f.id=a.official_file_id AND s.rights_state='authorized') THEN 1 ELSE 0 END) AS official,
    max(CASE WHEN p.origin='ai-draft' AND a.state='draft' THEN 1 ELSE 0 END) AS ai,
    max(CASE WHEN p.origin<>'ai-draft' AND a.state='draft' THEN 1 ELSE 0 END) AS pending
  FROM cp_answer_versions a JOIN cp_answer_provenance p ON p.answer_id=a.id
  LEFT JOIN cp_answer_artifacts r ON r.answer_id=a.id
  JOIN scopes scope ON (scope.question_id,scope.question_revision)=(a.question_id,a.question_revision)
    AND (r.occurrence_id IS NULL OR r.occurrence_id=scope.occurrence_id)
  GROUP BY a.question_id,a.question_revision,scope.occurrence_id
), inventory AS (
  SELECT t.*, q.subject,q.chapter, b.chapter_node_id, o.id AS occurrence_id, o.original_number,
    d.attempt_id,d.source_type,d.official_url,
    CASE WHEN t.work_state='correction-required' THEN 'correction-required'
      WHEN EXISTS(SELECT 1 FROM cp_question_applicability u WHERE u.question_id=t.question_id
        AND u.question_revision=t.question_revision AND u.attempt_id=d.attempt_id AND u.status='amendment_required') THEN 'amendment-required'
      WHEN r.official=1 THEN 'official-available'
      WHEN r.verified=2 THEN 'verified-ca-progress'
      WHEN r.verified=1 THEN 'partially-answered'
      WHEN r.pending=1 THEN 'awaiting-verification'
      WHEN r.ai=1 THEN 'ai-draft'
      WHEN t.work_state='generation-pending' THEN 'generation-pending'
      ELSE 'missing' END AS answer_status
  FROM cp_missing_answer_tasks t
  JOIN question_versions q ON (q.question_id,q.revision)=(t.question_id,t.question_revision) AND q.state='published'
  JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(t.question_id,t.question_revision)
  LEFT JOIN cp_question_occurrences o ON (o.question_id,o.question_revision)=(t.question_id,t.question_revision)
    AND o.verification_state='verified'
  LEFT JOIN readiness r ON (r.question_id,r.question_revision)=(t.question_id,t.question_revision) AND r.occurrence_id IS o.id
  LEFT JOIN cp_document_files f ON f.id=o.original_file_id
  LEFT JOIN cp_source_documents d ON d.id=f.document_id
  WHERE NOT EXISTS(SELECT 1 FROM question_versions newer WHERE newer.question_id=q.question_id AND newer.revision>q.revision AND newer.state='published')
)`;

export function createAnswerCoverage({db}) {
  const filters = {subject:"subject",chapter:"chapter_node_id",attempt:"attempt_id",source:"source_type",number:"original_number",priority:"priority",status:"answer_status"};
  async function list(actor, params, summary = false, total = false) {
    authorize(actor,"academic.read");
    const clauses = [], values = [];
    for (const [key,column] of Object.entries(filters)) {
      const value=params.get(key);
      if (value!==null) { clauses.push("i."+column+"=?"); values.push(key==="priority"?Number(value):value); }
    }
    if (params.has("topic")) {
      clauses.push("EXISTS(SELECT 1 FROM cp_question_academic_links l WHERE (l.question_id,l.question_revision)=(i.question_id,i.question_revision) AND l.node_id=?)");
      values.push(params.get("topic"));
    }
    if (!summary && !params.has("status")) clauses.push("i.answer_status NOT IN ('official-available','verified-ca-progress')");
    if (summary) clauses.push("i.occurrence_id IS NOT NULL");
    const where = clauses.length ? " WHERE "+clauses.join(" AND ") : "";
    const groups = {subject:"subject",chapter:"chapter_node_id",attempt:"attempt_id"};
    const group = Object.hasOwn(groups,params.get("group")) ? groups[params.get("group")] : null;
    const select = total ? "count(DISTINCT i.occurrence_id) AS occurrences,count(DISTINCT i.question_id) AS master_questions" : summary ? `${group ? "i."+group+" AS bucket," : ""} i.answer_status,count(DISTINCT i.occurrence_id) AS occurrences,
       count(DISTINCT i.question_id) AS master_questions` : "i.*";
    const tail = total ? "" : summary ? " GROUP BY "+(group ? "i."+group+"," : "")+" i.answer_status"
      : " ORDER BY i.priority DESC,i.question_id,i.occurrence_id LIMIT 100 OFFSET ?";
    if (!summary) values.push(Math.max(0,Math.min(100000,Number.parseInt(params.get("offset"),10)||0)));
    return (await db.prepare(records+" SELECT "+select+" FROM inventory i"+where+tail).bind(...values).all()).results;
  }

  async function update(actor,{questionId,revision,priority,workState}) {
    authorize(actor,"academic.edit");
    if (!Number.isInteger(priority)||priority<0||priority>100||!["open","generation-pending","correction-required"].includes(workState)) {
      throw new Error("Invalid answer task state");
    }
    const row = await db.prepare(`UPDATE cp_missing_answer_tasks SET priority=?,work_state=?
      WHERE question_id=? AND question_revision=? RETURNING question_id`).bind(priority,workState,questionId,revision).first();
    if (!row) throw new Error("Answer task unavailable");
  }
  return {list,update};
}
