import { createStudentAnalytics } from "./service.mjs";
import { practiceAttachmentVisible } from "../practice-player/service.mjs";

const day=86_400_000;
const ratio=(n,d)=>d?n/d:null;
const pin=(id,revision)=>JSON.stringify([id,revision]);
const reliable=entry=>entry.evaluation?.confidence==="verified"&&!entry.assisted;
const objective=entry=>reliable(entry)&&entry.evaluation.method==="objective_key"&&entry.event.details.format==="objective";
const incorrectRatings=new Set(["partially_correct","incorrect"]);

export function summarizePractice(evidence,items,requests,{now=Date.now(),timezone="Asia/Kolkata"}={}) {
  const {events,attempts,questions,settings,practice}=evidence;
  const itemMap=new Map(items.map(row=>[row.itemId,row]));
  const versions=new Map(items.map(row=>[pin(row.questionId,row.revision),row]));
  const completed=new Set(items.filter(row=>row.done).map(row=>row.questionId));
  const typed=new Set(items.filter(row=>row.typed).map(row=>row.questionId));
  const handwritten=new Set(items.filter(row=>row.handwritten).map(row=>row.questionId));
  const self=new Set(items.filter(row=>row.descriptive&&row.assessed).map(row=>row.questionId));
  const verified=attempts.filter(objective);
  const checked=new Set(verified.map(row=>row.event.question_id));
  const grouped=new Map();
  const mistakes=new Map();
  const correctedAt=new Map();
  const trend=new Map();
  const reviewed=new Set(events.filter(row=>row.kind==="revision_completed").map(row=>row.question_id));
  const viewed=new Set(events.filter(row=>row.kind==="view").map(row=>row.question_id).filter(Boolean));
  const revealed=new Set(events.filter(row=>row.kind==="reveal").map(row=>row.question_id).filter(Boolean));
  for(const row of attempts) completed.add(row.event.question_id);
  for(const row of verified) {
    const e=row.event;
    const time=new Date(e.occurred_ms); time.setUTCHours(0,0,0,0);
    const week=time.getTime()-((time.getUTCDay()+6)%7)*day;
    const bucket=trend.get(week)??{week,correct:0,total:0};
    bucket.total++;bucket.correct+=Number(row.evaluation.outcome==="correct");trend.set(week,bucket);
  }
  const addMistake=(source,row,at)=>{
    if(!row) return;
    const key=pin(row.questionId,row.revision);
    const old=mistakes.get(key)??{...row,objective:0,self:0,lastMistake:0};
    old[source]++;if((at??0)>=old.lastMistake)Object.assign(old,row,{lastMistake:at??0});
    if(at===null)old.undated=true;
    mistakes.set(key,old);
  };
  for(const attempt of attempts) {
    const e=attempt.event;
    const details=itemMap.get(e.item_key);
    if(!details)continue;
    const key=pin(details.questionId,details.revision);
    if(reliable(attempt)&&["objective_key","reviewed_rubric"].includes(attempt.evaluation.method)&&attempt.evaluation.outcome==="correct"){
      correctedAt.set(key,Math.max(correctedAt.get(key)??0,e.occurred_ms));
    }
    if(objective(attempt)&&attempt.evaluation.outcome==="incorrect") addMistake("objective",details,e.occurred_ms);
  }
  for(const row of items) if(row.descriptive&&incorrectRatings.has(row.mistakeRating)) {
    addMistake("self",row,row.assessedAt);
  }
  const seen=new Set();
  for(const item of [...items].sort((a,b)=>b.revision-a.revision)) {
    if(seen.has(item.questionId))continue;
    seen.add(item.questionId);
    const key=JSON.stringify([item.subject,item.chapter]);
    const group=grouped.get(key)??{subject:item.subject,chapter:item.chapter,completed:0,correct:0,evaluated:0,due:0};
    group.completed+=Number(completed.has(item.questionId));grouped.set(key,group);
  }
  for(const row of verified) {
    const item=itemMap.get(row.event.item_key);
    const group=item&&grouped.get(JSON.stringify([item.subject,item.chapter]));
    if(group){group.evaluated++;group.correct+=Number(row.evaluation.outcome==="correct");}
  }
  const revisions=new Map();
  const mastered=new Set();
  for(const q of questions) {
    const item=versions.get(pin(q.questionId,q.revision));
    if(!item)continue;
    if(q.status==="mastered")mastered.add(q.questionId);
    if(q.dueAt==null)continue;
    const old=revisions.get(q.questionId);
    if(!old||q.revision>old.revision)revisions.set(q.questionId,{...item,dueAt:q.dueAt,manual:false});
  }
  for(const rq of requests) {
    const item=items.find(row=>row.questionId===rq.questionId);
    if(item)revisions.set(rq.questionId,{...item,dueAt:rq.dueAt,manual:true});
  }
  const dayLabel=new Intl.DateTimeFormat("en-CA",{year:"numeric",month:"2-digit",day:"2-digit",timeZone:timezone});
  const today=dayLabel.format(now);
  const revisionRows=[...revisions.values()].map(row=>({...row,when:dayLabel.format(row.dueAt)<today?"overdue":dayLabel.format(row.dueAt)===today?"today":"upcoming"}))
    .sort((a,b)=>a.dueAt-b.dueAt);
  for(const row of revisionRows) if(row.when!=="upcoming"){
    const group=grouped.get(JSON.stringify([row.subject,row.chapter]));if(group)group.due++;
  }
  return {
    totals:{viewed:viewed.size,completed:completed.size,submitted:attempts.length,evaluated:verified.length,
      accuracy:ratio(verified.filter(row=>row.evaluation.outcome==="correct").length,verified.length),
      first:ratio(verified.filter(row=>row.isFirst&&row.evaluation.outcome==="correct").length,verified.filter(row=>row.isFirst).length),
      repeat:ratio(verified.filter(row=>!row.isFirst&&row.evaluation.outcome==="correct").length,verified.filter(row=>!row.isFirst).length),
      self:self.size,typed:typed.size,handwritten:handwritten.size,revealed:revealed.size,reviewed:reviewed.size,
      activeMs:practice.activeMs,mastered:mastered.size},
    breakdown:[...completed].reduce((totals,id)=>{totals[checked.has(id)?0:self.has(id)?1:2]++;return totals;},[0,0,0]),
    trend:[...trend.values()].sort((a,b)=>a.week-b.week).slice(-8),
    groups:[...grouped.values()].filter(row=>row.completed||row.evaluated||row.due),
    mistakes:[...mistakes.entries()].map(([key,row])=>({...row,corrected:!row.undated&&(correctedAt.get(key)??0)>row.lastMistake}))
      .sort((a,b)=>Number(a.corrected)-Number(b.corrected)||b.lastMistake-a.lastMistake),
    revisions:revisionRows,intervalDays:settings.intervalDays,
  };
}

