import { TEST_TEMPLATES } from "../../../lib/academic/assessment/templates.mjs";

const templates=Object.fromEntries(TEST_TEMPLATES.map(template=>[template.kind,template]));

export const paper={
  id:"frozen-paper",revision:2,frozen:true,
  template:{...templates.quick,marksHalf:10,durationMinutes:1,
    scoring:{defaultWrongHalf:2,floorHalf:0}},
  items:[
    {key:"one",questionId:"q1",questionRevision:5,answerId:"a1",marksHalf:4,kind:"objective",options:["A","B"]},
    {key:"two",questionId:"q2",questionRevision:2,answerId:"a2",marksHalf:6,kind:"descriptive"},
    {key:"three",questionId:"q3",questionRevision:1,answerId:"a3",marksHalf:6,kind:"descriptive"},
  ],
  choices:[{id:"choice",choose:1,itemKeys:["two","three"]}],
};

export const startedAt=2_000;
export const learner={userId:"learner",deviceSession:"server-session-a",activeStrictTest:false};
export const practiceItems=[
  {key:"first",questionId:"q1",revision:5,kind:"objective"},
  {key:"second",questionId:"q2",revision:2,kind:"descriptive"},
];
