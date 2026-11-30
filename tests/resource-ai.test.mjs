import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import ts from 'typescript';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('PDF explanations require verbatim citations from the requested pages',()=>{
 const source=read('lib/resources/resource-ai.ts');
 const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
 const api={};
 new Function('require','exports',outputText)(()=>({}),api);
 const excerpts=[{page:3,text:'Borrowing costs are capitalised for a qualifying asset.'}];
 const result={answer:'The costs are capitalised.',citations:[{page:3,quote:'capitalised for a qualifying asset'}]};
 assert.deepEqual(api.parsePdfAnswer(JSON.stringify(result),excerpts),result);
 for(const citation of [{page:4,quote:result.citations[0].quote},{page:3,quote:'the rule applies to every asset'}]){
  assert.equal(api.parsePdfAnswer(JSON.stringify({...result,citations:[citation]}),excerpts),null);
 }
 assert.equal(api.parsePdfAnswer(JSON.stringify({...result,citations:[]}),excerpts),null);
});

test('the PDF AI request counter rejects the eleventh request and resets for a new day',()=>{
 const db=new DatabaseSync(':memory:');
 try{
  db.exec('PRAGMA foreign_keys=ON; CREATE TABLE app_users(user_id TEXT PRIMARY KEY); INSERT INTO app_users VALUES (\'student\'); CREATE TABLE _ca_schema_migrations(version,description,source_freeze_commit);');
  db.exec(read('d1/migrations/0108_resource_ai_usage.sql'));
  const sql=read('app/api/curated-resources/ask/route.ts').match(/INSERT INTO resource_ai_daily_usage[\s\S]+?RETURNING requests/)[0];
  const run=db.prepare(sql);
  for(let n=1;n<=10;n++)assert.equal(run.get('student','2026-11-30').requests,n);
  assert.equal(run.get('student','2026-11-30'),undefined);
  assert.equal(run.get('student','2026-12-01').requests,1);
 }finally{db.close();}
});
