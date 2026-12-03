import { createApplicabilityService, eligibilityCte } from "../applicability/service.mjs";
import { createQuestionBank } from "../question-bank/service.mjs";
import { classifyPair } from "./repetition.mjs";
import { INITIAL_RULE, RULE_KEY, scoreDifficulty, scorePriority, validateRule } from "./rules.mjs";

const allowed = (actor, capability) => {
  if (!actor?.id || !actor.capabilities?.includes(capability)) throw new Error("Academic intelligence access denied");
};
const evidence = value => {
  if (typeof value !== "string" || !value.trim() || value.length > 4000) throw new Error("Review evidence required");
  return value.trim();
};

export const activeOccurrence = `o.verification_state='verified' AND d.rights_state='authorized'
  AND NOT EXISTS(SELECT 1 FROM cp_document_repository_state s WHERE s.document_id=d.id
    AND (s.stage IN ('archived','superseded','rejected') OR
      (s.current_original_id IS NOT NULL AND s.current_original_id<>o.original_file_id)))`;
const verifiedContent = "q.state='published' AND b.reviewer_id IS NOT NULL";
export const latestReview = `NOT EXISTS(SELECT 1 FROM cp_intelligence_relationships later
  WHERE (later.left_id,later.left_revision,later.right_id,later.right_revision,later.rule_key)=
    (r.left_id,r.left_revision,r.right_id,r.right_revision,r.rule_key)
  AND later.rule_revision>r.rule_revision AND later.state<>'pending')`;
export const repetitionScope = `WITH related AS (
  SELECT CASE WHEN left_id=?1 THEN right_id ELSE left_id END AS id,
         CASE WHEN left_id=?1 THEN right_revision ELSE left_revision END AS revision,kind
  FROM cp_intelligence_relationships r
  WHERE state='verified' AND ${latestReview} AND ((left_id=?1 AND left_revision=?2) OR (right_id=?1 AND right_revision=?2))
), pins AS (
  SELECT ?1 AS id,?2 AS revision UNION SELECT id,revision FROM related WHERE kind='exact_repeat'
)`;

const decoded = item => ({ ...item, evidence: JSON.parse(item.evidence_json) });
const distinct = items => new Set(items.filter(Boolean));

export function computeMetrics(occurrences, variants, conceptFrequency) {
  const pyq=occurrences.filter(row=>row.sourceType==="PYQ");
  const supplemental=occurrences.filter(row=>["RTP","MTP"].includes(row.sourceType));
  const attempts=list=>distinct(list.map(row=>row.attempt));
  return {
    pyqAppearances:pyq.length, rtpAppearances:occurrences.filter(row=>row.sourceType==="RTP").length,
    mtpAppearances:occurrences.filter(row=>row.sourceType==="MTP").length,
    totalVerifiedOccurrences:occurrences.length, distinctExaminationAttempts:attempts(occurrences).size,
    distinctPyqAttempts:attempts(pyq).size, distinctSupplementAttempts:attempts(supplemental).size,
    exactRepeatCount:Math.max(0,occurrences.length-1), variantCount:variants, conceptFrequency,
    lastAppearance:[...attempts(occurrences)].sort().at(-1)??null,
  };
}

