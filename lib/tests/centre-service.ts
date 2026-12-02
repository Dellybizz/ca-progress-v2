import 'server-only';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {canReadStudentSolutions,publishedQuestion} from '@/lib/questions/service';
import {field} from '@/lib/questions/content';
import {resourceLevels} from '@/lib/resources/curated-types';

import {getEntitlementForUser} from '@/lib/billing/service';
import {liveMock} from './centre-live-mocks';
import {reviewUnlocked,scoreSelfMarks} from './centre-self-evaluation';

export async function centreReviewAccess(user:string){
 const plan=await getEntitlementForUser(user,'larger_test_archive',{fresh:true});
 return Boolean(plan.planId && (plan.tier==='basic'||plan.tier==='pro'));
}

type Mode='exam'|'practice';
type Item={id:string;revision:number; options?:string[]; correct?:number};
export type Answers=Record<string,string>;
type Test={id:string;title:string;level:string;kind:string;duration:number;items:string;owner_id:string|null};
type Attempt={mode:Mode;locked_questions:string;id:string;test_id:string;deadline:number;answers:string;revision:number;submitted_at:number|null;score_half:number|null};
const metadata='id,title,level,kind,duration';

export async function publishedTestOptions(){
 const groups=await Promise.all(resourceLevels.map(async level=>{
  const query=await db().prepare(`SELECT q.question_id,q.revision,q.title,q.subject,q.chapter FROM question_versions q
   WHERE level=? AND state='published' AND json_extract(q.content,'$.structuredBank') IS NULL AND revision=(SELECT MAX(v.revision) FROM question_versions v WHERE v.question_id=q.question_id AND v.state='published')
   ORDER BY subject,chapter,title`).bind(level).all<{question_id:string;revision:number;title:string;subject:string;chapter:string}>();
  return (query.results??[]).map(item=>({...item,level}));
 }));
 return groups.flat();
}

export async function publishTest(form:FormData,actor:string){
 const title=field(form.get('title'),'test title'), level=field(form.get('level'),'level'), kind=field(form.get('kind'),'test type');
 const duration=Number(form.get('duration'));
 if(!resourceLevels.some(v=>v===level)||!['chapter','subject','mock'].includes(kind)||!Number.isInteger(duration)||duration<1||duration>300)throw Error('Check the level, type and duration.');
 const ids=form.getAll('question');
 if(ids.length<1||ids.length>30||new Set(ids).size!==ids.length)throw Error('Select between 1 and 30 distinct questions.');
 const items:Item[]=[];
 const subjects=new Set<string>(),chapters=new Set<string>();
 for(const value of ids){
  const [id,number]=String(value).split(':');
  const revision=Number(number);
  if(!/^[a-f0-9-]{36}$/i.test(id)||!Number.isSafeInteger(revision)||revision<1||items.some(i=>i.id===id))throw Error('Invalid question selection.');
  const q=await publishedQuestion(id,revision);
  if(!q||q.level!==level)throw Error('All questions must be published for the selected level.');
  subjects.add(q.subject);chapters.add(q.chapter);
  const raw=String(form.get('options:'+id)??'').trim();
  if(!raw){items.push({id,revision});continue;}
  if(q.body.parts.length!==1||q.body.parts[0].choice)throw Error('Select a single-part question for MCQ scoring.');
  const options=raw.split(/\r?\n/).map(value=>field(value,'option',500));
  const correct=Number(form.get('correct:'+id))-1;
  if(options.length<2||options.length>6||new Set(options).size!==options.length||!Number.isInteger(correct)||correct<0||correct>=options.length)throw Error('Enter 2 to 6 distinct options and select the correct option number.');
  items.push({id,revision,options,correct});
 }
 if((kind==='chapter'&&(subjects.size!==1||chapters.size!==1))||(kind==='subject'&&subjects.size!==1))throw Error('Select questions from the same chapter or subject for this test type.');
 await db().prepare('INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at) VALUES(?,?,?,?,?,?,?,?)')
  .bind(crypto.randomUUID(),title,level,kind,duration,JSON.stringify(items),actor,new Date().toISOString()).run();
}

