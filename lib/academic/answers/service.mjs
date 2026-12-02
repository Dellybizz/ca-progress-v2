import { createQuestionBank } from "../question-bank/service.mjs";

function requireStaff(actor, capability) {
  if (!actor?.id || !actor.capabilities?.includes(capability)) throw new Error("Answer workflow access denied");
}

const originFor = {OFFICIAL:"official",CP:"ca-progress","AI-DRAFT":"ai-draft"};

export function createAnswerWorkflow({ db, ingestion, repository }) {
  const bind = (sql,...args) => db.prepare(sql).bind(...args);
  const first = (sql,...args) => bind(sql,...args).first();
  const all = async (sql,...args) => (await bind(sql,...args).all()).results;
  const bank = createQuestionBank({db});

  async function matches(actor, jobId) {
    requireStaff(actor,"academic.read");
    const handoff = await ingestion.approvedHandoff(actor,jobId);
    const source = handoff?.data.sources.paper;
    const [,family,kind,origin] = source?.identity_key.split(":") ?? [];
    if (!handoff || !family || kind !== "ANS" || !Object.hasOwn(originFor,origin)) throw new Error("Approved prepared answer required");
    const occurrences = await all(`SELECT o.id,o.question_id,o.question_revision,o.original_number,o.pdf_page,o.original_file_id,
      original.id AS document_id FROM cp_question_occurrences o
      JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
      JOIN cp_document_files f ON f.id=o.original_file_id
      JOIN cp_source_documents original ON original.id=f.document_id
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(o.question_id,o.question_revision)
      WHERE original.identity_key=? AND original.document_kind='question-paper' AND o.verification_state='verified'
        AND original.scheme_node_id=? AND original.paper_node_id=? AND original.attempt_id IS ?
        AND original.series_number IS ? AND original.rights_state='authorized'
        AND NOT EXISTS(SELECT 1 FROM cp_public_question_headers n WHERE n.question_id=o.question_id AND n.revision>o.question_revision)`,
      "prepared:"+family+":QP",source.scheme_node_id,source.paper_node_id,source.attempt_id,source.series_number);
    const questionPages = await all(`SELECT h.file_id,h.approved_json FROM cp_ingestion_handoffs h
      JOIN cp_document_files f ON f.id=h.file_id
      JOIN cp_source_documents d ON d.id=f.document_id
      JOIN cp_document_repository_state s ON s.document_id=d.id
      WHERE d.identity_key=? AND d.rights_state='authorized' AND s.stage NOT IN ('archived','superseded','rejected')`, "prepared:"+family+":QP");
    const questionsByFile = new Map(questionPages.map(row=>[row.file_id,JSON.parse(row.approved_json).paper.questions]));
    const entries = handoff.data.paper.questions;
    const matched = [];
    for (const entry of entries) {
      if (!entry.blocks.length && !entry.options.length) continue;
      const possible = occurrences.filter(o=>entry.label === o.original_number || entry.label.startsWith(o.original_number+"("));
      const longest = Math.max(0,...possible.map(o=>o.original_number.length));
      const candidates = possible.filter(o=>o.original_number.length===longest);
      const question = candidates.flatMap(candidate=>(questionsByFile.get(candidate.original_file_id) ?? [])
        .filter(q=>q.label===entry.label).map(q=>({...q,occurrenceId:candidate.id})));
      const unique = entries.filter(q=>q.label===entry.label).length===1 && candidates.length===1 && question.length===1;
      const partialLabel = entry.label.includes('(');
      const unsafe = !unique || (partialLabel && !question[0]?.parent) || (question[0]?.section ?? null)!==(entry.section ?? null)
        || Boolean(entry.scenarioId || question[0]?.scenarioId)
        || [entry,question[0]].some(q=>q?.blocks.some(block=>block.type==="choice-marker"));
      matched.push({label:entry.label,page:entry.locator.page,status:!candidates.length?"missing-question":unsafe?"needs-review":"matched",
        occurrenceId:!unsafe?candidates[0].id:null,
        candidateOccurrenceIds:question.length && entries.filter(q=>q.label===entry.label).length===1 ? [...new Set(question.map(q=>q.occurrenceId))] : []});
    }
    return { source, origin:originFor[origin], matched };
  }

  async function register(actor, {jobId, occurrenceId, labels, coverage, blocks, keys, rubric, matchEvidence = null}) {
    requireStaff(actor,"academic.edit");
    if (!Array.isArray(labels) || !labels.length || new Set(labels).size!==labels.length
      || !["partial","complete"].includes(coverage)) throw new Error("Invalid answer coverage");
    const result = await matches(actor,jobId);
    if (matchEvidence !== null) {
      requireStaff(actor,"academic.publish");
      if (typeof matchEvidence!=="string" || !matchEvidence.trim() || matchEvidence.length>2048) throw new Error("Record academic matching evidence");
    }
    const selected = result.matched.filter(m=>labels.includes(m.label) && (m.occurrenceId===occurrenceId
      || (matchEvidence && m.status==="needs-review" && m.candidateOccurrenceIds.includes(occurrenceId))));
    if (selected.length!==labels.length) throw new Error("Answer labels require a unique academic match");
    const occurrence = await first("SELECT * FROM cp_question_occurrences WHERE id=? AND verification_state='verified'",occurrenceId);
    if (!occurrence) throw new Error("Verified occurrence required");
    const existing = await first("SELECT answer_id FROM cp_answer_artifacts WHERE file_id=? AND occurrence_id=?",result.source.id,occurrenceId);
    if (existing) return {answerId:existing.answer_id};
    if (coverage==="complete") {
      const parts = await all(`SELECT p.label FROM cp_question_parts p
        WHERE p.question_id=? AND p.revision=? AND NOT EXISTS(
          SELECT 1 FROM cp_question_parts child WHERE child.question_id=p.question_id AND child.revision=p.revision AND child.parent_key=p.part_key)`,
        occurrence.question_id,occurrence.question_revision);
      if (!parts.length || parts.some(p=>!labels.includes(p.label))) throw new Error("Complete coverage requires every leaf part");
    }
    const [target] = await all(`SELECT f.document_id FROM cp_question_occurrences o
      JOIN cp_document_files f ON f.id=o.original_file_id WHERE o.id=?`,occurrenceId);
    if (result.origin==="official") await repository.linkDocuments(actor,result.source.document_id,target.document_id,"suggested_answer_to");
    const page = Math.min(...selected.map(entry=>entry.page));
    const options = {origin:result.origin,blocks,keys,rubric,
      ...(result.origin==="official"?{source:{fileId:result.source.id,page,originalNumber:occurrence.original_number}}:{})};
    const artifact = {fileId:result.source.id,occurrenceId,page,coverage,labels,matchEvidence};
    try {
      return {answerId:await bank.saveAnswer(actor,occurrence.question_id,occurrence.question_revision,options,artifact)};
    } catch(error) {
      const retry = await first("SELECT answer_id FROM cp_answer_artifacts WHERE file_id=? AND occurrence_id=?",result.source.id,occurrenceId);
      if (retry) return {answerId:retry.answer_id};
      throw error;
    }
  }

  return {matches,register};
}