export function createQuestionIntelligence({ db, now = () => new Date() }) {
  const bind=(sql,...params)=>db.prepare(sql).bind(...params);
  const first=(sql,...params)=>bind(sql,...params).first();
  const all=async(sql,...params)=>(await bind(sql,...params).all()).results;
  const bank=createQuestionBank({db});
  const applicability=createApplicabilityService({db});

  async function registerRule(actor, revision, settings = INITIAL_RULE) {
    allowed(actor,"academic.publish");
    if (!Number.isSafeInteger(revision) || revision<1) throw new Error("Invalid rule revision");
    await bind("INSERT INTO cp_classification_rule_versions(rule_key,revision,settings) VALUES(?,?,?)",
      RULE_KEY,revision,JSON.stringify(validateRule(settings))).run();
  }

  async function settings(revision) {
    const row=await first("SELECT settings FROM cp_classification_rule_versions WHERE rule_key=? AND revision=?",RULE_KEY,revision);
    if (!row) throw new Error("Classification rule version unavailable");
    return validateRule(JSON.parse(row.settings));
  }

  async function candidate(actor,a,b,ruleRevision) {
    allowed(actor,"academic.edit");
    if (a.id===b.id) throw new Error("Candidate requires distinct master questions");
    const [left,right]=[a,b].sort((x,y)=>x.id<y.id?-1:1);
    const read=async pin=>{
      const q=await bank.getQuestion(pin.id,pin.revision);
      const b=await first("SELECT fingerprint FROM cp_question_bank_versions WHERE question_id=? AND revision=?",pin.id,pin.revision);
      return q&&{...q,fingerprint:b?.fingerprint};
    };
    const [l,r,rule]=await Promise.all([read(left),read(right),settings(ruleRevision)]);
    if (!l||!r) throw new Error("Both question versions must be verified");
    if (l.level!==r.level || l.scheme!==r.scheme) throw new Error("Question schemes do not match");
    const found=classifyPair(l,r,rule.detector);
    if (!found) return null;
    const pins=[left.id,left.revision,right.id,right.revision,RULE_KEY,ruleRevision];
    await bind(`INSERT INTO cp_intelligence_relationships(id,left_id,left_revision,right_id,right_revision,rule_key,rule_revision,kind,confidence,evidence_json)
      VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(left_id,left_revision,right_id,right_revision,rule_key,rule_revision) DO NOTHING`,
      crypto.randomUUID(),...pins,found.kind,found.confidence,JSON.stringify(found.evidence)).run();
    return decoded(await first(`SELECT * FROM cp_intelligence_relationships
      WHERE (left_id,left_revision,right_id,right_revision,rule_key,rule_revision)=(?,?,?,?,?,?)`,...pins));
  }

  async function importRelationship(actor,pin,relation) {
    allowed(actor,"academic.publish");
    if(pin.id===relation.id||!["exact_repeat","reworded_repeat","numeric_variant","structural_variant","concept_related"].includes(relation.kind)){
      throw new Error("Invalid supplied relationship");
    }
    await settings(relation.ruleRevision);
    const lookup=entry=>first(`SELECT b.fingerprint,q.scheme,q.level FROM cp_public_question_headers q
      JOIN cp_question_bank_versions b USING(question_id,revision) WHERE q.question_id=? AND q.revision=?`,entry.id,entry.revision);
    const [current,other]=await Promise.all([lookup(pin),lookup(relation)]);
    if(!current||!other||current.scheme!==other.scheme||current.level!==other.level||
       (relation.kind==="exact_repeat"&&current.fingerprint!==other.fingerprint)){
      throw new Error("Relationship needs compatible verified question versions; exact repeats must match fingerprints");
    }
    const [left,right]=[pin,relation].sort((a,b)=>a.id<b.id?-1:1);
    const keys=[left.id,left.revision,right.id,right.revision,RULE_KEY,relation.ruleRevision];
    const reviewed=evidence(relation.evidence);
    await bind(`INSERT INTO cp_intelligence_relationships(id,left_id,left_revision,right_id,right_revision,rule_key,rule_revision,
      kind,confidence,evidence_json,state,reviewer_id,review_evidence,reviewed_at)
      VALUES(?,?,?,?,?,?,?,?,100,?,'verified',?,?,CURRENT_TIMESTAMP)
      ON CONFLICT(left_id,left_revision,right_id,right_revision,rule_key,rule_revision) DO NOTHING`,
      crypto.randomUUID(),...keys,relation.kind,JSON.stringify({source:"authorised-submission",evidence:reviewed}),actor.id,reviewed).run();
    const saved=await first(`SELECT kind,state FROM cp_intelligence_relationships WHERE
      (left_id,left_revision,right_id,right_revision,rule_key,rule_revision)=(?,?,?,?,?,?)`,...keys);
    if(saved?.kind!==relation.kind||saved.state!=="verified")throw new Error("Existing relationship requires reconciliation");
  }

  async function reviewCandidate(actor,id,state,reason) {
    allowed(actor,"academic.publish");
    if (!["verified","rejected"].includes(state)) throw new Error("Invalid review decision");
    const result=await first(`UPDATE cp_intelligence_relationships SET state=?,reviewer_id=?,review_evidence=?,reviewed_at=CURRENT_TIMESTAMP
      WHERE id=? AND state='pending' RETURNING *`,state,actor.id,evidence(reason),id);
    if (!result) throw new Error("Candidate is unavailable for review");
    return decoded(result);
  }

  async function reviewQueue(actor,limit=50) {
    allowed(actor,"academic.read");
    if (!Number.isInteger(limit)||limit<1||limit>100) throw new Error("Invalid queue limit");
    return (await all("SELECT * FROM cp_intelligence_relationships WHERE state='pending' ORDER BY confidence DESC,id LIMIT ?",limit)).map(decoded);
  }

  async function suggestNeighbors(actor,pin,ruleRevision,limit=20) {
    allowed(actor,"academic.edit");
    if (!Number.isInteger(limit)||limit<1||limit>50) throw new Error("Invalid candidate limit");
    const nearby=await all(`SELECT q.question_id AS id,q.revision FROM cp_question_bank_versions b
      JOIN question_versions q ON (q.question_id,q.revision)=(b.question_id,b.revision)
      JOIN cp_question_bank_versions anchor ON anchor.question_id=? AND anchor.revision=?
      WHERE ${verifiedContent} AND q.question_id<>anchor.question_id AND
      (b.chapter_node_id=anchor.chapter_node_id OR b.fingerprint=anchor.fingerprint)
      AND q.revision=(SELECT MAX(v.revision) FROM cp_public_question_headers v WHERE v.question_id=q.question_id)
      ORDER BY (b.fingerprint=anchor.fingerprint) DESC,q.question_id LIMIT ?`,pin.id,pin.revision,limit);
    const result=[];
    for (const other of nearby) {
      const found=await candidate(actor,pin,other,ruleRevision);
      if (found) result.push(found);
    }
    return result;
  }

  async function createFamily(actor,label,relationshipId) {
    allowed(actor,"academic.publish");
    const relation=await first("SELECT * FROM cp_intelligence_relationships WHERE id=? AND state='verified' AND kind<>'concept_related'",relationshipId);
    if (!relation) throw new Error("A verified repeat or variant is required");
    const id=crypto.randomUUID();
    await db.batch([
      bind("INSERT INTO cp_question_families(id,label) VALUES(?,?)",id,evidence(label)),
      ...[relation.left_id,relation.right_id].flatMap(questionId=>[
        bind("INSERT INTO cp_question_family_members VALUES(?,?)",id,questionId),
        bind("INSERT INTO cp_intelligence_family_evidence VALUES(?,?,?,?)",id,questionId,relationshipId,actor.id),
      ]),
    ]);
    return id;
  }

  async function addFamilyMember(actor,familyId,questionId,relationshipId) {
    allowed(actor,"academic.publish");
    const relation=await first(`SELECT r.id FROM cp_intelligence_relationships r
      JOIN cp_question_family_members m ON m.family_id=? AND
        ((r.left_id=? AND m.question_id=r.right_id) OR (r.right_id=? AND m.question_id=r.left_id))
      WHERE r.id=? AND r.state='verified' AND r.kind<>'concept_related'`,familyId,questionId,questionId,relationshipId);
    if (!relation) throw new Error("A verified relationship to a family member is required");
    await db.batch([
      bind("INSERT INTO cp_question_family_members VALUES(?,?) ON CONFLICT DO NOTHING",familyId,questionId),
      bind("INSERT INTO cp_intelligence_family_evidence VALUES(?,?,?,?) ON CONFLICT DO NOTHING",familyId,questionId,relationshipId,actor.id),
    ]);
  }

  async function family(actor,familyId) {
    allowed(actor,"academic.read");
    const record=await first("SELECT id,label FROM cp_question_families WHERE id=?",familyId);
    if (!record) return null;
    return {...record,members:await all(`SELECT m.question_id,e.relationship_id FROM cp_question_family_members m
      LEFT JOIN cp_intelligence_family_evidence e USING(family_id,question_id) WHERE m.family_id=? ORDER BY m.question_id`,familyId)};
  }

  async function recordCoverage(actor,documentId,fileId,reason) {
    allowed(actor,"academic.publish");
    const record=await first(`INSERT INTO cp_intelligence_coverage(document_id,file_id,reviewer_id,evidence)
      SELECT d.id,s.current_original_id,?,? FROM cp_source_documents d
      JOIN cp_document_repository_state s ON s.document_id=d.id
      JOIN cp_document_files f ON f.id=s.current_original_id AND f.document_id=d.id AND f.role='original'
      WHERE d.id=? AND s.current_original_id=? AND d.source_type IN ('PYQ','RTP','MTP')
      AND d.rights_state='authorized' AND s.stage IN ('verified','approved','published')
      ON CONFLICT(document_id) DO UPDATE SET file_id=excluded.file_id,reviewer_id=excluded.reviewer_id,
      evidence=excluded.evidence,reviewed_at=CURRENT_TIMESTAMP RETURNING document_id`,actor.id,evidence(reason),documentId,fileId);
    if (!record) throw new Error("Coverage requires a verified current original");
  }

  const occurrences=(pin,targetMonth=null)=>all(`${repetitionScope}
    SELECT DISTINCT o.id,o.original_file_id AS fileId,d.id AS documentId,d.source_type AS sourceType,a.attempt_key AS attempt
    FROM pins p JOIN cp_question_occurrences o ON (o.question_id,o.question_revision)=(p.id,p.revision)
    JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
    JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
    LEFT JOIN cp_attempt_keys a ON a.id=d.attempt_id
    WHERE ${activeOccurrence} AND (?3 IS NULL OR a.attempt_key<=?3)
    ORDER BY attempt,o.id`,pin.id,pin.revision,targetMonth);

  async function metrics(actor,pin,targetMonth=null) {
    allowed(actor,"academic.read");
    const [rows,variant,concept]=await Promise.all([
      occurrences(pin,targetMonth),
      first(`${repetitionScope} SELECT count(DISTINCT id) AS total FROM related
      WHERE kind IN ('reworded_repeat','numeric_variant','structural_variant')`,pin.id,pin.revision),
      first(`SELECT count(DISTINCT other.question_id) AS total FROM cp_question_academic_links l
        JOIN cp_question_academic_links other ON (other.taxonomy_revision_id,other.node_id)=(l.taxonomy_revision_id,l.node_id)
        JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(other.question_id,other.question_revision)
        JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
        WHERE l.question_id=? AND l.question_revision=? AND b.reviewer_id IS NOT NULL`,pin.id,pin.revision),
    ]);
    return computeMetrics(rows,variant.total,concept.total);
  }

  async function calculate(actor,pin,{attemptId,ruleRevision,kind,observations},{expectedCategory=null}={}) {
    allowed(actor,"academic.edit");
    if (!["priority","difficulty"].includes(kind)) throw new Error("Invalid score kind");
    const rule=await settings(ruleRevision);
    const question=await first(`SELECT q.subject,q.state,b.reviewer_id,a.attempt_key AS targetMonth,
      t.scheme_node_id AS schemeId
      FROM cp_question_bank_versions b JOIN question_versions q ON (q.question_id,q.revision)=(b.question_id,b.revision)
      JOIN cp_taxonomy_revisions t ON t.id=b.taxonomy_revision_id JOIN cp_attempt_keys a ON a.scheme_node_id=t.scheme_node_id AND a.id=?
      WHERE q.question_id=? AND q.revision=?`,attemptId,pin.id,pin.revision);
    if (!question) throw new Error("Question or target attempt unavailable");
    const eligible=question.state==="published"&&Boolean(question.reviewer_id);
    const inputEvidence=evidence(observations?.evidence);
    let inputs;
    if (kind==="difficulty") {
      inputs={subject:question.subject,eligible,factors:observations.factors??{},evidence:inputEvidence};
    } else {
      const reviewed=await all(`SELECT c.document_id,c.file_id,c.reviewer_id,c.evidence,c.reviewed_at,
        d.source_type,a.attempt_key FROM cp_intelligence_coverage c
        JOIN cp_source_documents d ON d.id=c.document_id JOIN cp_document_repository_state s ON s.document_id=d.id
        JOIN cp_attempt_keys a ON a.id=d.attempt_id
        WHERE d.scheme_node_id=? AND a.attempt_key<=? AND c.file_id=s.current_original_id AND d.rights_state='authorized'
        AND s.stage IN ('verified','approved','published')
        AND d.paper_node_id IN (WITH RECURSIVE lineage(node_id,parent_id,revision_id) AS (
          SELECT m.node_id,m.parent_id,m.revision_id FROM cp_question_bank_versions b
          JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(b.taxonomy_revision_id,b.chapter_node_id)
          WHERE b.question_id=? AND b.revision=?
          UNION ALL SELECT m.node_id,m.parent_id,m.revision_id FROM cp_taxonomy_memberships m
          JOIN lineage l ON m.node_id=l.parent_id AND m.revision_id=l.revision_id
        ) SELECT node_id FROM lineage) ORDER BY c.document_id`,question.schemeId,question.targetMonth,pin.id,pin.revision);
      const files=new Set(reviewed.map(doc=>doc.file_id));
      const rows=(await occurrences(pin,question.targetMonth)).filter(row=>files.has(row.fileId));
      const coverage={
        pyqAttempts:[...distinct(reviewed.filter(doc=>doc.source_type==="PYQ").map(doc=>doc.attempt_key))].sort(),
        rtpMtpAttempts:[...distinct(reviewed.filter(doc=>["RTP","MTP"].includes(doc.source_type)).map(doc=>doc.attempt_key))].sort(),
        documents:reviewed, occurrenceIds:rows.map(row=>row.id),
      };
      inputs={eligibility:eligible?(await applicability.evaluate(pin,attemptId)).status:"pending",coverage,
        metrics:computeMetrics(rows,0,0), targetMonth:question.targetMonth,
        syllabusImportance:observations.syllabusImportance??null,amendmentRelevance:observations.amendmentRelevance??null,evidence:inputEvidence};
    }
    const explanation=kind==="priority"?scorePriority(rule.priority,inputs):scoreDifficulty(rule.difficulty,inputs);
    if(expectedCategory!==null&&explanation.category!==expectedCategory)throw Error("Supplied difficulty does not match approved scoring factors");
    const id=crypto.randomUUID(),calculatedAt=now().toISOString();
    await bind(`INSERT INTO cp_intelligence_score_runs(id,question_id,question_revision,attempt_id,rule_key,rule_revision,
      score_kind,status,score,category,inputs_json,explanation_json,calculated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    id,pin.id,pin.revision,attemptId,RULE_KEY,ruleRevision,kind,explanation.status,explanation.score,explanation.category,
    JSON.stringify(inputs),JSON.stringify(explanation),calculatedAt).run();
    return {id,ruleRevision,calculatedAt,inputs,...explanation};
  }

  async function refreshPriority(actor) {
    allowed(actor,"academic.edit");
    const cutoff=new Date(now().getTime()-24*60*60*1000).toISOString();
    const candidates=await all(`WITH latest AS (
      SELECT r.*,row_number() OVER(PARTITION BY question_id,question_revision,attempt_id,rule_revision
        ORDER BY calculated_at DESC,rowid DESC) AS position
      FROM cp_intelligence_score_runs r WHERE r.rule_key=? AND r.score_kind='priority'
    ) SELECT r.question_id AS id,r.question_revision AS revision,r.attempt_id AS attemptId,
      r.rule_revision AS ruleRevision,r.inputs_json AS inputs
    FROM latest r JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(r.question_id,r.question_revision)
    WHERE r.position=1 AND r.calculated_at<=?
      AND NOT EXISTS(SELECT 1 FROM cp_public_question_headers newer
        WHERE newer.question_id=q.question_id AND newer.revision>q.revision)
    ORDER BY r.calculated_at,r.question_id,r.question_revision,r.attempt_id,r.rule_revision LIMIT 8`,RULE_KEY,cutoff);
    for(const row of candidates){
      try {
        const {evidence,syllabusImportance,amendmentRelevance}=JSON.parse(row.inputs);
        await calculate(actor,row,{attemptId:row.attemptId,ruleRevision:row.ruleRevision,kind:"priority",
          observations:{evidence,syllabusImportance,amendmentRelevance}});
      }catch(error){
        console.warn("Academic priority refresh failed",row.id,error instanceof Error?error.name:"unknown");
      }
    }
  }

  async function filter(actor,{attemptId,ruleRevision,chapterId=null,topicId=null,sourceType=null,sourceAttemptId=null,
    minimumMarksHalf=null,formats=[],amendmentSensitive=false,difficulty=null,hot=false,mostRepeated=false,latest=false,limit=50}={}) {
    allowed(actor,"academic.read");
    if (!Number.isInteger(limit)||limit<1||limit>100 || !Array.isArray(formats)||formats.length>8) throw new Error("Invalid filter");
    if ((hot||difficulty) && (!attemptId||!Number.isInteger(ruleRevision))) throw new Error("Target attempt and rule version required");
    const ordering=hot?"priority_score DESC":mostRepeated?"verified_occurrence_count DESC":latest?"last_appearance DESC":"q.title COLLATE NOCASE";
    const conditions=[
      chapterId&&["b.chapter_node_id=?",chapterId],
      topicId&&[`EXISTS(SELECT 1 FROM cp_question_academic_links t
        WHERE (t.question_id,t.question_revision)=(q.question_id,q.revision) AND t.node_id=?)`,topicId],
      minimumMarksHalf!==null&&["b.marks_half>=?",minimumMarksHalf],
      formats.length&&["b.format IN (SELECT value FROM json_each(?))",JSON.stringify(formats)],
      (sourceType||sourceAttemptId)&&[`EXISTS(SELECT 1 FROM question_sources s WHERE s.id=q.question_id AND s.revision=q.revision
        AND (? IS NULL OR s.source_type=?) AND (? IS NULL OR s.attempt_id=?))`,sourceType,sourceType,sourceAttemptId,sourceAttemptId],
      amendmentSensitive&&[`(a.status='amendment_required'
        OR (pr.status='scored' AND CAST(json_extract(pr.inputs_json,'$.amendmentRelevance') AS REAL)>0))`],
      difficulty&&["df.status='scored' AND df.category=?",difficulty],
      mostRepeated&&["coalesce(s.total,0)>1"],
      hot&&["a.status='applicable' AND pr.status='scored' AND pr.category IN ('hot','very-high')"],
    ].filter(Boolean);
    return all(`${eligibilityCte}, scores AS (
        SELECT r.*,row_number() OVER(PARTITION BY question_id,question_revision,score_kind ORDER BY calculated_at DESC,rowid DESC) AS position
        FROM cp_intelligence_score_runs r WHERE attempt_id=? AND rule_key=? AND rule_revision=?
      ), exact_edges AS (
        SELECT left_id AS anchor,left_revision AS anchor_revision,right_id AS other,right_revision AS other_revision
        FROM cp_intelligence_relationships r WHERE kind='exact_repeat' AND state='verified' AND ${latestReview}
        UNION ALL SELECT right_id,right_revision,left_id,left_revision FROM cp_intelligence_relationships r
        WHERE kind='exact_repeat' AND state='verified' AND ${latestReview}
      ), sources AS (
        SELECT o.id,o.question_id,o.question_revision,d.source_type,d.attempt_id,t.attempt_key
        FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
        JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
        LEFT JOIN cp_attempt_keys t ON t.id=d.attempt_id WHERE ${activeOccurrence}
      ), question_sources AS (
        SELECT question_id AS id,question_revision AS revision,id AS occurrence_id,source_type,attempt_id,attempt_key FROM sources
        UNION SELECT e.anchor,e.anchor_revision,s.id,s.source_type,s.attempt_id,s.attempt_key FROM exact_edges e
        JOIN sources s ON (s.question_id,s.question_revision)=(e.other,e.other_revision)
      ), summary AS (
        SELECT id,revision,count(*) AS total,max(attempt_key) AS last FROM question_sources GROUP BY id,revision
      )
      SELECT q.question_id AS id,q.revision,q.title,b.format,b.chapter_node_id,b.marks_half,
        df.category AS difficulty,pr.category AS priority,pr.score AS priority_score,
        coalesce(s.total,0) AS verified_occurrence_count,s.last AS last_appearance
      FROM cp_public_question_headers q JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
      LEFT JOIN eligibility a ON (a.id,a.revision)=(q.question_id,q.revision)
      LEFT JOIN scores pr ON (pr.question_id,pr.question_revision)=(q.question_id,q.revision) AND pr.position=1 AND pr.score_kind='priority'
      LEFT JOIN scores df ON (df.question_id,df.question_revision)=(q.question_id,q.revision) AND df.position=1 AND df.score_kind='difficulty'
      LEFT JOIN summary s ON (s.id,s.revision)=(q.question_id,q.revision)
      WHERE b.reviewer_id IS NOT NULL AND q.revision=(SELECT MAX(v.revision) FROM cp_public_question_headers v WHERE v.question_id=q.question_id)
      ${conditions.map(([condition])=>"AND ("+condition+")").join(" ")}
      ORDER BY ${ordering},q.question_id LIMIT ?`,attemptId??null,attemptId??null,RULE_KEY,ruleRevision??null,...conditions.flatMap(([, ...values])=>values),limit);
  }

  async function explain(actor,id) {
    allowed(actor,"academic.read");
    const record=await first("SELECT * FROM cp_intelligence_score_runs WHERE id=?",id);
    if (!record) return null;
    const inputs=JSON.parse(record.inputs_json);
    const rule=await settings(record.rule_revision);
    const recalculated=record.score_kind==="priority"?scorePriority(rule.priority,inputs):scoreDifficulty(rule.difficulty,inputs);
    return {record,inputs,explanation:JSON.parse(record.explanation_json),recalculated};
  }

  return { registerRule,candidate,importRelationship,reviewCandidate,reviewQueue,suggestNeighbors,createFamily,addFamilyMember,family,
    recordCoverage,metrics,calculate,refreshPriority,explain,filter };
}
