import { eligibilityCte } from "../applicability/service.mjs";
import { activeOccurrence, latestReview } from "../intelligence/service.mjs";
import { RULE_KEY } from "../intelligence/rules.mjs";
import { artifactRights, officialSource } from "../question-bank/service.mjs";
import { scopes } from "./filters.mjs";
import { smartCategories } from "./categories.mjs";

const PAGE_SIZE = 12;
const targetEligible = "(applicability='applicable' OR (applicability='pending' AND answer='missing'))";
const categoryRules = {
  "most-repeated":"examAppearances>=2",
  hot:"priority IN ('hot','very-high')",
  "weak-topics":"weakTopic=1",
  "latest-pyqs":"sourceType='PYQ'",
  "high-marks":"marksHalf>=16",
  amendments:"amended=1",
  unattempted:"i.owner IS NOT NULL AND completed=0 AND selfCompleted=0",
  "previously-incorrect":"verifiedIncorrect=1",
  "important-topics":"priority IN ('important','hot','very-high') AND hasTopic=1",
  "due-for-revision":"i.owner IS NOT NULL AND revisionStatus='due'",
  easy:"difficulty='easy'",
  medium:"difficulty='medium'",
  hard:"difficulty='hard'",
};
const orderBy = {
  newest: "sourceMonth DESC, created DESC, id",
  repeated: "repeatCount DESC, sourceMonth DESC, id",
  examRepeated: "examAppearances DESC, sourceMonth DESC, id",
  priority: "priorityScore DESC NULLS LAST, sourceMonth DESC, id",
  difficulty: "difficultyScore DESC NULLS LAST, sourceMonth DESC, id",
  random: "((unicode(substr(id,1+seed%8,1))*7919 + unicode(substr(id,25+seed%9,1))*104729 + seed)%65521), id",
};
const ordering = filters => orderBy[filters.order==="repeated"&&filters.category==="most-repeated"?"examRepeated":filters.order];

