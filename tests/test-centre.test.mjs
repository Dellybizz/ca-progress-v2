import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import typescript from 'typescript';

const source=readFileSync(new URL('../lib/tests/centre-service.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../d1/migrations/0101_test_centre.sql',import.meta.url),'utf8');
import * as selfEvaluation from '../lib/tests/centre-self-evaluation.ts';
import * as strictSession from '../lib/tests/strict-session.mjs';
import * as examResponse from '../lib/tests/exam-response.mjs';
const reviewMigration=readFileSync(new URL('../d1/migrations/0102_centre_self_evaluation.sql',import.meta.url),'utf8');
const {outputText}=typescript.transpileModule(source,{compilerOptions:{module:typescript.ModuleKind.CommonJS,target:typescript.ScriptTarget.ES2022}});
const questionId='12345678-1234-1234-1234-123456789012';
const question={level:'intermediate',subject:'Accounts',chapter:'AS 16',title:'Example',marks_half:3,
 body:{caseStudy:[],parts:[{label:'a',choice:'',prompt:[],solution:[{text:'Hidden key'}],rubric:[{criterion:'Method',marks:1.5}]}]}};

test('test centre resumes saved attempts, enforces ownership and deadlines, and scores MCQs',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec("CREATE TABLE app_users(user_id TEXT PRIMARY KEY); INSERT INTO app_users VALUES('student'),('another'); CREATE TABLE _ca_schema_migrations(version TEXT,description TEXT,source_freeze_commit TEXT);");
  sqlite.exec(migration);
  sqlite.exec(reviewMigration);
  sqlite.exec(readFileSync(new URL('../d1/migrations/0105_centre_revision.sql',import.meta.url),'utf8'));
  sqlite.exec(readFileSync(new URL('../d1/migrations/0106_centre_live_mocks.sql',import.meta.url),'utf8'));
  sqlite.exec(`CREATE TABLE cp_test_papers(test_id,template_id,template_revision,state);
    CREATE TABLE cp_test_templates(id,revision,blueprint);
    CREATE TABLE cp_test_paper_items(test_id,question_id,question_revision,answer_id,marks_half);
    CREATE TABLE cp_answer_keys(answer_id,question_id,question_revision,part_key,option_key);
    CREATE TABLE cp_mcq_options(question_id,revision,part_key,option_key,ordinal);
    CREATE TABLE question_versions(question_id,revision,marks_half);
    INSERT INTO question_versions VALUES('${questionId}',1,3);`);
  sqlite.exec(readFileSync(new URL('../d1/migrations/0122_strict_exam_integrity.sql',import.meta.url),'utf8'));
  sqlite.exec(readFileSync(new URL('../d1/migrations/0123_exam_answer_pages.sql',import.meta.url),'utf8'));
  sqlite.exec(readFileSync(new URL('../d1/migrations/0131_upload_only_attempts.sql',import.meta.url),'utf8'));
  const db={prepare(sql){
   const stmt=sqlite.prepare(sql);
   return {all:async()=>({results:stmt.all()}),bind:(...values)=>{
    const input=sql.includes('?1')?[Object.fromEntries(values.map((value,i)=>[`?${i+1}`,value]))]:values;
    return {first:async()=>stmt.get(...input)??null,all:async()=>({results:stmt.all(...input)}),run:async()=>stmt.run(...input)};
   }};
  }};
  const modules={
   './centre-self-evaluation':selfEvaluation,
   './strict-session.mjs':strictSession,
   './exam-response.mjs':examResponse,
   './centre-live-mocks':{liveMock:async()=>null},
   '@/lib/billing/service':{getEntitlementForUser:async user=>({tier:user==='student'?'basic':'free',planId:'active'})},
   'server-only':{},'@/lib/data/d1/client':{getD1RuntimeDatabase:()=>db},
   '@/lib/questions/service':{canReadStudentSolutions:async()=>true,publishedQuestion:async(id,revision)=>id===questionId&&revision===1?question:null},
   '@/lib/questions/content':{field:input=>String(input??'')},'@/lib/resources/curated-types':{resourceLevels:['intermediate']},
  };
  const centre={};new Function('require','exports',outputText)(name=>modules[name],centre);
  const form=new FormData();
  for(const [key,value] of Object.entries({
   title:'Practice',level:'intermediate',kind:'chapter',duration:'1',question:questionId+':1',
   ['options:'+questionId]:'Wrong\nRight',['correct:'+questionId]:'2'
  }))form.set(key,value);
  await centre.publishTest(form,'publisher');
  sqlite.prepare("INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at,owner_id) VALUES('private','Private','intermediate','chapter',1,'[]','student','0','student')").run();
  assert.equal((await centre.centreDashboard('another')).tests.some(test=>test.id==='private'),false);
  await assert.rejects(centre.beginTest('another','private'),/Test unavailable/);
  const {id}=sqlite.prepare('SELECT id FROM centre_tests WHERE owner_id IS NULL').get();
  const attempt=crypto.randomUUID();
  sqlite.prepare("INSERT INTO centre_attempts(id,user_id,test_id,deadline,mode) VALUES(?,'student',?,?,'exam')").run(attempt,id,Date.now()+60000);
  assert.equal(await centre.beginTest('student',id),attempt);
  assert.equal(await centre.attemptView('another',attempt),null);
  const started=await centre.attemptView('student',attempt);
  assert.doesNotMatch(JSON.stringify(started),/Hidden key|"correct"/);
  assert.equal(await centre.writeAttempt('student',attempt,{revision:0,answers:{[questionId]:'1'}},false),1);
  await assert.rejects(centre.writeAttempt('student',attempt,{revision:0,answers:{}},false),/another tab/);
  await centre.writeAttempt('student',attempt,{revision:1,answers:{[questionId]:'1'}},true);
  assert.equal((await centre.attemptView('student',attempt)).score,1.5);
  const expired=crypto.randomUUID();
  sqlite.prepare("INSERT INTO centre_attempts(id,user_id,test_id,deadline,mode) VALUES(?,'student',?,1,'exam')").run(expired,id);
  await assert.rejects(centre.writeAttempt('student',expired,{revision:0,answers:{[questionId]:'1'}},false),/expired/);
  assert.equal((await centre.attemptView('student',expired)).score,0);
  assert.ok((await centre.attemptView('student',attempt)).questions[0].review);
  await assert.rejects(centre.beginTest('another',id,'practice'),/practice access/);
  const free=await centre.beginTest('another',id);
  assert.equal((await centre.attemptView('another',free)).uploadOnly,true);
  await assert.rejects(centre.writeAttempt('another',free,{revision:0,answers:{[questionId]:'1'}},false),/Upload your answer sheet/);
  await assert.rejects(centre.writeAttempt('another',free,undefined,true),/before submitting/);
  sqlite.prepare("INSERT INTO centre_scripts(id,attempt_id,user_id,mime) VALUES(? ,?,'another','application/pdf')").run(crypto.randomUUID(),free);
  await centre.writeAttempt('another',free,undefined,true);
  assert.equal((await centre.attemptView('another',free)).score,null);
  assert.equal((await centre.attemptView('another',free)).questions[0].review,undefined);

  form.delete('options:'+questionId);
  await centre.publishTest(form,'publisher');
  const written=sqlite.prepare('SELECT id FROM centre_tests WHERE owner_id IS NULL AND id<>?').get(id).id;
  const practice=crypto.randomUUID();
  sqlite.prepare("INSERT INTO centre_attempts(id,user_id,test_id,deadline,mode) VALUES(?,'student',?,?,'practice')").run(practice,written,Date.now()+60000);
  const answers={[questionId+':a']:'original'};
  const pending={revision:0,answers};
  await assert.rejects(centre.saveCentreSelfMarks('student',practice,questionId,[[2]]),/access/);
  assert.equal((await centre.attemptView('student',practice)).questions[0].review,undefined);
  await centre.writeAttempt('student',practice,pending,false,questionId);
  await centre.writeAttempt('student',practice,{revision:1,answers:{}},false);
  const revealed=await centre.attemptView('student',practice);
  assert.equal(revealed.answers[questionId+':a'],'original');
  assert.ok(revealed.questions[0].review);
  await assert.rejects(centre.saveCentreSelfMarks('another',practice,questionId,[[2]]),/access/);
  await assert.rejects(centre.saveCentreSelfMarks('student',practice,questionId,[[4]]),/rubric/);
  assert.deepEqual(await centre.saveCentreSelfMarks('student',practice,questionId,[[2]]),{earned:2,maximum:3});
  assert.deepEqual((await centre.attemptView('student',practice)).questions[0].review.awards,[[2]]);
  assert.equal((await centre.centreMistakes('student'))[0].question_id,questionId);
  await centre.saveCentreSelfMarks('student',practice,questionId,[[3]]);
  assert.deepEqual(await centre.centreMistakes('student'),[]);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{sqlite.close();}
});
