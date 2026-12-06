import { TEST_TEMPLATES } from "./templates.mjs";

const chapter=TEST_TEMPLATES.find(template=>template.kind==="chapter");
export const unifiedPracticePolicy=Object.freeze({
  version:1, chapterMarksHalf:chapter.marksHalf, chapterMinutes:chapter.durationMinutes,
  customMarksMin:5, customMarksMax:100, customMinutesMin:10, customMinutesMax:180, maxChapters:15,
});
const keys=new Set(["type","level","paper","chapters","marks","duration","requestId","acknowledged"]);
const nodeId=value=>typeof value==="string"&&/^[a-z0-9][a-z0-9.-]{0,159}$/i.test(value);
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

export function parseUnifiedPractice(raw) {
  if(!raw||typeof raw!=="object"||Array.isArray(raw)||Object.keys(raw).some(key=>!keys.has(key))||
    !["full","chapter","custom"].includes(raw.type)||!["foundation","intermediate","final"].includes(raw.level)||
    !nodeId(raw.paper)||typeof raw.requestId!=="string"||!uuid.test(raw.requestId)||raw.acknowledged!==true) {
    throw new Error("Select a level, subject and test type, and acknowledge the examination instructions.");
  }
  const chapters=raw.chapters===undefined?[]:raw.chapters;
  if(!Array.isArray(chapters)||!chapters.every(nodeId)||new Set(chapters).size!==chapters.length||
    (raw.type==="full"&&chapters.length!==0)||(raw.type==="chapter"&&chapters.length!==1)||
    (raw.type==="custom"&&(chapters.length<2||chapters.length>unifiedPracticePolicy.maxChapters))) {
    throw new Error("Select the required number of chapters within the chosen subject.");
  }
  const p=unifiedPracticePolicy;
  if(raw.type==="custom"){
    if(!Number.isInteger(raw.marks)||raw.marks<p.customMarksMin||raw.marks>p.customMarksMax||
      !Number.isInteger(raw.duration)||raw.duration<p.customMinutesMin||raw.duration>p.customMinutesMax) {
      throw new Error("Custom tests support 5–100 whole marks and 10–180 minutes.");
    }
  }else if(raw.marks!==undefined||raw.duration!==undefined){
    throw new Error("Marks and duration are set automatically for this test type.");
  }
  return {requestId:raw.requestId.toLowerCase(),type:raw.type,level:raw.level,paper:raw.paper,chapters:[...chapters].sort(),
    marksHalf:raw.type==="custom"?raw.marks*2:raw.type==="chapter"?p.chapterMarksHalf:null,
    durationMinutes:raw.type==="custom"?raw.duration:raw.type==="chapter"?p.chapterMinutes:null};
}