function catalogueQuery(filters, userId, now, selecting = false) {
  const target = filters.target || null;
  const nodes = Object.fromEntries(scopes.filter(key => filters[key]).map(key => [key, filters[key]]));
  const query = `${eligibilityCte},
  input AS (SELECT ? AS filters, ? AS owner, ? AS now_ms),
  scope_paths(id,revision,taxonomy_revision_id,node_id,parent_id) AS (
    SELECT question_id,revision,taxonomy_revision_id,node_id,parent_id FROM question_scope
    UNION
    SELECT l.question_id,l.question_revision,m.revision_id,m.node_id,m.parent_id
      FROM cp_question_academic_links l JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(l.taxonomy_revision_id,l.node_id)
    UNION
    SELECT sp.id,sp.revision,m.revision_id,m.node_id,m.parent_id
      FROM scope_paths sp JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(sp.taxonomy_revision_id,sp.parent_id)
  ), direct_sources AS (
    SELECT o.id AS occurrence_id,o.question_id,o.question_revision,o.original_number,t.attempt_key,d.attempt_id,
      d.source_type,d.series_number,d.original_series_designation
    FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
    JOIN cp_document_files f ON f.id=o.original_file_id JOIN cp_source_documents d ON d.id=f.document_id
    LEFT JOIN cp_attempt_keys t ON t.id=d.attempt_id
    WHERE ${activeOccurrence}
  ), filtered_sources AS (
    SELECT d.*,row_number() OVER(PARTITION BY d.question_id,d.question_revision ORDER BY d.attempt_key DESC,d.source_type,d.series_number,d.occurrence_id) AS position
    FROM direct_sources d CROSS JOIN input i
    WHERE (json_extract(i.filters,'$.category')<>'latest-pyqs' OR d.source_type='PYQ')
      AND (json_array_length(i.filters,'$.source')=0 OR d.source_type IN (SELECT value FROM json_each(i.filters,'$.source')))
      AND (coalesce(json_extract(i.filters,'$.attempt'),'')='' OR d.attempt_id=json_extract(i.filters,'$.attempt'))
      AND (json_extract(i.filters,'$.series') IS NULL OR (d.source_type='MTP' AND d.series_number=json_extract(i.filters,'$.series')))
  ), exact_edges AS (
    SELECT left_id AS anchor,left_revision AS anchor_revision,right_id AS other,right_revision AS other_revision
      FROM cp_intelligence_relationships r WHERE kind='exact_repeat' AND state='verified' AND ${latestReview}
    UNION ALL SELECT right_id,right_revision,left_id,left_revision FROM cp_intelligence_relationships r
      WHERE kind='exact_repeat' AND state='verified' AND ${latestReview}
  ), repeat_sources AS (
    SELECT question_id AS id,question_revision AS revision,occurrence_id,source_type,attempt_key FROM direct_sources
    UNION SELECT e.anchor,e.anchor_revision,d.occurrence_id,d.source_type,d.attempt_key FROM exact_edges e
      JOIN direct_sources d ON (d.question_id,d.question_revision)=(e.other,e.other_revision)
      JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(e.other,e.other_revision)
      JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(e.other,e.other_revision) AND b.reviewer_id IS NOT NULL
  ), repeats AS (
    SELECT r.id,r.revision,count(*) AS total,
      count(*) FILTER (WHERE r.source_type='PYQ' AND (a.id IS NULL OR r.attempt_key<=a.attempt_key)) AS actual_exam
      FROM repeat_sources r CROSS JOIN input i LEFT JOIN cp_attempt_keys a ON a.id=json_extract(i.filters,'$.target') GROUP BY r.id,r.revision
  ), scores AS (
    SELECT s.*,row_number() OVER(PARTITION BY question_id,question_revision,score_kind
      ORDER BY rule_revision DESC,calculated_at DESC,rowid DESC) AS position
    FROM cp_intelligence_score_runs s WHERE s.attempt_id=? AND s.rule_key=?
  ), activity AS (
    SELECT e.* FROM cp_student_activity e CROSS JOIN input i
    LEFT JOIN cp_student_activity_voids v ON (v.user_id,v.event_id)=(e.user_id,e.event_id)
    WHERE e.user_id=i.owner AND e.mode='practice' AND v.event_id IS NULL
  ), verified_outcomes AS (
    SELECT s.question_id,s.question_revision,json_extract(a.details_json,'$.outcome') AS outcome,
      row_number() OVER(PARTITION BY s.question_id ORDER BY a.occurred_ms DESC,a.sequence DESC) AS position
    FROM activity a JOIN activity s ON s.event_id=a.submission_event_id AND s.kind='submission'
    WHERE a.kind='evaluation' AND json_extract(a.details_json,'$.confidence')='verified'
      AND json_extract(a.details_json,'$.method') IN ('objective_key','reviewed_rubric')
      AND coalesce(json_extract(s.details_json,'$.afterReveal'),0)=0
      AND NOT EXISTS(SELECT 1 FROM activity h WHERE h.session_id=s.session_id AND h.item_key=s.item_key
        AND h.kind IN ('hint','reveal') AND h.sequence<s.sequence)
  ), weak_topics AS (
    SELECT l.node_id FROM verified_outcomes v JOIN cp_question_academic_links l
      ON (l.question_id,l.question_revision)=(v.question_id,v.question_revision)
    JOIN cp_taxonomy_nodes n ON n.id=l.node_id AND n.kind='topic'
    WHERE v.position=1 AND v.outcome IN ('correct','incorrect')
    GROUP BY l.node_id HAVING count(DISTINCT v.question_id)>=2
      AND count(DISTINCT v.question_id) FILTER (WHERE v.outcome='incorrect')*2>count(DISTINCT v.question_id)
  ), revision_due AS (
    SELECT s.question_id,s.question_revision,s.due_at_ms FROM cp_student_revision_schedule s CROSS JOIN input i
    WHERE s.user_id=i.owner AND s.rule_revision=(SELECT max(rule_revision) FROM cp_student_revision_schedule x
      WHERE (x.user_id,x.question_id,x.question_revision)=(s.user_id,s.question_id,s.question_revision))
  ), latest AS (
    SELECT q.question_id AS id, max(q.revision) AS revision FROM cp_public_question_headers q
    JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
    CROSS JOIN input i WHERE b.reviewer_id IS NOT NULL AND (
      (json_extract(i.filters,'$.category')<>'latest-pyqs' AND json_array_length(i.filters,'$.source')=0 AND json_extract(i.filters,'$.attempt')='' AND json_extract(i.filters,'$.series') IS NULL)
      OR EXISTS (SELECT 1 FROM filtered_sources f WHERE f.question_id=q.question_id AND f.question_revision=q.revision))
    GROUP BY q.question_id
  ), catalog AS (
    SELECT q.question_id AS id,q.revision,q.title,q.subject,q.chapter,q.level,q.scheme,q.marks_half AS marksHalf,b.format,
      qv.created_at AS created,ds.occurrence_id AS occurrenceId,ds.original_number AS originalNumber,
      ds.attempt_key AS sourceMonth,ds.source_type AS sourceType,ds.series_number AS seriesNumber,
      ds.original_series_designation AS seriesLabel,coalesce(e.status,'pending') AS applicability,
      CASE WHEN d.status='scored' THEN d.category WHEN json_extract(qv.content,'$.difficultyScore')>=75 THEN 'hard' WHEN json_extract(qv.content,'$.difficultyScore')>=40 THEN 'medium' WHEN json_extract(qv.content,'$.difficultyScore')>=0 THEN 'easy' END AS difficulty,
      CASE WHEN d.status='scored' THEN d.score ELSE json_extract(qv.content,'$.difficultyScore') END AS difficultyScore,
      CASE WHEN p.status='scored' AND e.status='applicable' THEN p.category END AS priority,
      CASE WHEN p.status='scored' AND e.status='applicable' THEN p.score END AS priorityScore,
      coalesce(r.total,0) AS repeatCount,coalesce(r.actual_exam,0) AS examAppearances,
      EXISTS(SELECT 1 FROM cp_question_academic_links l JOIN cp_taxonomy_nodes n ON n.id=l.node_id AND n.kind='topic'
        WHERE (l.question_id,l.question_revision)=(q.question_id,q.revision)) AS hasTopic,
      EXISTS(SELECT 1 FROM cp_question_academic_links l JOIN weak_topics w ON w.node_id=l.node_id
        WHERE (l.question_id,l.question_revision)=(q.question_id,q.revision)) AS weakTopic,
      EXISTS(SELECT 1 FROM cp_amendment_attempts aa JOIN cp_statutory_amendments am ON am.id=aa.amendment_id AND am.state='approved'
        WHERE aa.attempt_id=json_extract(i.filters,'$.target') AND (
          EXISTS(SELECT 1 FROM cp_amendment_candidates ac WHERE ac.amendment_id=am.id
            AND (ac.question_id,ac.question_revision)=(q.question_id,q.revision) AND ac.state IN ('affected','cleared'))
          OR EXISTS(SELECT 1 FROM cp_amendment_replacements ar WHERE ar.amendment_id=am.id
            AND (ar.original_question_id,ar.updated_question_revision)=(q.question_id,q.revision)))) AS amended,
      (SELECT s.node_id FROM scope_paths s JOIN cp_taxonomy_nodes n ON n.id=s.node_id
        WHERE (s.id,s.revision)=(q.question_id,q.revision) AND n.kind='paper' LIMIT 1) AS paperId,
      (SELECT substr(json_extract(block.value,'$.text'),1,240) FROM cp_public_question_parts part
        JOIN json_each(part.prompt_blocks) block WHERE (part.question_id,part.revision)=(q.question_id,q.revision)
        AND json_extract(block.value,'$.type') IN ('text','paragraph') ORDER BY part.ordinal,cast(block.key AS INTEGER) LIMIT 1) AS preview,
      coalesce((SELECT CASE WHEN p.origin='official-reference' THEN 'reference'
        WHEN artifact.coverage='partial' THEN 'partial' ELSE 'verified' END
        FROM cp_answer_versions a JOIN cp_answer_provenance p ON p.answer_id=a.id
        LEFT JOIN cp_answer_artifacts artifact ON artifact.answer_id=a.id
        WHERE (a.question_id,a.question_revision)=(q.question_id,q.revision)
        AND (artifact.occurrence_id IS NULL OR artifact.occurrence_id=ds.occurrence_id)
        AND a.state='published' AND p.reviewer_id IS NOT NULL AND p.origin<>'ai-draft'
        AND ${artifactRights} AND (p.origin='ca-progress' OR ${officialSource})
        ORDER BY CASE WHEN p.origin='official-reference' THEN 2 WHEN artifact.coverage='partial' THEN 1 ELSE 0 END,a.revision DESC LIMIT 1),'missing') AS answer,
      EXISTS(SELECT 1 FROM cp_question_bookmarks m WHERE m.user_id=i.owner AND m.question_id=q.question_id) AS bookmarked,
      EXISTS(SELECT 1 FROM activity a WHERE a.question_id=q.question_id AND a.kind='submission') AS completed,
      EXISTS(SELECT 1 FROM cp_practice_session_items pi JOIN cp_practice_player_items pp ON (pp.item_id,pp.user_id)=(pi.id,pi.user_id)
        WHERE pi.user_id=i.owner AND pi.question_id=q.question_id AND pp.self_reported=1) AS selfCompleted,
      EXISTS(SELECT 1 FROM activity a JOIN activity submission ON submission.event_id=a.submission_event_id
        AND submission.kind='submission' WHERE a.question_id=q.question_id AND a.kind='evaluation'
        AND json_extract(a.details_json,'$.outcome')='incorrect') AS incorrect,
      EXISTS(SELECT 1 FROM verified_outcomes v WHERE v.question_id=q.question_id AND v.outcome='incorrect') AS verifiedIncorrect,
      CASE WHEN (CASE WHEN z.state='scheduled' THEN z.due_at_ms ELSE rd.due_at_ms END)<=i.now_ms THEN 'due'
        WHEN rd.due_at_ms IS NOT NULL OR z.state='scheduled' THEN 'upcoming'
        WHEN z.state='completed' OR EXISTS(SELECT 1 FROM activity a WHERE a.question_id=q.question_id AND a.kind='revision_completed') THEN 'completed'
        ELSE 'unplanned' END AS revisionStatus,
      json_extract(i.filters,'$.seed') AS seed
    FROM latest l JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(l.id,l.revision)
    JOIN question_versions qv ON (qv.question_id,qv.revision)=(l.id,l.revision)
    JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(l.id,l.revision)
    CROSS JOIN input i
    LEFT JOIN revision_due rd ON (rd.question_id,rd.question_revision)=(l.id,l.revision)
    LEFT JOIN cp_question_revision_queue z ON z.user_id=i.owner AND z.question_id=l.id
    LEFT JOIN filtered_sources ds ON (ds.question_id,ds.question_revision)=(l.id,l.revision) AND ds.position=1
    LEFT JOIN eligibility e ON (e.id,e.revision)=(l.id,l.revision)
    LEFT JOIN repeats r ON (r.id,r.revision)=(l.id,l.revision)
    LEFT JOIN scores d ON (d.question_id,d.question_revision)=(l.id,l.revision) AND d.position=1 AND d.score_kind='difficulty'
    LEFT JOIN scores p ON (p.question_id,p.question_revision)=(l.id,l.revision) AND p.position=1 AND p.score_kind='priority'
    WHERE (NOT EXISTS (SELECT 1 FROM json_each(i.filters,'$.nodes') n WHERE NOT EXISTS(
        SELECT 1 FROM scope_paths s WHERE (s.id,s.revision)=(l.id,l.revision) AND s.node_id=n.value)))
      AND ((json_array_length(i.filters,'$.source')=0 AND json_extract(i.filters,'$.attempt')=''
        AND json_extract(i.filters,'$.series') IS NULL) OR ds.occurrence_id IS NOT NULL)
      AND (json_array_length(i.filters,'$.format')=0 OR b.format IN (SELECT value FROM json_each(i.filters,'$.format')))
      AND (json_extract(i.filters,'$.minMarks') IS NULL OR b.marks_half>=json_extract(i.filters,'$.minMarks'))
      AND (json_extract(i.filters,'$.maxMarks') IS NULL OR b.marks_half<=json_extract(i.filters,'$.maxMarks'))
      AND (json_extract(i.filters,'$.q')='' OR instr(lower(q.title||' '||q.subject||' '||q.chapter||' '||coalesce(ds.original_number,'')),lower(json_extract(i.filters,'$.q')))>0
        OR EXISTS(SELECT 1 FROM cp_public_question_parts part JOIN json_each(part.prompt_blocks) block
          WHERE (part.question_id,part.revision)=(l.id,l.revision)
          AND instr(lower(json_extract(block.value,'$.text')),lower(json_extract(i.filters,'$.q')))>0)
        OR EXISTS(SELECT 1 FROM scope_paths s JOIN cp_taxonomy_memberships m
          ON (m.revision_id,m.node_id)=(s.taxonomy_revision_id,s.node_id)
          WHERE (s.id,s.revision)=(l.id,l.revision) AND instr(lower(m.label),lower(json_extract(i.filters,'$.q')))>0))
  ), matches AS (
    SELECT c.* FROM catalog c CROSS JOIN input i WHERE
      (json_extract(i.filters,'$.difficulty')='' OR c.difficulty=json_extract(i.filters,'$.difficulty'))
      AND (json_extract(i.filters,'$.priority')='' OR c.priority=json_extract(i.filters,'$.priority'))
      AND (json_extract(i.filters,'$.applicability')='' OR c.applicability=json_extract(i.filters,'$.applicability'))
      AND (json_extract(i.filters,'$.answer')='' OR c.answer=json_extract(i.filters,'$.answer'))
      AND (json_extract(i.filters,'$.repeats') IS NULL OR c.repeatCount>=json_extract(i.filters,'$.repeats'))
      AND (json_extract(i.filters,'$.bookmarked')=0 OR c.bookmarked=1)
      AND (json_extract(i.filters,'$.due')=0 OR c.revisionStatus='due')
      AND (json_extract(i.filters,'$.revisionStatus')='' OR (i.owner IS NOT NULL AND c.revisionStatus=json_extract(i.filters,'$.revisionStatus')))
      AND (json_extract(i.filters,'$.activity')='' OR (json_extract(i.filters,'$.activity')='completed' AND c.completed=1)
        OR (json_extract(i.filters,'$.activity')='unattempted' AND i.owner IS NOT NULL AND c.completed=0)
        OR (json_extract(i.filters,'$.activity')='incorrect' AND c.incorrect=1))
      ${filters.category ? "AND ("+(categoryRules[filters.category]??"0")+")" : ""}
      ${selecting && target ? "AND "+targetEligible : ""}
  )`;
  return [query, [target, JSON.stringify({ ...filters, nodes }), userId, now, target, RULE_KEY]];
}

