import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,readFileSync,writeFileSync,rmSync,utimesSync} from 'node:fs';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {inputSignature,recordBuild,hasCurrentBuild} from '../scripts/cloudflare-build-state.mjs';

function fixture(){
 const root=mkdtempSync(path.join(tmpdir(),'ca-build-cache-'));
 for(const file of ['app/page.tsx','public/photo.png','.open-next/worker.js','.open-next/server-functions/default/handler.mjs','.open-next/assets/photo.png']){
  const target=path.join(root,file);mkdirSync(path.dirname(target),{recursive:true});writeFileSync(target,file);
 }
 return root;
}
test('build reuse ignores copied template times but detects changed assets and missing output',()=>{
 const root=fixture();
 try{
  utimesSync(path.join(root,'.open-next/worker.js'),new Date(0),new Date(0));
  recordBuild(root,inputSignature(root));assert.equal(hasCurrentBuild(root),true);
  mkdirSync(path.join(root,'config'));writeFileSync(path.join(root,'config/release.ts'),'new release settings');assert.equal(hasCurrentBuild(root),false);
  recordBuild(root,inputSignature(root));assert.equal(hasCurrentBuild(root),true);
  writeFileSync(path.join(root,'public/photo.png'),'a different asset');assert.equal(hasCurrentBuild(root),false);
  recordBuild(root,inputSignature(root));assert.equal(hasCurrentBuild(root),true);
  rmSync(path.join(root,'.open-next/server-functions/default/handler.mjs'));assert.equal(hasCurrentBuild(root),false);
 }finally{assert.ok(root.startsWith(path.join(tmpdir(),'ca-build-cache-')));rmSync(root,{recursive:true,force:true});}
});
test('editing sources during a build cannot produce a reusable build receipt',()=>{
 const root=fixture();
 try{const started=inputSignature(root);writeFileSync(path.join(root,'app/page.tsx'),'changed during build');assert.throws(()=>recordBuild(root,started),/Sources changed/);assert.equal(hasCurrentBuild(root),false);}
 finally{assert.ok(root.startsWith(path.join(tmpdir(),'ca-build-cache-')));rmSync(root,{recursive:true,force:true});}
});
test('deployment build identity invalidates reuse without exposing its value in the receipt',()=>{
 const root=fixture(),previous=process.env.DEPLOY_SHA;
 try{process.env.DEPLOY_SHA='first';recordBuild(root,inputSignature(root));assert.equal(hasCurrentBuild(root),true);assert.doesNotMatch(readFileSync(path.join(root,'.open-next/build-state.json'),'utf8'),/first/);process.env.DEPLOY_SHA='second';assert.equal(hasCurrentBuild(root),false);}
 finally{if(previous===undefined)delete process.env.DEPLOY_SHA;else process.env.DEPLOY_SHA=previous;assert.ok(root.startsWith(path.join(tmpdir(),'ca-build-cache-')));rmSync(root,{recursive:true,force:true});}
});
