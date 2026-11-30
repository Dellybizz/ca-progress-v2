import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';

test('PYQ trends count unique verified questions by syllabus and report published coverage',async()=>{
 const sqlite=new DatabaseSync(':memory:');
 try{
  sqlite.exec('CREATE TABLE _ca_schema_migrations(version,description,source_freeze_commit)');
  for(const file of ['0099_curated_resource_library.sql','0100_question_bank.sql']){
   sqlite.exec(readFileSync(new URL('../d1/migrations/'+file,import.meta.url),'utf8'));
  }
  const paper=sqlite.prepare(`INSERT INTO curated_resources(id,level,subject,year,session,category,scheme,title,state,paper_key,paper_hash,updated_by,updated_at)
   VALUES(?,'intermediate','Accounts',?,'May','pyq',?,?,'published',?,?,'editor','1')`);
  for(const [id,year,scheme] of [['old',2015,'old'],['new',2025,'new'],['untagged',2026,'new'],['outside',2000,'old']]){
   paper.run(id,year,scheme,id,id,id);
  }
  const question=sqlite.prepare(`INSERT INTO question_versions(question_id,revision,state,resource_id,source_page,source_number,source_paper_key,
   level,subject,chapter,scheme,applicability,difficulty,title,marks_half,content,actor_id,created_at,published_at)
   VALUES(?,?,'published',?,1,?,?,'intermediate','Accounts',?,'new','','standard','Question',?,'{}','editor','1',?)`);
  question.run('q',1,'new','1','new','Borrowing Costs',4,'1');
  question.run('q',2,'new','1','new','Borrowing Costs',6,'2');
  question.run('duplicate',1,'new','1','new','Borrowing Costs',100,'1');
  question.run('other',1,'new','2','new','Inventories',2,'1');
  question.run('stale',1,'untagged','1','wrong-paper','Inventories',20,'1');
  const db={prepare(sql){const stmt=sqlite.prepare(sql);return {bind:(...values)=>({all:async()=>({results:stmt.all(...values)})})};}};
  const source=readFileSync(new URL('../lib/tests/centre-intelligence.ts',import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const api={};
  new Function('require','exports',outputText)(()=>({getD1RuntimeDatabase:()=>db}),api);
  const {chapters,coverage}=await api.pyqIntelligence('intermediate',2026);
  assert.equal(chapters.length,2);
  assert.equal(chapters[0].chapter,'Borrowing Costs');
  assert.equal(chapters[0].marks_half,6);
  assert.equal(chapters[0].total_half,8);
  assert.equal(chapters[0].questions,1);
  assert.equal(coverage.find(row=>row.scheme==='new').papers,2);
  assert.equal(coverage.find(row=>row.scheme==='old').first_year,2015);
  const exam=await api.examIntelligence('intermediate','pyq',2026);
  assert.equal(exam.papers.length,3);
  assert.deepEqual(exam.evidence.map(row=>[row.question_id,row.marks_half]),[['q',6],['other',2]]);
  assert.equal(exam.evidence.some(row=>row.resource_id==='untagged'),false);
  assert.deepEqual(await api.examIntelligence('intermediate','mtp',2026),{papers:[],evidence:[]});
 }finally{sqlite.close();}
});
