import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {build} from 'esbuild';

test('staff route requires edit access and accepts canonical PDF upload replays',async()=>{
 const file=readFileSync(new URL('./fixtures/phase-1-05/answer.pdf',import.meta.url));
 const fixture={
  '@opennextjs/cloudflare':'export const getCloudflareContext=()=>({env:{}});',
  '@/lib/authorization/server':`export const adminAuthorizationStatus=e=>e.status;
    export async function requireAdminCapability(permission){if(!globalThis.fixture402.authorized||permission!=='academic.edit')throw Object.assign(Error('Access denied'),{status:403});
    return {user:{id:'reviewer'},role:'admin'}}`,
  '@/lib/authorization/capabilities.mjs':'export const hasAdminCapability=()=>true;',
  '@/lib/academic/ingestion/runtime.mjs':'export const academicIngestion=()=>({});',
  '@/lib/academic/ingestion/edge-extractor.mjs':'export const edgeExtractor={inspect:async bytes=>({pageCount:bytes[0]===37?1:0})};',
  '@/lib/academic/repository/service.mjs':`export const createDocumentRepository=()=>({
   discover:async (actor,doc)=>{globalThis.fixture402.identity=doc.identityKey;return 'answer-document'},
   metadata:async()=>({document:{identity_key:globalThis.fixture402.identity,scheme_node_id:'intermediate.new-scheme',paper_node_id:'intermediate.new-scheme.p2',
    attempt_id:'intermediate.new-scheme:2026-05',source_type:'PYQ',series_number:null,series_status:'not-stated',document_kind:'answer'}}),
   importFile:async (actor,id,options)=>{const hash=Buffer.from(options.bytes).toString('base64');const f=globalThis.fixture402;
    if(!f.files.has(hash))f.files.set(hash,'answer-pdf');return f.files.get(hash)}
  });`,
  '@/lib/academic/question-bank/service.mjs':'export const createQuestionBank=()=>({});',
  '@/lib/academic/intelligence/service.mjs':'export const createQuestionIntelligence=()=>({});',
  '@/lib/academic/applicability/service.mjs':'export const createApplicabilityService=()=>({});',
  '@/lib/academic/answers/service.mjs':'export const createAnswerWorkflow=()=>({});',
  '@/lib/academic/answers/coverage.mjs':'export const createAnswerCoverage=()=>({});',
 };
 const result=await build({entryPoints:['app/api/admin/academic/pipeline/route.js'],bundle:true,write:false,platform:'node',format:'esm',
  plugins:[{name:'manual-registration-fixture',setup(b){
   b.onResolve({filter:/^@/},args=>fixture[args.path]?{path:args.path,namespace:'fixture'}:undefined);
   b.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',contents:fixture[args.path]}));
  }}]});
 globalThis.fixture402={authorized:false,files:new Map()};
 try{
  const {POST}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
  const url='https://example.test/api/admin/academic/pipeline';
  const filename='CP-INT-NS-P02-LAW-2026-05-PYQ-CP-ANS.pdf';
  const metadata={filename,kind:'answer',schemeId:'intermediate.new-scheme',paperId:'intermediate.new-scheme.p2',
   attemptId:'intermediate.new-scheme:2026-05',sourceType:'PYQ',seriesStatus:'not-stated'};
  const request=(path,body,headers)=>new Request(url+path,{method:'POST',headers:{'x-ca-academic-editor':'1',...headers},body});
  const register=input=>POST(request('',JSON.stringify({action:'prepared-discover',input}),{'content-type':'application/json'}));
  assert.equal((await register(metadata)).status,403);
  globalThis.fixture402.authorized=true;
  assert.equal((await register({...metadata,paperId:'intermediate.new-scheme.p1'})).status,400);
  assert.deepEqual(await (await register(metadata)).json(),{documentId:'answer-document'});
  const upload=(name,origin='https://example.test')=>POST(request('?document=answer-document',file,{'content-type':'application/pdf','x-ca-filename':name,origin}));
  assert.equal((await upload(filename,'https://elsewhere.test')).status,403);
  assert.equal((await upload(filename.replace('-CP-ANS','-QP'))).status,400);
  const accepted=await (await upload(filename)).json();
  assert.deepEqual(accepted,{fileId:'answer-pdf',pageCount:1});
  assert.deepEqual(await (await upload(filename)).json(),accepted);
  assert.equal(globalThis.fixture402.files.size,1);
 }finally{delete globalThis.fixture402;}
});
