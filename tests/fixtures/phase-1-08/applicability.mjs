import { example } from "../phase-1-06/questions.mjs";

export const baseRevision="intermediate.new-scheme.bos-2026-05.r1";
export const paperId="intermediate.new-scheme.p1";
export const past="intermediate.new-scheme:2025-09";
export const target="intermediate.new-scheme:2026-09";
export const later="intermediate.new-scheme:2027-01";
export const evidence="https://example.org/synthetic-review";
export const staff={id:"fixture-reviewer",capabilities:["academic.edit","academic.publish","academic.read"]};

export async function questionWithAnswer(bank,{input=example("practical"),answer="Original worked answer."}={}) {
  const pin=await bank.saveQuestion(staff,input);
  await bank.publishQuestion(staff,pin.id,pin.revision,"Fixture question checked");
  const answerId=await bank.saveAnswer(staff,pin.id,pin.revision,{origin:"ca-progress",blocks:[{type:"working-note",text:answer}],
    rubric:input.parts.filter(part=>!input.parts.some(child=>child.parentKey===part.key)).map(part=>({partKey:part.key,criterion:"Verified fixture working",marksHalf:part.marksHalf}))});
  await bank.publishAnswer(staff,answerId,"Fixture answer checked");
  return {...pin,answerId};
}
