import assert from 'node:assert/strict';
import test from 'node:test';
import {paperMarks} from '../lib/academic/publishing/paper-marks.mjs';
import {analyseWeightage} from '../lib/resources/weightage-metrics.ts';

const item={marksHalf:18,parts:[
 {key:'root',marksHalf:18},
 {key:'compulsory',parentKey:'root',marksHalf:6},
 {key:'a',parentKey:'root',choiceGroup:'one',marksHalf:12},
 {key:'b',parentKey:'root',choiceGroup:'one',marksHalf:12},
 {key:'required-in-a',parentKey:'a',marksHalf:4},
 {key:'a1',parentKey:'a',choiceGroup:'nested',marksHalf:8},
 {key:'a2',parentKey:'a',choiceGroup:'nested',marksHalf:8},
]};
test('nested one-of choices preserve offered, compulsory and attemptable denominators',()=>{
 assert.deepEqual(paperMarks([item]),{offered:38,compulsory:6,attemptable:18});
 assert.equal(paperMarks([{...item,parts:item.parts.map(part=>part.key==='a2'?{...part,marksHalf:null}:part)}]),null);
 assert.equal(paperMarks([{...item,parts:item.parts.map(part=>part.key==='b'?{...part,marksHalf:14}:part)}]),null);
});

test('paper-level choose-two takes the greatest two marks and keeps nested compulsory marks conditional',()=>{
 const fixed=(label,marksHalf)=>({label,marksHalf,parts:[{key:'root',marksHalf}]});
 const questions=[{...item,label:'1'},fixed('2',10),fixed('3',12),fixed('4',4)];
 const choices=[{labels:['1','2','3'],choose:2}];
 assert.deepEqual(paperMarks(questions,choices),{offered:64,compulsory:4,attemptable:34});
 assert.throws(()=>paperMarks(questions,[{labels:['1','3'],choose:2}]),/selection count/);
 assert.throws(()=>paperMarks(questions,[{labels:['1','5'],choose:1}]),/unknown question label/);
 assert.throws(()=>paperMarks(questions,[...choices,{labels:['3','4'],choose:1}]),/repeats question 3/);
});

test('verified option marks are offered once and unavailable allocation remains explicit',()=>{
 const paper={id:'paper',label:'Fixture',month:'2026-01',attemptId:'attempt',series:null,href:null,reviewed:true,available:true,
  attemptable:null,structure:[{label:'1',marksHalf:18}],choiceMarks:paperMarks([item]),offeredByRoot:{1:38},
  entries:[{id:'o',questionId:'q',revision:1,label:'1',page:1,marks:18,chapter:'Parent chapter',topics:[],applicability:null}]};
 const report=analyseWeightage([paper,{...paper,id:'duplicate'}]);
 assert.equal(report.total,38);
 assert.equal(report.complete,1);
 assert.equal(report.papers[0].compulsory,6);
 assert.equal(report.papers[0].attemptable,18);
 assert.equal(report.rows[0].name,'Mixed / unallocated chapter');
 const incomplete=analyseWeightage([{...paper,entries:[]}]);
 assert.equal(incomplete.papers[0].offered,null);
 assert.equal(incomplete.papers[0].compulsory,null);
});
