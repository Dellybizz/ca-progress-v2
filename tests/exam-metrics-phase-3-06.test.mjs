import assert from 'node:assert/strict';
import {test} from 'node:test';
import {summarizeExams} from '../lib/tests/exam-metrics.mjs';

function attempt(change={}){
 return {id:'retake',number:2,level:'intermediate',format:'mock',mode:'digital',difficulty:'medium',maximum:20,score:12,
  objective:{maximum:10,awarded:8},written:{maximum:10,awarded:4},submittedAt:300,startedAt:100,deadline:400,lines:[],...change};
}

test('only independently scored comparable papers enter trends, including true zero scores',()=>{
 const report=summarizeExams([attempt(),attempt(),attempt({id:'pending',score:null}),attempt({id:'first',number:1,score:0}),
  attempt({id:'different',format:'chapter',maximum:10,score:8}),attempt({id:'active',submittedAt:null})]);
 assert.equal(report.evaluated,3);
 assert.equal(report.first,1);
 assert.equal(report.retakes,3);
 assert.equal(report.cohorts.length,2);
 assert.equal(report.cohorts[0].average,30);
 assert.equal(report.cohorts[0].improvement,60);
 assert.equal(report.elapsed,800);
});

test('partial evidence separates omissions, pending and self-marks; corrections are revision specific',()=>{
 const line={questionId:'q',questionRevision:2,subject:'Accounts',chapter:'Depreciation',maximum:10,awarded:4,attempted:true,method:'faculty'};
 const report=summarizeExams([attempt({lines:[{...line,awarded:10},{...line,questionId:'pending',awarded:null,method:'pending'}]}),
  attempt({id:'earlier',lines:[line,{...line,questionRevision:1},{...line,questionId:'self',method:'self'},
   {...line,questionId:'omitted',attempted:false,awarded:0,method:'omitted'}]})]);
 assert.equal(report.chapters[0].maximum,40);
 assert.equal(report.chapters[0].lost,12);
 assert.equal(report.unattempted,10);
 assert.equal(report.mistakes.length,1);
 assert.equal(report.mistakes[0].revision,1);
});
