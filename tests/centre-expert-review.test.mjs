import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';

test('expert reviews reserve credits once, isolate files and hand off to the assigned reviewer',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec(`PRAGMA foreign_keys=ON;
   CREATE TABLE app_users(user_id TEXT PRIMARY KEY);
   INSERT INTO app_users VALUES('student'),('another');
   CREATE TABLE _ca_schema_migrations(version,description,source_freeze_commit);`);
  for(const file of ['0101_test_centre.sql','0102_centre_self_evaluation.sql','0103_centre_expert_review.sql']){
   sqlite.exec(readFileSync(new URL('../d1/migrations/'+file,import.meta.url),'utf8'));
  }
  sqlite.exec(`INSERT INTO centre_tests VALUES('test','Test','intermediate','chapter',60,'[]','admin','1');
   INSERT INTO centre_attempts(id,user_id,test_id,deadline,submitted_at) VALUES
   ('first','student','test',100,10),('second','student','test',100,10),('draft','student','test',100,NULL);
   INSERT INTO centre_scripts VALUES('file1','first','student','application/pdf'),
   ('file2','second','student','application/pdf'),('file3','draft','student','application/pdf');`);
  const db={prepare(sql){
   const statement=sqlite.prepare(sql);
   return {bind(...args){return {
    first:async()=>statement.get(...args)??null,
    all:async()=>({results:statement.all(...args)}),
   };}};
  }};
  const source=readFileSync(new URL('../lib/tests/centre-expert-review.ts',import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const api={};
  new Function('require','exports',outputText)(name=>name==='@/lib/data/d1/client'?{getD1RuntimeDatabase:()=>db}:{},api);

  assert.equal(await api.requestExpertReview('student','first'),null);
  await api.grantExpertCredits('student',1,'admin','grant');
  await assert.rejects(api.grantExpertCredits('student',1,'admin','grant'));
  assert.equal(await api.requestExpertReview('another','first'),null);
  assert.equal(await api.requestExpertReview('student','draft'),null);
  const [first,second]=await Promise.all([api.requestExpertReview('student','first'),api.requestExpertReview('student','second')]);
  assert.ok(first);
  assert.equal(second,null);
  assert.equal((await api.requestExpertReview('student','first')).id,first.id);
  assert.equal(await api.expertCreditBalance('student'),0);
  assert.equal(await api.claimExpertReview('student',first.id),null);
  assert.ok(await api.claimExpertReview('reviewer',first.id));
  assert.equal(await api.claimExpertReview('other',first.id),null);
  assert.equal(await api.assignedExpertReview('other',first.id),null);
  assert.equal(await api.deliverExpertReview('other',first.id,{},'feedback','checked.pdf'),null);
  assert.ok(await api.deliverExpertReview('reviewer',first.id,{q:2},'feedback','checked.pdf'));
  assert.equal(await api.ownedExpertReview('another','first'),null);
  assert.equal((await api.ownedExpertReview('student','first')).checked_file,'checked.pdf');
  assert.ok(await api.requestExpertFollowup('student','first','Please recheck'));
  assert.equal(await api.replyExpertFollowup('other',first.id,'reply'),null);
  assert.ok(await api.replyExpertFollowup('reviewer',first.id,'reply'));
  assert.equal(await api.requestExpertFollowup('student','first','Again'),null);
  assert.deepEqual(sqlite.prepare('PRAGMA foreign_key_check').all(),[]);
 }finally{sqlite.close();}
});
