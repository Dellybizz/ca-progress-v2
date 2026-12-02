import { eligibilityCte } from "../applicability/service.mjs";
import { activeOccurrence, computeMetrics, repetitionScope } from "./service.mjs";
import { RULE_KEY } from "./rules.mjs";

const factors = {
  priority: ["examFrequency","recency","syllabusImportance","rtpMtpFrequency","amendmentRelevance"],
  difficulty: ["conceptComplexity","reasoning","solvingSteps","solvingTime","traps"],
};

export async function readStudentInsights(db,id,revision,target="") {
  if (!id || !Number.isSafeInteger(revision) || revision<1) return null;
  const bind=(sql,...args)=>db.prepare(sql).bind(...args);
  const all=async(sql,...args)=>(await bind(sql,...args).all()).results??[];
  const question=await bind(`SELECT q.title,q.subject,q.chapter FROM cp_public_question_headers q
    JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
    WHERE q.question_id=? AND q.revision=? AND b.reviewer_id IS NOT NULL`,id,revision).first();
  if (!question) return null;
  const targetRow=target ? await bind("SELECT attempt_key AS month FROM cp_attempt_keys WHERE id=?",target).first() : null;
  const pins=[id,revision];
  const [sources,relations,runs,eligible]=await Promise.all([
    all(`${repetitionScope} SELECT DISTINCT o.id,d.source_type AS sourceType,a.attempt_key AS attempt,
      o.original_number AS originalNumber,d.series_number AS series,
      o.question_id AS questionId,o.question_revision AS revision
      FROM pins p JOIN cp_question_occurrences o ON (o.question_id,o.question_revision)=(p.id,p.revision)
      JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(p.id,p.revision)
      JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(p.id,p.revision) AND b.reviewer_id IS NOT NULL
      JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
      LEFT JOIN cp_attempt_keys a ON a.id=d.attempt_id
      WHERE ${activeOccurrence} AND (?3 IS NULL OR a.attempt_key<=?3)
      ORDER BY attempt DESC,sourceType,originalNumber`,...pins,targetRow?.month??null),
    all(`${repetitionScope}, reviewed AS (
      SELECT DISTINCT r.id,r.revision,r.kind,q.title,q.subject FROM related r
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(r.id,r.revision)
      JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(r.id,r.revision) AND b.reviewer_id IS NOT NULL
    ), ranked AS (
      SELECT *,count(*) OVER(PARTITION BY kind) AS total,
        row_number() OVER(PARTITION BY kind ORDER BY title,id,revision DESC) AS position FROM reviewed
    ) SELECT id,revision,kind,title,subject,total FROM ranked WHERE position<=8 ORDER BY kind,position`,...pins),
    targetRow ? all(`WITH latest AS (
      SELECT score_kind AS kind,status,score,category,rule_revision AS ruleRevision,explanation_json AS explanation,
        row_number() OVER(PARTITION BY score_kind ORDER BY rule_revision DESC,calculated_at DESC,rowid DESC) AS position
      FROM cp_intelligence_score_runs WHERE question_id=? AND question_revision=? AND attempt_id=? AND rule_key=?
    ) SELECT kind,status,score,category,ruleRevision,explanation FROM latest WHERE position=1`,...pins,target,RULE_KEY) : [],
    targetRow ? bind(`${eligibilityCte} SELECT status FROM eligibility WHERE id=? AND revision=?`,target,...pins).first() : null,
  ]);
  const applicability=targetRow?(eligible?.status??"pending"):null;
  const scores={priority:null,difficulty:null};
  for (const row of runs) {
    if (row.kind==="priority"&&applicability!=="applicable") continue;
    const {explanation,...score}=row;
    const contributions=JSON.parse(explanation)?.contributions??{};
    scores[row.kind]={...score,contributions:factors[row.kind].flatMap(key=>Number.isFinite(contributions[key])?[{key,points:contributions[key]}]:[])};
  }
  return {question,applicability,target:targetRow?.month??null,scores,
    metrics:computeMetrics(sources,0,0),sources:sources.slice(0,20),relations};
}