export async function centreDashboard(user:string){
 const [tests,attempts]=await Promise.all([
  db().prepare(`SELECT ${metadata} FROM centre_tests WHERE owner_id IS NULL AND NOT EXISTS(SELECT 1 FROM centre_live_mocks WHERE test_id=centre_tests.id) ORDER BY published_at DESC LIMIT 100`).all<Omit<Test,'items'>>(),
  db().prepare(`SELECT a.id,a.deadline,a.submitted_at,a.score_half,t.title FROM centre_attempts a JOIN centre_tests t ON t.id=a.test_id
   WHERE a.user_id=? ORDER BY a.deadline DESC LIMIT 100`).bind(user).all<{id:string;deadline:number;submitted_at:number|null;score_half:number|null;title:string}>()
 ]);
 return {tests:tests.results??[],attempts:attempts.results??[],now:Date.now()};
}

async function getTest(id:string){return db().prepare('SELECT * FROM centre_tests WHERE id=?').bind(id).first<Test>();}
export async function ownedAttempt(user:string,id:string){
 return db().prepare('SELECT id,test_id,deadline,answers,revision,submitted_at,score_half,mode,locked_questions FROM centre_attempts WHERE id=? AND user_id=?').bind(id,user).first<Attempt>();
}
async function testItems(test:Test){
 return Promise.all((JSON.parse(test.items) as Item[]).map(async item=>{
  const question=await publishedQuestion(item.id,item.revision);
  if(!question)throw Error('A test question is unavailable.');
  return {item,question};
 }));
}
export async function beginTest(user:string,testId:string,mode:Mode='exam'){
 if(mode==='practice'&&!await centreReviewAccess(user))throw Error('Invalid practice access.');
 const test=await getTest(testId);
 if(!test||(test.owner_id&&test.owner_id!==user))throw Error('Test unavailable.');
 const live=await liveMock(testId);
 if(live){
  if(mode!=='exam')throw Error('Invalid live mock mode.');
  const prior=await db().prepare('SELECT id FROM centre_attempts WHERE user_id=? AND test_id=?').bind(user,testId).first<{id:string}>();
  if(prior)return prior.id;
  const now=Date.now();
  if(now<live.starts_at||now>=live.ends_at)throw Error('The attempt window is closed.');
  const registration=await db().prepare('SELECT alias FROM centre_live_registrations WHERE test_id=? AND user_id=?').bind(testId,user).first();
  if(!registration)throw Error('Invalid live mock registration.');
  const id=crypto.randomUUID();
  try{
   await db().prepare("INSERT INTO centre_attempts(id,user_id,test_id,deadline,mode) VALUES(?,?,?,?,'exam')")
    .bind(id,user,testId,live.ends_at).run();
   return id;
  }catch{
   const started=await db().prepare('SELECT id FROM centre_attempts WHERE user_id=? AND test_id=?').bind(user,testId).first<{id:string}>();
   if(started)return started.id;
   throw Error('The attempt window is closed.');
  }
 }
 const active=await db().prepare('SELECT id,deadline FROM centre_attempts WHERE user_id=? AND test_id=? AND mode=? AND submitted_at IS NULL').bind(user,testId,mode).first<{id:string;deadline:number}>();
 if(active){
  if(active.deadline>Date.now())return active.id;
  await writeAttempt(user,active.id,undefined,true);
 }
 const id=crypto.randomUUID();
 await db().prepare('INSERT OR IGNORE INTO centre_attempts(id,user_id,test_id,deadline,mode) VALUES(?,?,?,?,?)').bind(id,user,testId,Date.now()+test.duration*60000,mode).run();
 const current=await db().prepare('SELECT id FROM centre_attempts WHERE user_id=? AND test_id=? AND mode=? AND submitted_at IS NULL').bind(user,testId,mode).first<{id:string}>();
 if(!current)throw Error('Attempt unavailable.');
 return current.id;
}

