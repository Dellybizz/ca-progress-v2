import test from "node:test";
import assert from "node:assert/strict";
import {validateDirectQuestions} from "../lib/academic/question-bank/direct-submission.mjs";
const attemptId="intermediate.new-scheme:2026-09";
const chapterId="intermediate.new-scheme.p1.c1";
const input=()=>({schemaVersion:3,paper:{paperId:"intermediate.new-scheme.p1",attemptId,sourceType:"PYQ",paperRules:{attemptableMarks:100}},section:{part:1,type:"mcq"},questions:[{id:"example-v3",expectedRevision:0,title:"Example",taxonomyRevisionId:"taxonomy",chapterId,format:"mcq",marksHalf:4,source:{type:"PYQ",attemptId,originalNumber:"Part I Q1",referenceUrl:"https://www.icai.org/",page:1,marksHalf:4},parts:[{key:"root",label:"1",format:"mcq",marksHalf:4,blocks:[{type:"paragraph",text:"Question"}],options:[{key:"A",label:"A",blocks:[{type:"paragraph",text:"A"}]},{key:"B",label:"B",blocks:[{type:"paragraph",text:"B"}]}]}],assessment:{part:1,questionNumber:1,subquestionNumber:null,chapterId,marks:2,originalPages:[1],difficultyScore:30,estimatedMinutes:3,timeLengthinessScore:10,attemptId,sourceType:"PYQ",officialAnswerOptionKey:"A"}}]});
test("v3 retains complete metadata with strict rich validation",()=>assert.equal(validateDirectQuestions(input())[0].assessment.officialAnswerOptionKey,"A"));
test("v3 rejects inconsistent scores and answer keys",()=>{const x=input();x.questions[0].assessment.difficultyScore=101;assert.throws(()=>validateDirectQuestions(x));const y=input();y.questions[0].assessment.officialAnswerOptionKey="Z";assert.throws(()=>validateDirectQuestions(y));});
