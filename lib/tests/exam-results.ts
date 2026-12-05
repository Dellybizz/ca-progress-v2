import {resolveAnswerReference} from '@/lib/academic/answers/reference.mjs';
import 'server-only';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {createQuestionBank} from '@/lib/academic/question-bank/service.mjs';
import type {AcademicQuestion, AcademicBlock} from '@/lib/academic/question-bank/server.mjs';
import {canReadStudentSolutions} from '@/lib/questions/service';
import {liveMock} from './centre-live-mocks';
import {ownedExpertReview} from './centre-expert-review';
import {examDocument,examWrittenParts} from './exam-response.mjs';
import {releaseGates, objectiveAward, choiceExclusions} from './result-rules.mjs';

type Blueprint = {marksHalf?: number; mode?: string; release?: {mode:string;answers:string;resultAt?:number;answersAt?:number};
 scoring?: {defaultWrongHalf:number}; retakes?:{maxAttempts:number;cooldownMs:number}; choices?: {id:string;choose:number;itemKeys:string[]}[];
 items?: {key:string;negativeHalf?:number;section?:string}[]};
type Pin = {key:string;ordinal:number;questionId:string;revision:number;answerId:string;marksHalf:number};
type PinnedAnswer = {id:string;origin:string;coverage?:string;blocks:AcademicBlock[];keys:{partKey:string;optionKey:string}[];
 rubric:{partKey:string;criterion:string;marksHalf:number;ordinal:number}[]};
type Method = 'objective'|'faculty'|'self'|'pending'|'omitted'|'excluded';
type Assessment = {questionId:string;method:Method;awarded:number|null;maximum:number;attempted:boolean;section:string;
 questionRevision:number;answerId:string;key:string;subject:string;chapter:string;objective:boolean};

