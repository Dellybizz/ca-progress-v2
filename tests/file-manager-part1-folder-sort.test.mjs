import test from 'node:test';import assert from 'node:assert/strict';import {build} from 'esbuild';
const bundle=await build({entryPoints:['lib/resources/folder-sort-preferences.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const f=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const makeStore=()=>{const values=new Map();return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value)}};
test('folder sorting is isolated by owner scope and folder, including root',()=>{const s=makeStore(),v={sort:'name',secondary:'modified',direction:'asc'};f.saveFolderSort('alice','a',v,s);assert.deepEqual(f.readFolderSort('alice','a',s),v);assert.equal(f.readFolderSort('alice','b',s),undefined);assert.equal(f.readFolderSort('bob','a',s),undefined);assert.equal(f.readFolderSort('alice','',s),undefined);});
test('invalid or blocked storage falls back safely',()=>{const s={getItem:()=>'{"sort":"bad"}',setItem:()=>{throw Error('blocked')}};assert.equal(f.readFolderSort('a','b',s),undefined);assert.doesNotThrow(()=>f.saveFolderSort('a','b',{sort:'name',secondary:'none',direction:'asc'},s));});
