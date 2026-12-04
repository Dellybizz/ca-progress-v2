import assert from 'node:assert/strict';
import test from 'node:test';
import {analyseWeightage} from '../lib/resources/weightage-metrics.ts';
const entry=(label,marks,chapter='Accounting Standards',topics=['Recognition'])=>({
 id:label,questionId:'q'+label,revision:1,label,page:2,marks,chapter,topics,applicability:'historical_only'});
const paper=(id,entries,extra={})=>({id,label:id,month:'2026-05',attemptId:id,series:null,href:null,reviewed:true,available:true,
 expected:true,attemptable:null,entries,structure:entries.map(row=>({label:row.label,marksHalf:row.marks})),...extra});
test('reconciled verified children allocate marks once, and optional marks remain offered',()=>{
 const rows=[entry('1',12),entry('1(a)',8),entry('1(b)',4,'Company Accounts'),entry('2',10)];
 const result=analyseWeightage([paper('A',rows,{attemptable:12,structure:[
  {label:'1',marksHalf:12},{label:'1(a)',parent:'1',marksHalf:8},{label:'1(b)',parent:'1',marksHalf:4},
  {label:'2',marksHalf:10,blocks:[{type:'choice-marker'}]},
 ]})]);
 assert.equal(result.total,22);
 assert.equal(result.papers[0].offered,22);
 assert.equal(result.papers[0].compulsory,null);
 assert.equal(result.papers[0].attemptable,12);
 assert.equal(result.rows.find(row=>row.name==='Company Accounts').total,4);
});
test('confirmed zero, partial and absent evidence have different denominators',()=>{
 const result=analyseWeightage([paper('A',[entry('1',20)]),paper('B',[entry('1',8,'Company Accounts')]),
  paper('C',[],{reviewed:false,available:false}),paper('D',[entry('1',4)],{reviewed:false})]);
 const row=result.rows.find(row=>row.name==='Accounting Standards');
 assert.deepEqual(row.cells,[{marks:20,complete:true},{marks:0,complete:true},{marks:null,complete:false},{marks:4,complete:false}]);
 assert.equal(row.average,10);
 assert.equal(row.appearances,2);
 assert.equal(result.expected,4);
 assert.equal(result.available,3);
 assert.equal(result.complete,2);
});
test('a corrected file does not count twice and mixed topics consume their marks only once',()=>{
 const rows=[entry('1',20,'Accounting Standards',['Recognition','Measurement'])];
 const result=analyseWeightage([paper('A',rows,{reviewed:false}),paper('B',rows,{attemptId:'A'})],'Accounting Standards');
 assert.equal(result.papers.length,1);
 assert.equal(result.total,20);
 assert.equal(result.rows[0].name,'Mixed / unallocated topic');
 assert.equal(result.rows[0].evidence[0].applicability,'historical_only');
 const series=analyseWeightage([paper('S1',rows,{attemptId:'A',series:1}),paper('S2',rows,{attemptId:'A',series:2})]);
 assert.equal(series.papers.length,2);
});

test('normalized printed labels allocate a marked child once and count checked papers completely',()=>{
 const rows=[entry('1',12),entry('1 (A)',12,'Company Accounts')];
 const result=analyseWeightage([paper('A',rows,{structure:[
  {label:'1',marksHalf:12},{label:'1(a)',parent:'1',marksHalf:12},
 ]})]);
 assert.equal(result.total,12);
 assert.equal(result.complete,1);
 assert.equal(result.rows[0].name,'Company Accounts');
});

test('unavailable evidence and repeated or detached structure cannot certify a paper',()=>{
 const unavailable=paper('A',[entry('1',12)],{available:false});
 const duplicate=paper('B',[entry('1',12)],{structure:[{label:'1',marksHalf:12},{label:' 1 ',marksHalf:12}]});
 const detached=paper('C',[entry('1',12)],{structure:[{label:'1',marksHalf:12},{label:'2(a)',parent:'2',marksHalf:4}]});
 const result=analyseWeightage([unavailable,duplicate,detached]);
 assert.equal(result.total,24);
 assert.equal(result.complete,0);
 assert.deepEqual(result.rows[0].cells,[{marks:null,complete:false},{marks:12,complete:false},{marks:12,complete:false}]);
});

test('verified direct marks in an incomplete paper contribute once without claiming optional totals',()=>{
 const root=entry('3',28);
 const partial=paper('September',[root,{...root,id:'second-path'},entry('3(a)',14)],{reviewed:false,structure:[]});
 const result=analyseWeightage([partial]);
 assert.equal(result.total,28);
 assert.equal(result.rows[0].occurrences,1);
 assert.equal(result.rows[0].average,null);
 assert.equal(result.papers[0].compulsory,null);
 assert.equal(result.papers[0].attemptable,null);
});
