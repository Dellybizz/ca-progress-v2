import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';
import {noOpenStrictTestSql} from '../lib/academic/assessment/answer-embargo.mjs';

test('live mocks enforce registration, the common deadline and one attempt, then rank eligible results',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec(`PRAGMA foreign_keys=ON; CREATE TABLE _ca_schema_migrations(version,description,source_freeze_commit);
   CREATE TABLE app_users(user_id TEXT PRIMARY KEY);
   INSERT INTO app_users VALUES('fast'),('tie'),('lower'),('late'),('unregistered');`);
  for(const file of ['0099_curated_resource_library.sql','0100_question_bank.sql','0101_test_centre.sql',
   '0102_centre_self_evaluation.sql','0105_centre_revision.sql','0106_centre_live_mocks.sql','0125_live_exam_events.sql']){
   sqlite.exec(readFileSync(new URL('../d1/migrations/'+file,import.meta.url),'utf8'));
  }
  sqlite.exec(`INSERT INTO question_versions(question_id,revision,state,level,subject,chapter,scheme,applicability,difficulty,title,marks_half,content,actor_id,created_at,published_at)
   VALUES('q',1,'published','intermediate','Accounts','Cash','current','','standard','Cash',2,'{}','owner','1','1');
   INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at) VALUES
   ('mock','Mock','intermediate','mock',30,'[{"id":"q","revision":1,"options":["A","B"],"correct":0}]','owner','1'),
   ('written','Written','intermediate','mock',30,'[{"id":"q","revision":1}]','owner','1');`);
  const db={prepare(sql){const stmt=sqlite.prepare(sql);return {bind:(...values)=>({
   first:async()=>stmt.get(...values)??null,all:async()=>({results:stmt.all(...values)}),run:async()=>stmt.run(...values),
  })};}};
  const source=readFileSync(new URL('../lib/tests/centre-live-mocks.ts',import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const api={};
  new Function('require','exports',outputText)(()=>({getD1RuntimeDatabase:()=>db}),api);
  const now=Date.now(),start=now-60000,end=now+60000;
  assert.equal(await api.scheduleLiveMock('written',now+60000,'owner'),null);
  assert.ok(await api.scheduleLiveMock('mock',now+60000,'owner'));
  assert.equal(await api.publishLiveMock('mock'),null);
  for(const user of ['fast','tie','lower','late'])assert.ok(await api.registerLiveMock('mock',user));
  assert.equal(await api.registerLiveMock('mock','fast'),null);
  const attempt=sqlite.prepare("INSERT INTO centre_attempts(id,user_id,test_id,deadline,mode,submitted_at,score_half,answers) VALUES(?,?,'mock',?,?,?,?,?)");
  assert.throws(()=>attempt.run('fast','fast',end,'exam',null,null,'{}'),/Live mock attempt unavailable/);
  sqlite.prepare("UPDATE centre_live_mocks SET starts_at=?,ends_at=? WHERE test_id='mock'").run(start,end);
  assert.throws(()=>attempt.run('unregistered','unregistered',end,'exam',null,null,'{}'),/Live mock attempt unavailable/);
  assert.throws(()=>attempt.run('fast','fast',end,'practice',null,null,'{}'),/Live mock attempt unavailable/);
  assert.throws(()=>attempt.run('fast','fast',end+1,'exam',null,null,'{}'),/Live mock attempt unavailable/);
  for(const [id,score,answer,submitted] of [['fast',2,'0',now],['tie',2,'0',now],['lower',0,'1',now],['late',2,'0',end]]){
   attempt.run(id,id,end,'exam',submitted,score,JSON.stringify({q:answer}));
  }
  assert.throws(()=>attempt.run('duplicate','fast',end,'exam',null,null,'{}'),/Live mock attempt unavailable/);
  assert.deepEqual((await api.liveMockResults('mock','fast')).scores,[]);
  assert.equal(sqlite.prepare('SELECT '+noOpenStrictTestSql+' AS allowed').get('fast').allowed,0);
  sqlite.prepare("UPDATE centre_live_mocks SET ends_at=? WHERE test_id='mock'").run(now-1);
  sqlite.prepare("UPDATE centre_attempts SET submitted_at=? WHERE id IN ('fast','tie','lower')").run(now-2);
  assert.ok(await api.publishLiveMock('mock'));
  assert.equal(sqlite.prepare('SELECT '+noOpenStrictTestSql+' AS allowed').get('fast').allowed,1);
  const result=await api.liveMockResults('mock','fast');
  assert.equal(result.scores.length,3);
  const own=result.scores.find(row=>row.own);
  assert.equal(own.rank,1);
  assert.equal(own.cohort,3);
  assert.equal(own.lower,1);
  assert.equal(result.scores.find(row=>row.score_half===0).rank,3);
  assert.deepEqual(result.leaders.map(row=>row.subject),['Accounts','Accounts']);
  assert.ok(result.scores.every(row=>!Object.hasOwn(row,'user_id')));
  const tie=sqlite.prepare("SELECT alias FROM centre_live_registrations WHERE user_id='tie'").get().alias;
  assert.ok(await api.liveMockPrivacy('mock','tie',false));
  assert.equal((await api.liveMockResults('mock','fast')).scores.some(row=>row.alias===null),true);
  assert.ok(await api.reviewLiveMock('mock',tie,'owner','excluded',null,'Eligibility review'));
  assert.equal((await api.liveMockResults('mock','fast')).scores.length,2);
  assert.ok(await api.reviewLiveMock('mock',tie,'owner','eligible',1,'Corrected result'));
  assert.equal((await api.liveMockResults('mock','tie')).scores.find(row=>row.own).score_half,1);
  assert.equal(sqlite.prepare("SELECT score_half FROM centre_attempts WHERE id='tie'").get().score_half,2);
  sqlite.exec("INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at) SELECT 'event',title,level,kind,duration,items,actor_id,published_at FROM centre_tests WHERE id='mock'");
  assert.ok(await api.scheduleLiveMock('event',now+60000,'owner',{end:now+3600000,late:5,release:now+7200000,series:'Series 01'}));
  assert.equal((await api.liveMocks('fast','intermediate')).find(row=>row.test_id==='event').series_title,'Series 01');
  assert.throws(()=>sqlite.exec("UPDATE centre_tests SET duration=25 WHERE id='event'"),/frozen/);
  assert.ok(await api.cancelLiveMock('event'));
  assert.equal(await api.registerLiveMock('event','fast'),null);
 }finally{sqlite.close();}
});
