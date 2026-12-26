import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../workers/ooxml-workspace/try.astro',import.meta.url),'utf8');
const policy=source.match(/const embedded = [^\n]+;/)?.[0];
const warmup=source.match(/^\s*if \(!embedded\) prewarmEngines\(\);$/m)?.[0];

test('only standalone Office file pickers start upstream sample warm-up',()=>{
 assert.ok(policy);
 assert.ok(warmup);
 assert.equal(source.match(/prewarmEngines\(\)/g)?.length,1);
 for(const [search,framed,expected] of [['?mode=resource',true,0],['?mode=resource',false,1],['',false,1]]){
  const window={};
  window.parent=framed?{}:window;
  let calls=0;
  runInNewContext(`${policy}\n${warmup}`,{location:{search},window,URLSearchParams,prewarmEngines:()=>{calls++;}});
  assert.equal(calls,expected);
 }
});
