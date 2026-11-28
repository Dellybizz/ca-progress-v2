import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import * as selfEvaluation from '../lib/tests/centre-self-evaluation.ts';

const source=readFileSync(new URL('../lib/tests/centre-ai-result.ts',import.meta.url),'utf8');
const {outputText}=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
const api={};
new Function('require','exports',outputText)(()=>selfEvaluation,api);

test('AI estimates enforce approved rubric bounds, choices and blank answers',()=>{
 const parts=[
  {label:'a',choice:'',rubric:[{marks:2}]},
  {label:'b',choice:'choice',rubric:[{marks:1}]},
  {label:'c',choice:'choice',rubric:[{marks:1}]},
 ];
 const raw={feedback:'Review interest allocation.',revision:'Practice one similar question.',uncertain:true,awards:[[3],[1],null]};
 const check=(value,answers=['typed','typed',''])=>api.parseAiEvaluation(JSON.stringify(value),parts,6,answers);
 const good=check(raw);
 assert.equal(good.earned,2);
 assert.equal(good.maximum,3);
 assert.equal(good.uncertain,true);
 assert.deepEqual(good.awards,[[3],[1],null]);
 assert.equal(check({...raw,awards:[[5],[1],null]}),null);
 assert.equal(check({...raw,awards:[[3],[1],[1]]}),null);
 assert.equal(check({...raw,awards:[[3],null,null]}),null);
 assert.equal(check(raw,['typed','','']),null);
 assert.equal(check({...raw,feedback:''}),null);
 assert.equal(check({...raw,uncertain:'true'}),null);
});

test('a flat single-part model response still must respect rubric bounds',()=>{
 const parts=[{label:'a',choice:'',rubric:[{marks:1}]}];
 const result={feedback:'Correct debit.',revision:'Practice the matching credit.',uncertain:false,awards:[2]};
 assert.deepEqual(api.parseAiEvaluation(JSON.stringify(result),parts,2,['Debit Cash']).awards,[[2]]);
 assert.equal(api.parseAiEvaluation(JSON.stringify({...result,awards:[3]}),parts,2,['Debit Cash']),null);
});