const fields = "id,revision,title,subject,chapter,format,marksHalf,occurrenceId,originalNumber,sourceMonth,sourceType,seriesNumber,seriesLabel,applicability,difficulty,priority,repeatCount,preview,answer,bookmarked";

export function createPracticeBank({ db, now = Date.now }) {
  const bind = (query, ...values) => db.prepare(query).bind(...values);
  const rows = async (query, ...values) => (await bind(query, ...values).all()).results ?? [];

  async function search(filters, userId = null) {
    const [query, values] = catalogueQuery(filters, userId, now());
    const stats = await rows(`${query} SELECT paperId,count(*) AS count,
      count(*) FILTER (WHERE ${filters.target ? targetEligible : "1"}) AS eligible FROM matches GROUP BY paperId`, ...values);
    const count = stats.reduce((sum, row) => sum + row.count, 0);
    const pageCount = Math.max(1, Math.ceil(count / PAGE_SIZE));
    const page = Math.min(filters.page, pageCount);
    const questions = count ? await rows(`${query} SELECT ${fields} FROM matches ORDER BY ${ordering(filters)}
      LIMIT ? OFFSET ?`, ...values, PAGE_SIZE, (page - 1) * PAGE_SIZE) : [];
    return { count, eligibleCount:stats.reduce((sum,row)=>sum+row.eligible,0), page, pageCount, questions,
      paperCounts: Object.fromEntries(stats.map(row => [row.paperId,row.count])) };
  }

  async function examinationCandidates(filters, level, objective) {
    const [query,values]=catalogueQuery(filters,null,now());
    return rows(`${query}, eligible_pins AS (
      SELECT c.*,(SELECT a.id FROM cp_answer_versions a JOIN cp_answer_provenance p ON p.answer_id=a.id
        LEFT JOIN cp_answer_artifacts artifact ON artifact.answer_id=a.id
        WHERE (a.question_id,a.question_revision)=(c.id,c.revision) AND a.state='published'
        AND p.reviewer_id IS NOT NULL AND p.origin IN ('official','ca-progress')
        AND coalesce(artifact.coverage,'complete')='complete'
        AND (artifact.occurrence_id IS NULL OR artifact.occurrence_id=c.occurrenceId)
        AND (?=0 OR c.format NOT IN ('mcq','case-mcq','true-false') OR (SELECT count(*) FROM cp_answer_keys k WHERE k.answer_id=a.id)=1)
        AND ${artifactRights} AND (p.origin='ca-progress' OR ${officialSource})
        AND NOT EXISTS(SELECT 1 FROM cp_question_bank_parts b
          WHERE (b.question_id,b.revision)=(c.id,c.revision)
          AND NOT EXISTS(SELECT 1 FROM cp_question_parts child WHERE (child.question_id,child.revision)=(b.question_id,b.revision) AND child.parent_key=b.part_key)
          AND CASE WHEN b.format IN ('mcq','case-mcq','true-false')
            THEN NOT EXISTS(SELECT 1 FROM cp_answer_keys k WHERE k.answer_id=a.id AND k.part_key=b.part_key)
            ELSE NOT EXISTS(SELECT 1 FROM cp_marking_rubrics r WHERE r.answer_id=a.id AND r.part_key=b.part_key) END
        ) ORDER BY a.revision DESC,a.id LIMIT 1) AS answerId
      FROM matches c WHERE c.level=? AND c.marksHalf>0 AND c.applicability='applicable'
      AND (?=0 OR CASE WHEN c.format IN ('mcq','case-mcq','true-false')
        THEN (SELECT count(*) FROM cp_question_parts p WHERE (p.question_id,p.revision)=(c.id,c.revision))=1
          AND (SELECT count(*) FROM cp_mcq_options o WHERE (o.question_id,o.revision)=(c.id,c.revision)) BETWEEN 2 AND 6
        ELSE NOT EXISTS(SELECT 1 FROM cp_mcq_options o WHERE (o.question_id,o.revision)=(c.id,c.revision)) END)
      AND NOT EXISTS(SELECT 1 FROM cp_question_parts p WHERE (p.question_id,p.revision)=(c.id,c.revision) AND p.choice_group IS NOT NULL)
    ) SELECT ${fields},answerId,paperId,priorityScore FROM eligible_pins WHERE answerId IS NOT NULL ORDER BY ${ordering(filters)} LIMIT 401`,...values,Number(objective),level,Number(objective));
  }

  async function examinationVariants(candidates) {
    const pins=JSON.stringify(candidates.map(({id,revision})=>({id,revision})));
    const edges=await rows(`SELECT r.left_id AS a,r.right_id AS b FROM cp_intelligence_relationships r
      WHERE r.kind IN ('exact_repeat','reworded_repeat','numeric_variant','structural_variant') AND r.state='verified' AND ${latestReview}
      AND EXISTS(SELECT 1 FROM json_each(?1) j WHERE json_extract(j.value,'$.id')=r.left_id AND json_extract(j.value,'$.revision')=r.left_revision)
      AND EXISTS(SELECT 1 FROM json_each(?1) j WHERE json_extract(j.value,'$.id')=r.right_id AND json_extract(j.value,'$.revision')=r.right_revision)
      UNION SELECT a.question_id,b.question_id FROM cp_question_family_members a
      JOIN cp_question_family_members b ON b.family_id=a.family_id AND b.question_id>a.question_id
      WHERE a.question_id IN (SELECT json_extract(value,'$.id') FROM json_each(?1))
        AND b.question_id IN (SELECT json_extract(value,'$.id') FROM json_each(?1))`,pins);
    return edges.map(({a,b})=>[a,b]);
  }

  async function categoryCounts(filters,userId=null) {
    const [query,values]=catalogueQuery({...filters,category:""},userId,now());
    const columns=smartCategories.filter(item=>item.id!=="latest-pyqs").map(item=>
      `count(*) FILTER (WHERE ${categoryRules[item.id]}) AS "${item.id}"`).join(",");
    const [counts,latest]=await Promise.all([
      bind(`${query} SELECT ${columns} FROM matches CROSS JOIN input i`,...values).first(),
      search({...filters,category:"latest-pyqs"},userId),
    ]);
    return {...counts,"latest-pyqs":latest.count};
  }

  async function facets() {
    const [nodes, attempts, series] = await Promise.all([
      rows(`WITH RECURSIVE paths(revision_id,id,parent_id,label,path,group_label,sort) AS (
        SELECT m.revision_id,m.node_id,m.parent_id,m.label,json_array(m.node_id),'',printf('%04d',m.ordinal)
          FROM cp_taxonomy_memberships m JOIN cp_taxonomy_revisions r ON r.id=m.revision_id
          WHERE r.state='published' AND m.parent_id IS NULL
        UNION ALL SELECT m.revision_id,m.node_id,m.parent_id,m.label,json_insert(p.path,'$[#]',m.node_id),
          CASE WHEN n.kind='group' THEN m.label ELSE p.group_label END,p.sort||'.'||printf('%04d',m.ordinal)
          FROM paths p JOIN cp_taxonomy_memberships m ON m.parent_id=p.id AND m.revision_id=p.revision_id
          JOIN cp_taxonomy_nodes n ON n.id=m.node_id
      ) SELECT DISTINCT p.id,p.label,p.path,n.kind,p.group_label AS groupLabel,p.sort
        FROM paths p JOIN cp_taxonomy_nodes n ON n.id=p.id ORDER BY p.sort,p.label`),
      rows(`SELECT a.id,a.scheme_node_id AS schemeId,a.attempt_key AS month,e.attempt_key AS profileKey FROM cp_attempt_keys a
        LEFT JOIN exam_attempts e ON e.id=a.legacy_attempt_id ORDER BY month DESC,a.id`),
      rows("SELECT DISTINCT paper_node_id AS paperId, attempt_id AS attemptId, series_number AS number FROM cp_source_documents WHERE source_type='MTP' AND series_status='verified' AND rights_state='authorized' ORDER BY number"),
    ]);
    return { nodes: nodes.map(node => ({ ...node, path: JSON.parse(node.path) })), attempts, series };
  }

  async function createSession(userId, filters, count, requestKey) {
    if (!userId || !/^[a-f0-9-]{36}$/i.test(requestKey) || ![1,10,20,30,50].includes(count)) throw new Error("Invalid practice session");
    const previous = () => bind("SELECT session_id AS id FROM cp_practice_session_requests WHERE user_id=? AND request_key=?", userId, requestKey).first();
    const prior = await previous();
    if (prior) return prior.id;
    if (filters.target && !await bind("SELECT id FROM cp_attempt_keys WHERE id=?", filters.target).first()) {
      throw new Error("Target examination attempt is unavailable");
    }
    const [query, values] = catalogueQuery(filters, userId, now(), true);
    const items = await rows(`${query}, connected(root,id,revision) AS (
      SELECT id,id,revision FROM matches
      UNION SELECT c.root,m.id,m.revision FROM connected c JOIN exact_edges e
        ON (e.anchor,e.anchor_revision)=(c.id,c.revision)
      JOIN matches m ON (m.id,m.revision)=(e.other,e.other_revision)
    )
    SELECT id,revision,occurrenceId FROM matches m WHERE id=(SELECT min(id) FROM connected c WHERE c.root=m.id)
    ORDER BY ${filters.order === "random" ? "random()" : ordering(filters)} LIMIT ?`, ...values, count);
    if (!items.length) return null;
    const id = crypto.randomUUID();
    const batch = [
      bind(`INSERT INTO cp_practice_sessions(id,user_id,state,target_attempt_id)
        VALUES (?,?,'active',(SELECT id FROM cp_attempt_keys WHERE id=?))`, id,userId,filters.target || null),
      bind("INSERT INTO cp_practice_session_requests(user_id,request_key,session_id) VALUES (?,?,?)", userId,requestKey,id),
      ...items.map((item,index) => bind(`INSERT INTO cp_practice_session_items
        (id,session_id,user_id,ordinal,question_id,question_revision,source_occurrence_id) VALUES (?,?,?,?,?,?,?)`,
        crypto.randomUUID(),id,userId,index+1,item.id,item.revision,item.occurrenceId)),
    ];
    try { await db.batch(batch); }
    catch (error) {
      const existing = await previous();
      if (existing) return existing.id;
      throw error;
    }
    return id;
  }

  async function session(userId, id) {
    if (!userId) return null;
    const session = await bind("SELECT id,target_attempt_id AS target FROM cp_practice_sessions WHERE user_id=? AND id=?", userId,id).first();
    if (!session) return null;
    const questions = await rows(`SELECT q.question_id AS id,q.revision,q.title,i.ordinal,i.source_occurrence_id AS occurrenceId
      FROM cp_practice_session_items i JOIN question_versions q
      ON (q.question_id,q.revision)=(i.question_id,i.question_revision) AND q.state='published'
      WHERE i.user_id=? AND i.session_id=? ORDER BY i.ordinal`, userId,id);
    return { ...session, questions };
  }

  async function latestOpenSession(userId) {
    if (!userId) return null;
    return bind(`SELECT s.id,p.current_ordinal AS ordinal FROM cp_practice_sessions s
      JOIN cp_practice_session_requests r ON (r.session_id,r.user_id)=(s.id,s.user_id)
      LEFT JOIN cp_practice_player_sessions p ON (p.session_id,p.user_id)=(s.id,s.user_id)
      WHERE s.user_id=? AND s.state='active' ORDER BY s.created_at DESC,r.rowid DESC LIMIT 1`,userId).first();
  }

  return { search, facets, createSession, session, latestOpenSession, categoryCounts, examinationCandidates, examinationVariants };
}
