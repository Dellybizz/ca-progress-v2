// Call only with an answer returned by an actor-scoped practice or released-test lookup.
export async function resolveAnswerReference(db, answer) {
  if (!answer || !["official","official-reference","ca-progress"].includes(answer.origin)) return null;
  return db.prepare(`SELECT a.id AS answerId,a.revision AS answerVersion,f.document_id AS documentId,
    f.revision AS documentVersion,f.id AS fileId,f.sha256,coalesce(r.page,p.source_page) AS page
    FROM cp_answer_versions a JOIN cp_answer_provenance p ON p.answer_id=a.id
    LEFT JOIN cp_answer_artifacts r ON r.answer_id=a.id
    JOIN cp_document_files f ON f.id=coalesce(r.file_id,a.official_file_id)
    JOIN cp_source_documents d ON d.id=f.document_id
    JOIN cp_document_repository_state s ON s.document_id=d.id
    WHERE a.id=? AND a.state='published' AND p.reviewer_id IS NOT NULL
      AND d.document_kind IN ('answer','combined') AND d.rights_state='authorized' AND s.stage='published' AND s.approved_file_id=f.id
      AND (f.role<>'edition' OR s.adaptation_allowed=1)
      AND coalesce(r.page,p.source_page) BETWEEN 1 AND coalesce(f.page_count,300)`).bind(answer.id).first();
}