export async function examinationResult(user:string,id:string,{persist=true}={}) {
 const database=db();
 const base=await database.prepare(`SELECT a.test_id AS testId,a.answers,a.submitted_at AS submittedAt,a.started_at_ms AS startedAt,
  a.deadline,a.upload_only AS uploadOnly,x.title,x.items,t.blueprint,r.state AS releaseState,r.released_at_ms AS releasedAt
  FROM centre_attempts a JOIN centre_tests x ON x.id=a.test_id
  JOIN cp_test_papers p ON p.test_id=a.test_id AND p.state='frozen'
  JOIN cp_test_templates t ON (t.id,t.revision)=(p.template_id,p.template_revision)
  LEFT JOIN cp_test_results r ON (r.attempt_id,r.user_id,r.test_id)=(a.id,a.user_id,a.test_id)
  WHERE a.id=? AND a.user_id=? AND a.submitted_at IS NOT NULL AND a.mode='exam'
  AND json_extract(t.blueprint,'$.selectionVersion')=1`).bind(id,user)
  .first<{testId:string;answers:string;submittedAt:number;startedAt:number|null;deadline:number;uploadOnly:number;title:string;items:string;
    blueprint:string;releaseState:string|null;releasedAt:number|null}>();
 if(!base)return null;
 const blueprint=JSON.parse(base.blueprint) as Blueprint;
 const live=await liveMock(base.testId);
 const gates=releaseGates(blueprint.release,base.releaseState==='released' ? base.releasedAt : null, live?.published_at ?? null,Boolean(live),Date.now());
 const [pins,scripts,self,faculty,mayReview]=await Promise.all([
  database.prepare(`SELECT item_key AS key,ordinal,question_id AS questionId,question_revision AS revision,answer_id AS answerId,
    marks_half AS marksHalf FROM cp_test_paper_items WHERE test_id=? ORDER BY ordinal`).bind(base.testId).all<Pin>(),
  database.prepare(`SELECT id,question_id AS questionId,mime FROM centre_scripts WHERE attempt_id=? AND user_id=?
    ORDER BY page_order NULLS LAST,rowid`).bind(id,user).all<{id:string;questionId:string|null;mime:string}>(),
  database.prepare('SELECT question_id AS questionId,awards,earned_half AS awarded FROM centre_self_marks WHERE attempt_id=? AND user_id=?')
    .bind(id,user).all<{questionId:string;awards:string;awarded:number}>(),
  ownedExpertReview(user,id),
  gates.solutions ? canReadStudentSolutions(user) : false,
 ]);
 const bank=createQuestionBank({db:database});
 const saved=JSON.parse(base.answers) as Record<string,string>;
 const paper=JSON.parse(base.items) as {id:string;originalNumber?:string;options?:unknown[]}[];
 const facultyMarks=JSON.parse(faculty?.marks??'{}') as Record<string,number>;
 const lines=await Promise.all((pins.results??[]).map(async pin=>{
  const question=await bank.getQuestion(pin.questionId,pin.revision) as AcademicQuestion|null;
  const answer=await bank.getPinnedExamAnswer(pin.answerId,pin.questionId,pin.revision) as PinnedAnswer|null;
  const paperItem=paper.find(item=>item.id===pin.questionId);
  const objective=!base.uploadOnly&&blueprint.mode==='digital' && Array.isArray(paperItem?.options);
  const optionPart=question?.parts.length===1 && !question.parts[0].children.length ? question.parts[0] : null;
  const definition=blueprint.items?.find(item=>item.key===pin.key);
  const typed=(question ? examWrittenParts(question.parts) : []).flatMap(part=>{
   const value=saved[pin.questionId+':'+part.key];
   if(!value?.trim())return [];
   const doc=examDocument(value);
   return !doc||doc.content?.length ? [{key:part.key,label:part.label,value}] : [];
  });
  const pages=(scripts.results??[]).filter(page=>page.questionId===pin.questionId);
  const selected=saved[pin.questionId];
  const personal=(self.results??[]).find(item=>item.questionId===pin.questionId);
  const canSelf=Boolean(!objective&&answer&&answer.coverage!=='partial'&&answer.origin!=='official-reference'&&
    answer.rubric.length&&answer.blocks.length&&answer.rubric.reduce((sum,row)=>sum+row.marksHalf,0)===pin.marksHalf);
  const facultyAward=facultyMarks[pin.questionId];
  const attempted=objective ? selected!==undefined : Boolean(typed.length||pages.length);
  let method:Method='pending',awarded:number|null=null;
  if(objective){
   const singleKey=answer?.coverage!=='partial'&&answer?.keys.length===1&&answer.keys[0].partKey===optionPart?.key ? answer.keys[0].optionKey : null;
   awarded=objectiveAward(optionPart?.options.map(option=>option.key)??[],singleKey,selected,pin.marksHalf,
    definition?.negativeHalf??blueprint.scoring?.defaultWrongHalf??0);
   if(awarded!==null)method=selected===undefined?'omitted':'objective';
  }else if(answer&&faculty?.delivered_at&&Number.isSafeInteger(facultyAward)&&facultyAward>=0&&facultyAward<=pin.marksHalf){
   method='faculty';awarded=facultyAward;
  }else if(canSelf&&personal&&Number.isSafeInteger(personal.awarded)&&personal.awarded>=0&&personal.awarded<=pin.marksHalf){
   method='self';awarded=personal.awarded;
  }else if(!base.uploadOnly&&blueprint.mode==='digital'&&question&&!typed.length&&!pages.length&&!(scripts.results??[]).some(page=>page.questionId===null)){
   method='omitted';awarded=0;
  }
  const reference=mayReview&&answer?await resolveAnswerReference(database,answer):null;
  return {pin,question,answer,reference,objective,typed,pages,selected,optionPart,method,awarded,attempted,canSelf,personal,
   section:definition?.section || (objective?'Objective questions':'Descriptive questions'),
   label:paperItem?.originalNumber||String(pin.ordinal)};
 }));
 const excluded=choiceExclusions(blueprint.choices??[],lines.map(line=>({
  key:line.pin.key,attempted:line.attempted||line.method==='self'||line.method==='faculty',
 })));
 const assessments:Assessment[]=lines.map(line=>{
  const choice=excluded.get(line.pin.key);
  return {questionId:line.pin.questionId,questionRevision:line.pin.revision,answerId:line.pin.answerId,key:line.pin.key,
   subject:line.question?.subject??'Unclassified',chapter:line.question?.chapter??'Unclassified',objective:line.objective,
   method:choice??line.method,awarded:choice==='excluded'?null:choice==='pending'?null:line.awarded,
   maximum:line.pin.marksHalf,attempted:line.attempted,section:line.section};
 });
 const priorCount=await database.prepare("SELECT COUNT(*) AS count FROM centre_attempts WHERE user_id=? AND test_id=? AND mode='exam'")
  .bind(user,base.testId).first<{count:number}>();
 const mayRetake=!live&&Number.isSafeInteger(blueprint.retakes?.maxAttempts)&&
  (priorCount?.count??1)<(blueprint.retakes?.maxAttempts??1);
 const payload=JSON.stringify({assessments, facultyDelivery:faculty?.delivered_at??null,facultyReviewer:faculty?.reviewer_id??null,facultyFeedback:faculty?.feedback??null,facultyFile:faculty?.checked_file??null,
  self:(self.results??[]).map(row=>[row.questionId,row.awards]).sort()});
 if(persist)await database.prepare(`INSERT INTO cp_exam_result_revisions(attempt_id,user_id,test_id,revision,payload,created_at_ms)
  SELECT ?,?,?,COALESCE(MAX(revision),0)+1,?,? FROM cp_exam_result_revisions WHERE attempt_id=?
  HAVING COUNT(*)=0 OR (SELECT payload FROM cp_exam_result_revisions WHERE attempt_id=? ORDER BY revision DESC LIMIT 1)<>?`)
  .bind(id,user,base.testId,payload,Date.now(),id,id,payload).run();
 return {id,title:base.title,mayRetake,testId:base.testId,available:blueprint.marksHalf??null,gates,mayReview,
  duration:base.startedAt===null?null:Math.max(0,Math.min(base.submittedAt,base.deadline)-base.startedAt),
  unassignedPages:(scripts.results??[]).filter(page=>page.questionId===null),facultyState:faculty?.state,feedback:gates.results?faculty?.feedback:null,
  lines:lines.map((line,index)=>({
   ...assessments[index],objective:line.objective,label:line.label,title:line.question?.chapter||line.question?.title||'Question',
   typed:line.typed,pages:line.pages,selected:line.selected===undefined?null:line.optionPart?.options[Number(line.selected)]??null,
   correct:mayReview?line.optionPart?.options.find(option=>option.key===line.answer?.keys[0]?.optionKey)?.label:null,
   solution:mayReview?line.answer:null,reference:line.reference&&line.answer?
    '/api/academic/question-bank?'+new URLSearchParams({attempt:id,item:line.pin.key,answer:'1',answerId:line.answer.id,pdf:'1'})+'#page='+line.reference.page:null,
   canSelf:mayReview&&line.canSelf&&assessments[index].method!=='faculty'&&
     !excluded.has(line.pin.key), rubricAwards:line.personal?JSON.parse(line.personal.awards) as {criteria?:number[]}:null,
  }))};
}

