import 'server-only';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {releaseGates} from './result-rules.mjs';
import {summarizeExams} from './exam-metrics.mjs';

type Policy={mode:string;answers:string;resultAt?:number;answersAt?:number};
type Line={questionId:string;questionRevision:number;answerId:string;key:string;method:string;
 awarded:number|null;maximum:number;attempted:boolean;subject?:string;chapter?:string;objective?:boolean};
type Row={id:string;title:string;testId:string;level:string;deadline:number;submittedAt:number|null;startedAt:number|null;
 number:number;payload:string|null;revision:number|null;blueprint:string|null;publishedAt:number|null;live:number;releasedAt:number|null;
 prepared:number;legacyMarks:number|null;legacyMaximum:number|null};

export async function examHistory(user:string){
 const database=db();
 const {results=[]}=await database.prepare(`WITH owned AS (
  SELECT a.*,row_number() OVER(PARTITION BY a.test_id ORDER BY COALESCE(a.started_at_ms,a.submitted_at,a.deadline),a.id) AS number
  FROM centre_attempts a WHERE a.user_id=?1 AND a.mode='exam'
 )
 SELECT a.id,a.test_id AS testId,a.number,a.deadline,a.submitted_at AS submittedAt,a.started_at_ms AS startedAt,
 t.title,t.level,a.score_half AS legacyMarks,
 (SELECT SUM(q.marks_half) FROM json_each(t.items) i JOIN question_versions q
   ON (q.question_id,q.revision)=(json_extract(i.value,'$.id'),json_extract(i.value,'$.revision'))
   WHERE json_type(i.value,'$.options')='array') AS legacyMaximum,
 b.blueprint,coalesce(json_extract(b.blueprint,'$.selectionVersion'),0) AS prepared,
 l.published_at AS publishedAt,l.test_id IS NOT NULL AS live,r.released_at_ms AS releasedAt,
 h.payload,h.revision FROM owned a JOIN centre_tests t ON t.id=a.test_id
 LEFT JOIN cp_test_papers p ON p.test_id=a.test_id AND p.state='frozen'
 LEFT JOIN cp_test_templates b ON (b.id,b.revision)=(p.template_id,p.template_revision)
 LEFT JOIN centre_live_mocks l ON l.test_id=t.id
 LEFT JOIN cp_test_results r ON (r.attempt_id,r.user_id,r.test_id)=(a.id,a.user_id,a.test_id) AND r.state='released'
 LEFT JOIN cp_exam_result_revisions h ON (h.attempt_id,h.user_id,h.test_id)=(a.id,a.user_id,a.test_id)
 AND h.revision=(SELECT max(v.revision) FROM cp_exam_result_revisions v WHERE v.attempt_id=a.id AND v.user_id=a.user_id)
 ORDER BY COALESCE(a.submitted_at,a.started_at_ms,a.deadline) DESC,a.id LIMIT 500`).bind(user).all<Row>();
 const now=Date.now();
 const attempts=results.map(row=>{
  const paper=JSON.parse(row.blueprint??'{}') as {kind?:string;mode?:string;difficulty?:string;marksHalf?:number;release?:Policy};
  const released=row.submittedAt!==null&&(row.prepared ? releaseGates(paper.release,row.releasedAt,row.publishedAt,Boolean(row.live),now).results :
    (!row.live||row.publishedAt!==null&&row.publishedAt<=now));
  const lines=released&&row.payload?(JSON.parse(row.payload) as {assessments:Line[]}).assessments:[];
  const maximum=paper.marksHalf??row.legacyMaximum??null;
  const independent=lines.filter(line=>line.awarded!==null&&['objective','faculty','omitted'].includes(line.method));
  const self=lines.filter(line=>line.method==='self'&&line.awarded!==null);
  const objective=independent.filter(line=>line.objective);
  const written=independent.filter(line=>!line.objective);
  const pair=(group:Line[])=>({awarded:group.reduce((sum,line)=>sum+(line.awarded??0),0),maximum:group.reduce((sum,line)=>sum+line.maximum,0)});
  const total=pair(independent);
  const isFull=maximum!==null&&maximum>0&&total.maximum===maximum;
  const completed=released&&(isFull||(!row.prepared&&row.legacyMarks!==null&&Boolean(row.legacyMaximum)));
  const score=completed?(row.prepared?Math.max(0,total.awarded):row.legacyMarks):null;
  const status=row.submittedAt===null?(row.deadline>now?'active':'expired'):!released?'submitted':
   completed?'evaluated':self.length?'self-assessed':independent.length?'partial':'pending';
  return {id:row.id,title:row.title,level:row.level,number:row.number,revision:released?row.revision:null,status,
   format:paper.kind??'legacy catalogue',mode:paper.mode??'legacy',difficulty:paper.difficulty??'Unspecified',
   maximum,score,independent:total,self:pair(self),objective:!row.prepared&&completed&&row.legacyMarks!==null&&row.legacyMaximum?{awarded:row.legacyMarks,maximum:row.legacyMaximum}:pair(objective),written:pair(written),lines,
   submittedAt:row.submittedAt,startedAt:row.startedAt,deadline:row.deadline};
 });
 return {attempts,summary:summarizeExams(attempts)};
}

export async function targetedExamPractice(questionId:string,revision:number){
 const node=await db().prepare(`WITH RECURSIVE scope(revision_id,node_id,parent_id) AS (
  SELECT m.revision_id,m.node_id,m.parent_id FROM cp_question_academic_links l
  JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(l.taxonomy_revision_id,l.node_id)
  WHERE l.question_id=? AND l.question_revision=?
  UNION SELECT m.revision_id,m.node_id,m.parent_id FROM scope s JOIN cp_taxonomy_memberships m
  ON (m.revision_id,m.node_id)=(s.revision_id,s.parent_id)
 ) SELECT n.id,n.kind FROM scope s JOIN cp_taxonomy_nodes n ON n.id=s.node_id
 WHERE n.kind IN ('concept','topic','chapter') ORDER BY CASE n.kind WHEN 'concept' THEN 1 WHEN 'topic' THEN 2 ELSE 3 END,n.id LIMIT 1`)
  .bind(questionId,revision).first<{id:string;kind:string}>();
 return node?'/practice/question-bank?'+new URLSearchParams({target:'',[node.kind]:node.id}):null;
}

export async function examRevisionRequests(user:string) {
 const {results=[]}=await db().prepare(`SELECT x.question_id AS id, x.question_revision AS revision, q.title
  FROM cp_question_revision_queue r
  JOIN (SELECT h.user_id,json_extract(j.value,'$.questionId') AS question_id,
     max(json_extract(j.value,'$.questionRevision')) AS question_revision
    FROM cp_exam_result_revisions h JOIN json_each(h.payload,'$.assessments') j WHERE h.user_id=?
    GROUP BY h.user_id,question_id) x ON (x.user_id,x.question_id)=(r.user_id,r.question_id)
  JOIN question_versions q ON (q.question_id,q.revision)=(x.question_id,x.question_revision)
  WHERE r.user_id=? AND r.state='scheduled' ORDER BY r.due_at_ms LIMIT 20`).bind(user,user)
 .all<{id:string;revision:number;title:string}>();
 return results;
}
