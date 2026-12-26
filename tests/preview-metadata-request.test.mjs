import assert from 'node:assert/strict';
import test from 'node:test';
import {requestPreviewMetadata} from '../lib/resources/preview-metadata-request.ts';

test('preview requests overlap only within one account and remain independently cancellable',async t=>{
 const upstream=[];
 t.mock.method(globalThis,'fetch',(url,{signal,cache})=>new Promise((resolve,reject)=>{
  upstream.push({url,cache,signal,resolve});
  signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 }));
 const speculative=new AbortController();
 const opening=new AbortController();
 const preload=requestPreviewMetadata('account-a','file',speculative.signal);
 const preview=requestPreviewMetadata('account-a','file',opening.signal);
 const otherAccount=requestPreviewMetadata('account-b','file',AbortSignal.timeout(5000));
 assert.equal(upstream.length,2);
 assert.equal(upstream[0].cache,'no-store');
 speculative.abort();
 await assert.rejects(preload,{name:'AbortError'});
 assert.equal(upstream[0].signal.aborted,false);
 upstream[0].resolve(Response.json({state:'ready'}));
 upstream[1].resolve(Response.json({error:'File not found'},{status:404}));
 assert.equal((await preview).info.state,'ready');
 assert.equal((await otherAccount).status,404);
 const retry=requestPreviewMetadata('account-a','file',opening.signal);
 assert.equal(upstream.length,3);
 opening.abort();
 await assert.rejects(retry,{name:'AbortError'});
 assert.equal(upstream[2].signal.aborted,true);
});