export async function readPracticeReport(db,owner,{now=Date.now(),timezone,target=null}={}) {
  if(!owner)throw new Error("Practice report requires an owner");
  const rows=async(sql,...args)=>(await db.prepare(sql).bind(...args).all()).results??[];
  const [latest]=await rows("SELECT max(revision) AS revision FROM cp_student_revision_rules");
  const [activity,items,requests]=await Promise.all([
    createStudentAnalytics({db,now:()=>now}).readActivity({id:owner},{mode:"practice",ruleRevision:latest.revision,includePracticeEvidence:true}),
    rows(`SELECT i.id AS itemId,i.question_id AS questionId,i.question_revision AS revision,i.session_id AS sessionId,i.ordinal,
      q.title,q.subject,q.chapter,p.self_reported AS done,n.id AS noteId,
      b.format NOT IN ('mcq','case-mcq','true-false') AS descriptive,
      n.id IS NOT NULL AND length(trim(n.body_text))>0 AS typed,
      a.rating,a.item_id IS NOT NULL AND (a.rating IS NOT NULL OR a.marks_half IS NOT NULL OR a.confidence IS NOT NULL) AS assessed,
      a.mistake_rating AS mistakeRating,a.mistake_ms AS assessedAt,
      EXISTS(SELECT 1 FROM cp_practice_player_attachments f JOIN uploaded_resources u ON u.id=f.resource_id AND u.owner_user_id=f.user_id
        WHERE f.item_id=i.id AND f.user_id=i.user_id AND ${practiceAttachmentVisible}) AS handwritten,
      (SELECT labels.label FROM cp_intelligence_score_runs r JOIN (SELECT 'easy' AS label UNION ALL SELECT 'medium' UNION ALL SELECT 'hard') labels
        ON labels.label=r.category WHERE r.question_id=i.question_id AND r.question_revision=i.question_revision
        AND r.attempt_id=?2 AND r.rule_key='academic-intelligence' AND r.score_kind='difficulty' AND r.status='scored'
        ORDER BY r.rule_revision DESC,r.calculated_at DESC,r.rowid DESC LIMIT 1) AS difficulty,
      (SELECT json_group_array(m.label) FROM cp_question_academic_links l JOIN cp_taxonomy_memberships m ON m.revision_id=l.taxonomy_revision_id AND m.node_id=l.node_id
        JOIN cp_taxonomy_nodes tn ON tn.id=l.node_id AND tn.kind IN ('concept','topic')
        WHERE l.question_id=i.question_id AND l.question_revision=i.question_revision) AS concepts
      FROM cp_practice_session_items i JOIN question_versions q ON (q.question_id,q.revision)=(i.question_id,i.question_revision)
      JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(i.question_id,i.question_revision)
      LEFT JOIN cp_practice_player_items p ON (p.item_id,p.user_id)=(i.id,i.user_id)
      LEFT JOIN cp_practice_self_assessments a ON (a.item_id,a.user_id)=(i.id,i.user_id)
      LEFT JOIN notes n ON (n.id,n.user_id)=(p.note_id,p.user_id)
      WHERE i.user_id=?1`,owner,target),
    rows("SELECT question_id AS questionId,due_at_ms AS dueAt FROM cp_question_revision_queue WHERE user_id=? AND state='scheduled'",owner),
  ]);
  return summarizePractice(activity,items.map(row=>({...row,concepts:JSON.parse(row.concepts??"[]")})),requests,{now,timezone});
}