export async function attemptView(user:string,id:string){
 let attempt=await ownedAttempt(user,id);
 if(!attempt)return null;
 if(attempt.submitted_at===null&&attempt.deadline<=Date.now()) {
  await writeAttempt(user,id,undefined,true);
  attempt=await ownedAttempt(user,id);
  if(!attempt)return null;
 }
 const test=await getTest(attempt.test_id);
 if(!test)return null;
 const items=await testItems(test);
 const locked=JSON.parse(attempt.locked_questions) as string[];
 const live=await liveMock(test.id);
 const resultsPending=!!live&&live.published_at===null;
 const allowed=!resultsPending&&(attempt.submitted_at!==null||attempt.mode==='practice') && await centreReviewAccess(user) && await canReadStudentSolutions(user);
 const marks=allowed?(await db().prepare('SELECT question_id,awards FROM centre_self_marks WHERE attempt_id=? AND user_id=?')
  .bind(id,user).all<{question_id:string;awards:string}>()).results??[]:[];
 const scripts=await db().prepare('SELECT id,mime FROM centre_scripts WHERE attempt_id=? AND user_id=?').bind(id,user).all<{id:string;mime:string}>();
 return {
  id,title:test.title,testId:test.id,mode:attempt.mode,reviewAllowed:allowed,deadline:attempt.deadline,revision:attempt.revision,submitted:attempt.submitted_at!==null,
  isLive:!!live,resultsPending,score:resultsPending||attempt.score_half===null?null:attempt.score_half/2,
  possible:items.reduce((n,{item,question})=>n+(item.options?question.marks_half:0),0)/2,
  answers:JSON.parse(attempt.answers) as Answers,scripts:scripts.results??[],
  questions:items.map(({item,question})=>({id:item.id,title:question.title,marks:question.marks_half/2,options:item.options,
   locked:locked.includes(item.id),
   review:allowed&&reviewUnlocked(attempt.submitted_at!==null,attempt.mode,locked,item.id)?{
    correct:item.correct,parts:question.body.parts.map(({label,choice,solution,rubric})=>({label,choice,solution,rubric})),
    awards:JSON.parse(marks.find(mark=>mark.question_id===item.id)?.awards??'null') as (number[]|null)[]|null,
   }:undefined,
   caseStudy:question.body.caseStudy,parts:question.body.parts.map(({label,choice,prompt})=>({label,choice,prompt}))})),
 };
}
export async function writeAttempt(user:string,id:string,input:{revision:number;answers:unknown}|undefined,submit:boolean,lock?:string){
 const attempt=await ownedAttempt(user,id);
 if(!attempt)throw Error('Attempt unavailable.');
 if(attempt.submitted_at!==null){
  if(!submit)throw Error('This attempt was already submitted.');
  return attempt.revision;
 }
 const test=await getTest(attempt.test_id);
 if(!test)throw Error('Test unavailable.');
 const items=await testItems(test);
 const now=Date.now(),expired=attempt.deadline<=now;
 if(expired&&!submit)throw Error('Time expired. Submit your saved answers.');
 const locked=JSON.parse(attempt.locked_questions) as string[];
 if(lock&&(attempt.mode!=='practice'||expired||!input||!items.some(({item})=>item.id===lock)||!await centreReviewAccess(user)))throw Error('Invalid practice submission.');
 const previous=JSON.parse(attempt.answers) as Answers;
 let answers=previous;
 if(!expired&&input){
  if(input.revision!==attempt.revision)throw Error('This attempt changed in another tab. Reload to continue.');
  if(!input.answers||typeof input.answers!=='object'||Array.isArray(input.answers))throw Error('Invalid answers.');
  const incoming=input.answers as Record<string,unknown>;
  answers={};
  for(const {item,question} of items){
   for(const key of item.options?[item.id]:question.body.parts.map(part=>item.id+':'+part.label)){
    const value=locked.includes(item.id)?previous[key]:incoming[key];
    if(typeof value!=='string'||!value)continue;
    if(item.options&&!/^[0-5]$/.test(value)||item.options&&Number(value)>=item.options.length||value.length>4000)throw Error('Invalid answer.');
    answers[key]=value;
   }
  }
 }
 if(JSON.stringify(answers).length>700000)throw Error('Invalid answers: the combined response is too large.');
 if(lock&&!locked.includes(lock))locked.push(lock);
 const score=items.reduce((sum,{item,question})=>sum+(item.options&&answers[item.id]===String(item.correct)?question.marks_half:0),0);
 const row=await db().prepare(`UPDATE centre_attempts SET answers=?,locked_questions=?,revision=revision+1,submitted_at=?,score_half=?
  WHERE id=? AND user_id=? AND revision=? AND submitted_at IS NULL
  AND (?=1 OR deadline > CAST(unixepoch('subsec')*1000 AS INTEGER)) RETURNING revision`)
  .bind(JSON.stringify(answers),JSON.stringify(locked),submit?now:null,submit?score:null,id,user,attempt.revision,Number(expired)).first<{revision:number}>();
 if(row)return row.revision;
 const current=submit?await ownedAttempt(user,id):null;
 if(current?.submitted_at!=null)return current.revision;
 throw Error('This attempt changed in another tab. Reload to continue.');
}


