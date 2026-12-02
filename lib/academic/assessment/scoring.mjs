import { integer,validateTemplate } from "./templates.mjs";

export function validateManifest(manifest) {
  validateTemplate(manifest.template);
  const { items,choices=[] }=manifest;
  if (!manifest.id||!integer(manifest.revision,1)||!Array.isArray(items)||!items.length||!Array.isArray(choices)) {
    throw new Error("Invalid paper manifest");
  }
  const byKey=new Map();
  const questionPins=new Map();
  for (const item of items) {
    const pin=JSON.stringify([item.questionId,item.questionRevision]);
    const part=item.partPath??[];
    if (!Array.isArray(part)||part.length>32||part.some(key=>typeof key!=="string"||!key)) throw new Error("Invalid part path");
    const paths=questionPins.get(pin)??[];
    if (paths.some(other=>part.slice(0,Math.min(part.length,other.length))
      .every((key,index)=>key===other[index]))) throw new Error("Overlapping paper item marks");
    if (typeof item.key!=="string"||!item.key||byKey.has(item.key)||!item.questionId
      ||!integer(item.questionRevision,1)||!item.answerId||!integer(item.marksHalf,1)||!["objective","descriptive"].includes(item.kind)
      ||(item.negativeHalf!==undefined&&!integer(item.negativeHalf))
      ||(item.kind==="descriptive"&&item.negativeHalf>0)) throw new Error("Invalid or duplicate paper item");
    if (item.kind==="objective"&&(!Array.isArray(item.options)||item.options.length<2
      ||new Set(item.options).size!==item.options.length||item.options.some(option=>typeof option!=="string"||!option))) {
      throw new Error("Objective item requires distinct pinned options");
    }
    byKey.set(item.key,item);
    paths.push(part);
    questionPins.set(pin,paths);
  }
  const selectedGroups=new Set();
  const grouped=new Set();
  let availableHalf=0;
  for (const group of choices) {
    if (!group.id||selectedGroups.has(group.id)||!Array.isArray(group.itemKeys)||!integer(group.choose,1)
      ||group.choose>=group.itemKeys.length) throw new Error("Invalid choice group");
    selectedGroups.add(group.id);
    const marks=byKey.get(group.itemKeys[0])?.marksHalf;
    for (const key of group.itemKeys) {
      if (!byKey.has(key)||grouped.has(key)||byKey.get(key).marksHalf!==marks) {
        throw new Error("Choice alternatives must be unique and equally weighted");
      }
      grouped.add(key);
    }
    availableHalf+=marks*group.choose;
  }
  for (const item of items) if (!grouped.has(item.key)) availableHalf+=item.marksHalf;
  if (availableHalf!==manifest.template.marksHalf) throw new Error("Paper marks must reconcile");
  return {byKey,grouped,availableHalf};
}

export function inspectResponse(item,value) {
  if (value===null) return null;
  if (item.kind==="objective"&&item.options.includes(value)) return value;
  if (item.kind==="descriptive"&&typeof value==="string"&&value.length<=20_000) return value.trim()?value:null;
  throw new Error("Invalid response for pinned item");
}

export function selectedItems(manifest,selections) {
  const {grouped,byKey}=validateManifest(manifest);
  const keys=new Set(manifest.items.map(item=>item.key).filter(key=>!grouped.has(key)));
  const groups=new Map((manifest.choices??[]).map(group=>[group.id,group]));
  for (const [id,selection] of Object.entries(selections??{})) {
    const group=groups.get(id);
    if (!group||!Array.isArray(selection)||selection.length>group.choose||new Set(selection).size!==selection.length
      ||selection.some(key=>!group.itemKeys.includes(key))) throw new Error("Invalid internal choices");
    for (const key of selection) if (byKey.has(key)) keys.add(key);
  }
  return keys;
}

/** The grading caller supplies private keys tied to the manifest answer IDs. */
export function scoreFrozenPaper(manifest,{selections,responses,grading}) {
  const {availableHalf}=validateManifest(manifest);
  const keys=selectedItems(manifest,selections);
  let rawHalf=0;
  const lines=[];
  for (const item of manifest.items) {
    if (!keys.has(item.key)) continue;
    const value=inspectResponse(item,Object.hasOwn(responses,item.key)?responses[item.key].value:null);
    if (value===null) {
      lines.push({itemKey:item.key,outcome:"omitted",awardedHalf:0});
      continue;
    }
    const review=Object.hasOwn(grading,item.key)?grading[item.key]:null;
    if (review?.answerId!==item.answerId) throw new Error("Evaluation must use the pinned answer");
    let awardedHalf;
    if (item.kind==="objective") {
      if (!item.options.includes(review.correctOption)) throw new Error("Invalid grading key");
      awardedHalf=value===review.correctOption?item.marksHalf:-(item.negativeHalf??manifest.template.scoring.defaultWrongHalf);
    } else {
      if (!integer(review.awardedHalf)||review.awardedHalf>item.marksHalf) throw new Error("Invalid descriptive award");
      awardedHalf=review.awardedHalf;
    }
    rawHalf+=awardedHalf;
    lines.push({itemKey:item.key,outcome:"graded",awardedHalf});
  }
  return {rawHalf,awardedHalf:Math.max(0,rawHalf),availableHalf,lines};
}
