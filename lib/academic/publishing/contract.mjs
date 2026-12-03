import { paperMarks } from "./paper-marks.mjs";
import { hierarchy } from "../question-bank/content.mjs";
import { confirmedBoundaries } from "../ingestion/prepared.mjs";

const string = (value, max=400) => typeof value==="string" && Boolean(value.trim()) && value.length<=max;
export const relationshipKinds=["exact_repeat","reworded_repeat","numeric_variant","structural_variant","concept_related"];
const mapOrigin = {historical:"PYQ", academic:"RTP MTP SM CSB SU", independent:"CPQ"};
export function validateSubmission(input, document, file) {
  if(!input||input.version!==1||!string(input.identityKey)||input.identityKey!==document.identity_key||
    !document.identity_key.startsWith("prepared:")||file.role!=="original"||file.id!==document.current_original_id||
    !string(input.sha256,64)||input.sha256!==file.sha256||document.rights_state!=="authorized"||
    !string(input.reviewEvidence,2048)||!string(document.rights_evidence,2048)) throw Error("Manifest identity, version, rights or review evidence is invalid");
  const [,family,kind,origin] = document.identity_key.split(":");
  const source = family.split("-").find(segment=>["PYQ","RTP","MTP","SM","CSB","SU","CPQ"].includes(segment));
  if(!mapOrigin[input.provenance]?.split(" ").includes(source)||origin==="AI-DRAFT") throw Error("Invalid academic provenance");
  if(input.provenance==="historical"&&!document.official_url)throw Error("Historical papers require a verified source reference");
  const boundaries=confirmedBoundaries(input.boundaries,document.document_kind,file.page_count);
  const items=input.items;
  if(!Array.isArray(items)||!items.length||items.length>120)throw Error("Manifest requires 1 to 120 top-level questions or answer matches");
  const scenarios=input.scenarios??[];
  if(!Array.isArray(scenarios)||scenarios.length>60||scenarios.some(scene=>
    !/^[a-z0-9_-]{1,40}$/i.test(scene?.key??"")||!string(scene.heading)||!Array.isArray(scene.blocks)||!scene.blocks.length||
    !Number.isInteger(scene.page)||!boundaries.ranges.some(range=>range.role==="questions"&&scene.page>=range.from&&scene.page<=range.to))||
    new Set(scenarios.map(scene=>scene.key)).size!==scenarios.length||(kind!=="QP"&&scenarios.length))throw Error("Invalid shared scenarios");
  if(input.paper!==undefined){
    const paper=input.paper;
    if(kind!=="QP"||!paper||!Number.isInteger(paper.durationMinutes)||paper.durationMinutes<1||paper.durationMinutes>600||
      !Number.isInteger(paper.offeredMarksHalf)||!Number.isInteger(paper.attemptableMarksHalf)||
      paper.attemptableMarksHalf<1||paper.offeredMarksHalf<paper.attemptableMarksHalf||
      !Array.isArray(paper.instructions)||!paper.instructions.length||!Array.isArray(paper.sections)||
      !Array.isArray(paper.questionOrder)||JSON.stringify(paper.questionOrder)!==JSON.stringify(items.map(item=>item?.label))||
      paper.sections.some(section=>!string(section?.heading)||!Number.isInteger(section.page)||
        !boundaries.extraction.includes(section.page)))throw Error("Invalid original paper instructions, structure or marks");

  }
  const labels=new Set();
  for(const item of items){
    if(!item||!string(item.label,100)||labels.has(item.label)||!Number.isInteger(item.page)||
      !boundaries.ranges.some(r=>r.role===(kind==="QP"?"questions":"answers")&&item.page>=r.from&&item.page<=r.to)) throw Error("Duplicate label or invalid academic page");
    const applicability=item.applicability??[];
    if(!Array.isArray(applicability)||applicability.length>25||
      new Set(applicability.map(entry=>entry?.attemptId)).size!==applicability.length||
      applicability.some(entry=>!string(entry?.attemptId,120)||!Number.isInteger(entry.syllabusGeneration)||entry.syllabusGeneration<1||
        !["applicable","amendment_required","historical_only","pending","outside_syllabus"].includes(entry.status)||
        !string(entry.notes,2048)||!string(entry.evidenceUrl,2048)||
        !/^https:\/\//i.test(entry.evidenceUrl)))throw Error("Invalid target-attempt applicability evidence");
    labels.add(item.label);
    if(kind==="QP"){
      if(!string(item.chapterId)||!string(item.format)||!Number.isInteger(item.marksHalf)||item.marksHalf<1||
        !Array.isArray(item.parts)||!item.parts.length||item.parts.length>60||
        item.parts[0].label!==item.label)throw Error("Invalid question marks, chapter or hierarchy");
      const relationships=item.relationships??[];
      if(!Array.isArray(relationships)||relationships.length>25||relationships.some(relation=>
        !string(relation?.id,100)||!Number.isInteger(relation.revision)||relation.revision<1||
        !Number.isInteger(relation.ruleRevision)||relation.ruleRevision<1||
        !relationshipKinds.includes(relation.kind)||!string(relation.evidence,2048)))throw Error("Invalid academic relationships");
      const assessment=item.assessment;
      if(assessment!==undefined&&(!assessment||!string(assessment.attemptId,120)||
        !Number.isInteger(assessment.ruleRevision)||assessment.ruleRevision<1||!string(assessment.evidence,2048)||
        !["easy","medium","hard"].includes(assessment.difficulty?.category)||
        !["standard","important","hot","very-high"].includes(assessment.priority?.category)||
        !["conceptComplexity","reasoning","solvingSteps","solvingTime","traps"].every(key=>
          Number.isFinite(assessment.difficulty.factors?.[key])&&assessment.difficulty.factors[key]>=0&&assessment.difficulty.factors[key]<=100)||
        !["syllabusImportance","amendmentRelevance"].every(key=>
          Number.isFinite(assessment.priority[key])&&assessment.priority[key]>=0&&assessment.priority[key]<=100)))throw Error("Invalid external academic assessment");
      hierarchy({...item,parts:item.parts.map(part=>{
        if(part?.scenario!==undefined)throw Error("Use a submission-local scenarioKey");
        if(part?.scenarioKey!==undefined&&!scenarios.some(scene=>scene.key===part.scenarioKey))throw Error("Unknown shared scenario key");
        return {...part,...(part?.scenarioKey?{scenario:{id:part.scenarioKey,revision:1}}:{})};
      })});
      for(const [index,part] of item.parts.entries()){
        if(!part||!string(part.label,100)||!string(part.key,100)||!Array.isArray(part.blocks)||
          (index>0&&labels.has(part.label)))throw Error("Invalid or duplicate printed subpart");
        if(index>0)labels.add(part.label);
      }
    }else if(!Array.isArray(item.blocks)||!item.blocks.length||
      !["complete","partial"].includes(item.coverage)||
      (item.questionSha256!==undefined&&(typeof item.questionSha256!=="string"||!/^[a-f0-9]{64}$/.test(item.questionSha256)))||
      !Array.isArray(item.labels)||!item.labels.length||item.labels[0]!==item.label||
      item.labels.some(label=>!string(label,100))||new Set(item.labels).size!==item.labels.length||
      (item.keys!==undefined&&(!Array.isArray(item.keys)||item.keys.length>60||
        item.keys.some(key=>!string(key?.partKey,100)||!string(key?.optionKey,100))||
        new Set(item.keys.map(key=>key.partKey)).size!==item.keys.length)))throw Error("Invalid answer matching data");
  }
  if(input.paper){
    const choices=input.paper.choices;
    if(Array.isArray(choices))for(const [index,choice] of choices.entries()){
      const instruction=input.paper.instructions[choice?.instructionIndex];
      if(!Number.isSafeInteger(choice?.instructionIndex)||choice.instructionIndex<0||!string(instruction?.text,16000)){
        throw Error(`Paper choice group ${index+1} requires a reference to its printed selection instruction`);
      }
    }
    const totals=paperMarks(items,input.paper.choices);
    if(!totals||totals.attemptable!==input.paper.attemptableMarksHalf||totals.offered!==input.paper.offeredMarksHalf)
      throw Error("Original paper offered marks or maximum attemptable marks do not reconcile");
  }
  return {...input,boundaries};
}

const normalized=text=>String(text??"").normalize("NFC").replace(/\s+/g," ").trim();
const flatten=blocks=>(blocks??[]).map(block=>normalized((block.type==="formula"?block.sourceText:undefined)??block.text??block.latex??block.rows?.flat().join(" "))).filter(Boolean).join(" ");
function includesVerifiedContent(expected, actual){
 return ![...expected,...actual].some(block=>["image","diagram","choice-marker"].includes(block.type))
   && expected.every(block=>block.type!=="formula"||string(block.sourceText,16000))
   && flatten(expected)===flatten(actual)
   && JSON.stringify(expected.filter(block=>block.type==="table").map(block=>block.rows))
       ===JSON.stringify(actual.filter(block=>block.type==="table").map(block=>block.rows));
}
export function checkPaper(paper, native) {
 const sections=native.sections.map(section=>[normalized(section.text),section.locator.page]);
 const supplied=paper.sections.map(section=>[normalized(section.heading),section.page]);
 const order=native.questions.filter(question=>question.parent===null).map(question=>question.label);
 if(!includesVerifiedContent(paper.instructions,native.instructions)||
    JSON.stringify(supplied)!==JSON.stringify(sections)||
    JSON.stringify(paper.questionOrder)!==JSON.stringify(order)){
   throw Error("PDF and manifest disagree on examination instructions, sections or question order");
 }
}

export function checkScenario(scene, extracted) {
 const candidates=extracted.filter(row=>row.locator.page===scene.page&&normalized(row.heading)===normalized(scene.heading));
 if(candidates.length!==1||!includesVerifiedContent(scene.blocks,candidates[0].blocks))throw Error("PDF and manifest disagree at scenario "+scene.key);
 return candidates[0].id;
}

export function checkChoiceBoundaries(item, extracted) {
 const groups=new Map();
 for(const part of item.parts){
  if(!part.choiceGroup)continue;
  const key=JSON.stringify([part.parentKey,part.choiceGroup]);
  const members=groups.get(key)??[];
  members.push(part);
  groups.set(key,members);
 }
 const markers=new Set();
 for(const members of groups.values()){
  if(members.length<2)throw Error("Internal choice requires at least two alternatives");
  const siblings=item.parts.filter(part=>part.parentKey===members[0].parentKey);
  for(let index=0;index<members.length-1;index++){
   const previous=members[index],next=members[index+1];
   const left=extracted.find(row=>row.label===previous.label);
   const right=extracted.find(row=>row.label===next.label);
   if(siblings[siblings.indexOf(previous)+1]!==next||!left||!right||left.ordinal>=right.ordinal||
      left.blocks.filter(block=>block.type==="choice-marker").length!==1||
      left.blocks.at(-1)?.type!=="choice-marker"){
    throw Error("Cannot verify a printed OR between "+previous.label+" and "+next.label);
   }
   markers.add(previous.label);
  }
 }
 return markers;
}

export function checkQuestion(item, extracted, scenarios=new Map()) {
 const markers=checkChoiceBoundaries(item,extracted);
 const effective=new Map();
 for(const [index,part] of item.parts.entries()) {
  const matches=extracted.filter(row=>row.label===part.label);
  const row=matches[0];
  const parent=item.parts.find(x=>x.key===part.parentKey);
  const scenario=part.scenarioKey??effective.get(part.parentKey);
  effective.set(part.key,scenario);
  const blocks=(markers.has(part.label)?row?.blocks.slice(0,-1):row?.blocks)?.map((block,i)=>{
   if(i!==0||typeof block.text!=="string"||row.marksHalf===null)return block;
   return {...block,text:block.text.replace(/\s*\((\d+(?:\.5)?) marks?\)\s*$/i,(match,value)=>Number(value)*2===row.marksHalf?"":match)};
  });
  if(matches.length!==1||row.locator.page!==(part.page??item.page)||row.marksHalf!==(index===0?item.marksHalf:part.marksHalf??null)||
    (row.parent??null)!==(parent?.label??null)||(row.scenarioId??null)!==(scenarios.get(scenario)??null)||
    !includesVerifiedContent(part.blocks,blocks)||
    JSON.stringify((part.options??[]).map(o=>[o.label,flatten(o.blocks)]))!==JSON.stringify((row.options??[]).map(o=>[o.label,flatten(o.blocks)]))) {
    throw Error("PDF and manifest disagree or require a specialist review at question "+part.label);
  }
 }
}
export function checkAnswer(item,extracted) {
 const matches=item.labels.map(label=>extracted.filter(row=>row.label===label));
 if(matches.some(rows=>rows.length!==1)||matches[0][0].locator.page!==item.page||
   !includesVerifiedContent(item.blocks,matches.flatMap(rows=>rows[0].blocks)))throw Error("PDF and manifest answer text or page disagree");
}