export async function saveExamRubric(user:string,id:string,questionId:string,criteria:unknown){
 const result=await examinationResult(user,id,{persist:false});
 const line=result?.lines.find(item=>item.questionId===questionId);
 if(!line?.canSelf||!line.solution||!Array.isArray(criteria)||criteria.length!==line.solution.rubric.length)throw Error('Invalid self-assessment: the marking rubric is unavailable.');
 const rubric=line.solution.rubric;
 // A rubric for an internal alternative needs explicit paper-level choice evidence.
 if(rubric.reduce((sum,criterion)=>sum+criterion.marksHalf,0)!==line.maximum||
   criteria.some((value,index)=>!Number.isSafeInteger(value)||value<0||value>rubric[index].marksHalf))throw Error('Invalid self-assessment: enter marks within each rubric criterion.');
 const awarded=criteria.reduce((sum,value)=>sum+value,0);
 await examinationResult(user,id);
 await db().prepare(`INSERT INTO centre_self_marks(attempt_id,user_id,question_id,awards,earned_half,max_half,updated_at)
  VALUES(?,?,?,?,?,?,?) ON CONFLICT(attempt_id,question_id) DO UPDATE SET
  awards=excluded.awards,earned_half=excluded.earned_half,max_half=excluded.max_half,updated_at=excluded.updated_at
  WHERE centre_self_marks.user_id=excluded.user_id`).bind(id,user,questionId,JSON.stringify({criteria}),awarded,line.maximum,Date.now()).run();
 await examinationResult(user,id);
}

export async function requestExamRevision(user:string,id:string,questionId:string){
 const result=await examinationResult(user,id,{persist:false});
 const line=result?.lines.find(item=>item.questionId===questionId);
 if(!result?.gates.results||!line||line.method==='excluded')throw Error('Invalid revision request: this question is unavailable.');
 const database=db();
 await database.batch([
  database.prepare('INSERT OR IGNORE INTO cp_question_bookmarks(user_id,question_id) VALUES (?,?)').bind(user,questionId),
  database.prepare(`INSERT INTO cp_question_revision_queue(user_id,question_id,due_at_ms,state) VALUES (?,?,?,'scheduled')
   ON CONFLICT(user_id,question_id) DO UPDATE SET due_at_ms=MIN(due_at_ms,excluded.due_at_ms),state='scheduled'`).bind(user,questionId,Date.now()),
 ]);
}

export async function publishManualExamResult(id:string,actor:string){
 const database=db();
 // Manual release opens the visibility gate. Evaluation retains separate versioned marks.
 const saved=await database.prepare(`INSERT INTO cp_test_results(attempt_id,user_id,test_id,available_half,state,released_at_ms)
  SELECT a.id,a.user_id,a.test_id,json_extract(t.blueprint,'$.marksHalf'),'released',?
  FROM centre_attempts a JOIN cp_test_papers p ON p.test_id=a.test_id AND p.state='frozen'
  JOIN cp_test_templates t ON (t.id,t.revision)=(p.template_id,p.template_revision)
  WHERE a.id=? AND a.submitted_at IS NOT NULL AND a.user_id<>?
  AND json_extract(t.blueprint,'$.selectionVersion')=1 AND json_extract(t.blueprint,'$.release.mode')='manual'
  AND NOT EXISTS(SELECT 1 FROM centre_live_mocks l WHERE l.test_id=a.test_id AND (l.published_at IS NULL OR l.published_at>?))
  ON CONFLICT(attempt_id) DO UPDATE SET state='released',released_at_ms=excluded.released_at_ms
  WHERE cp_test_results.state='draft' RETURNING user_id`).bind(Date.now(),id,actor,Date.now()).first<{user_id:string}>();
 return Boolean(saved);
}
