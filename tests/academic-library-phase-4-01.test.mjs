import assert from 'node:assert/strict';
import test from 'node:test';
import {filterMaterials,paperRows,preparedAnswerLinks,safeSource,sortMonth} from '../lib/resources/material-rows.ts';
const pdf = id=>({view:'/resources/library/'+id,download:'/download/'+id,original:null});
const make=(id,values={})=>({id,title:'Advanced Accounting',subject:'Advanced Accounting',group:'Group 1',level:'intermediate',
 category:'pyq',attempt:'May 2026',month:'2026-05',series:null,seriesLabel:null,chapters:['Financial Statements'],topics:['Depreciation'],
 paper:pdf(id),answers:[],...values});
test('only linked corresponding answers appear alongside a paper, without duplicate rows',()=>{
 const results=paperRows([make('paper'),make('answer',{category:'answers',paper:null,answers:[pdf('answer')]}),
  make('other',{category:'answers',attempt:'January 2026',month:'2026-01',answers:[pdf('other')]})],[
  {paper:'paper',answer:'answer'},{paper:'paper',answer:'answer'},{paper:'paper',answer:'other'},{paper:'paper',answer:'missing'},
 ]);
 assert.deepEqual(results.map(row=>row.id),['paper','other']);
 assert.deepEqual(results[0].answers,[pdf('answer')]);
 assert.deepEqual(filterMaterials(results,{category:'answers'}).map(row=>row.id),['paper','other']);
});
test('filters combine course, group, scope, source, series, attempt and case-insensitive search',()=>{
 const rows=[make('a',{category:'mtp',series:2}),make('b',{category:'mtp',series:1}),make('c',{category:'mtp',series:2,topics:[]})];
 assert.deepEqual(filterMaterials(rows,{level:'intermediate',group:'Group 1',subject:'Advanced Accounting',category:'mtp',
  series:'2',attempt:'May 2026',chapter:'Financial Statements',topic:'Depreciation',q:'MAY depreciation'}).map(row=>row.id),['a']);
 assert.equal(filterMaterials(rows,{level:'final'}).length,0);
});
test('sorts attempts chronologically and rejects unsafe original links',()=>{
 const rows=[make('jan',{month:sortMonth(2026,'January')}),make('sep',{month:sortMonth(2026,'September')})];
 assert.deepEqual(filterMaterials(rows,{}).map(row=>row.id),['sep','jan']);
 assert.deepEqual(filterMaterials(rows,{sort:'oldest'}).map(row=>row.id),['jan','sep']);
 assert.equal(safeSource('https://resource.cdn.icai.org/paper.pdf'),'https://resource.cdn.icai.org/paper.pdf');
 for(const url of ['javascript:alert(1)','//test.invalid/x','https://user@test.invalid/','http://test.invalid/x'])assert.equal(safeSource(url),null);
});

test('the PDF route denies unpublished and embargoed documents and forces authorised downloads',async()=>{
 const {build}=await import('esbuild');
 const fixture={
  '@/lib/resources/academic-catalogue':`export async function academicDocument(id){return id==='hidden'?null:{kind:id==='answers'?'answer':'question-paper',rights:id==='reference'?'link-only':'authorized',official:'https://resource.cdn.icai.org/paper.pdf',generation:1}}
    export async function academicAnswerAccess(){return false} export function protectedDocument(kind){return kind==='answer'}`,
  '@/lib/academic/repository/service.mjs':`export function createDocumentRepository(){return {retrieve:async()=>({contentType:'application/pdf',body:new Response('%PDF-').body,size:5,filename:'Paper.pdf'})}}`,
  '@/lib/authorization/server':'export const getAdminActor=async()=>null,getServerAppRole=async()=>null;',
  '@/lib/authorization/capabilities.mjs':'export const hasAdminCapability=()=>false;',
  '@/lib/resources/curated-service':'export const getCuratedResource=async()=>null,getCuratedRevisionFile=async()=>null;',
  '@/lib/data/d1/client':'export const getD1RuntimeDatabase=()=>null;',
  '@/lib/resources/r2':'export const getResourceR2Bucket=()=>null;',
  '@/lib/resources/media-kind':'export const mediaRange=()=>null;',
  '@/lib/academic/assessment/answer-embargo.mjs':'export const noOpenStrictTestSql="true";',
 };
 const {outputFiles}=await build({entryPoints:['app/api/curated-resources/[id]/[kind]/route.ts'],bundle:true,platform:'node',
  format:'esm',write:false,plugins:[{name:'catalogue-fixture',setup(builder){
   builder.onResolve({filter:/^@\//},args=>fixture[args.path]?{path:args.path,namespace:'fixture'}:undefined);
   builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({loader:'js',contents:fixture[args.path]}));
  }}]});
 const {GET}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
 const open=(id,extra='')=>GET(new Request('https://example.test/api?repository=1'+extra),{params:Promise.resolve({id,kind:'paper'})});
 assert.equal((await open('hidden')).status,404);
 assert.equal((await open('answers')).status,404);
 const view=await open('paper');
 assert.equal(view.headers.get('content-type'),'application/pdf');
 assert.equal(await view.text(),'%PDF-');
 assert.match((await open('paper','&download=1')).headers.get('content-disposition'),/^attachment/);
 assert.equal((await open('reference','&download=1')).status,404);
 assert.equal((await open('reference')).headers.get('location'),'https://resource.cdn.icai.org/paper.pdf');
});

test('canonical families pair independently published official, partial and CA Progress answers only in matching scope',()=>{
 const family='prepared:INT-NS-P02-LAW-2026-05-MTP-S2';
 const scope={paperId:'p2',schemeId:'new',attemptId:'2026-05',series:2};
 const paper={...scope,id:'paper',identity:family+':QP',kind:'question-paper'};
 const answer=(id,suffix,extra={})=>({...scope,id,identity:family+':ANS:'+suffix,kind:'answer',...extra});
 const ready=[answer('official','OFFICIAL'),answer('partial','CP:PART1'),answer('draft','AI-DRAFT'),
  answer('wrong-series','CP',{series:1}),answer('wrong-paper','CP',{paperId:'p1'})];
 assert.deepEqual(preparedAnswerLinks(ready),[]);
 assert.deepEqual(preparedAnswerLinks([paper,...ready]),[{paper:'paper',answer:'official'},{paper:'paper',answer:'partial'}]);
});