export async function saveCentreSelfMarks(user:string,id:string,questionId:string,awards:unknown){
 const attempt=await ownedAttempt(user,id);
 if(!attempt||!reviewUnlocked(attempt.submitted_at!==null,attempt.mode,JSON.parse(attempt.locked_questions),questionId)
    ||!await centreReviewAccess(user)||!await canReadStudentSolutions(user))throw Error('Invalid self-evaluation access.');
 const test=await getTest(attempt.test_id);
 if(!test)throw Error('Test unavailable.');
 const entry=(await testItems(test)).find(({item})=>item.id===questionId);
 if(!entry||entry.item.options)throw Error('Invalid written question.');
 const score=scoreSelfMarks(entry.question.body.parts,awards);
 if(!score||score.maximum!==entry.question.marks_half)throw Error('Invalid rubric marks.');
 await db().prepare(`INSERT INTO centre_self_marks(attempt_id,user_id,question_id,awards,earned_half,max_half,updated_at)
  VALUES(?,?,?,?,?,?,?) ON CONFLICT(attempt_id,question_id) DO UPDATE SET
  awards=excluded.awards,earned_half=excluded.earned_half,max_half=excluded.max_half,updated_at=excluded.updated_at
  WHERE centre_self_marks.user_id=excluded.user_id`)
  .bind(id,user,questionId,JSON.stringify(awards),score.earned,score.maximum,Date.now()).run();
 return score;
}

export async function centreMistakes(user:string){
 if(!await centreReviewAccess(user))return null;
 const result=await db().prepare(`SELECT m.attempt_id,m.question_id,m.earned_half,m.max_half,t.title
  FROM centre_self_marks m JOIN centre_attempts a ON a.id=m.attempt_id AND a.user_id=m.user_id
  JOIN centre_tests t ON t.id=a.test_id WHERE m.user_id=? AND m.earned_half<m.max_half
  ORDER BY m.updated_at DESC LIMIT 100`).bind(user)
  .all<{attempt_id:string;question_id:string;earned_half:number;max_half:number;title:string}>();
 return result.results??[];
}

export async function expertReviewQuestions(attemptId:string){
 const attempt=await db().prepare(`SELECT t.* FROM centre_tests t
  JOIN centre_attempts a ON a.test_id=t.id WHERE a.id=? AND a.submitted_at IS NOT NULL`)
  .bind(attemptId).first<Test>();
 if(!attempt)return [];
 return (await testItems(attempt)).map(({item,question})=>({
  id:item.id,title:question.title,marksHalf:question.marks_half,parts:question.body.parts
 }));
}

export async function beginChapterRevision(user:string,level:string,subject:string,chapter:string,scheme:string,questionId?:string,revision?:number){
 if(!await centreReviewAccess(user))throw Error('Invalid revision access.');
 if(!resourceLevels.some(item=>item===level)||!subject||!chapter||!scheme)throw Error('Invalid chapter selection.');
 if(questionId&&(!/^[a-f0-9-]{36}$/i.test(questionId)||!Number.isSafeInteger(revision)||Number(revision)<1))throw Error('Invalid question selection.');
 const rows=await db().prepare(`SELECT q.question_id AS id,q.revision FROM question_versions q
  WHERE q.state='published' AND json_extract(q.content,'$.structuredBank') IS NULL AND q.level=?1 AND q.subject=?2 COLLATE NOCASE AND q.chapter=?3 COLLATE NOCASE
   AND q.scheme=?4 COLLATE NOCASE
   AND ((?5 IS NOT NULL AND q.question_id=?5 AND q.revision=?6) OR (?5 IS NULL AND q.revision=(
    SELECT MAX(p.revision) FROM question_versions p WHERE p.question_id=q.question_id AND p.state='published'
   ))) ORDER BY RANDOM() LIMIT 5`).bind(level,subject,chapter,scheme,questionId??null,revision??null).all<Item>();
 const items=rows.results??[];
 if(!items.length)throw Error('No published questions for this chapter and syllabus scheme.');
 const testId=crypto.randomUUID(),attemptId=crypto.randomUUID(),duration=items.length*10,now=Date.now();
 await db().batch([
  db().prepare(`INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at,owner_id)
   VALUES(?,?,?,'chapter',?,?,?,?,?)`).bind(testId,`Revision: ${chapter}`,level,duration,JSON.stringify(items),user,new Date(now).toISOString(),user),
  db().prepare(`INSERT INTO centre_attempts(id,user_id,test_id,deadline,mode) VALUES(?,?,?,?,'practice')`)
   .bind(attemptId,user,testId,now+duration*60000),
 ]);
 return attemptId;
}
