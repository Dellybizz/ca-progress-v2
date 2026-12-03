import { confirmedBoundaries } from "../ingestion/prepared.mjs";

const string = (value, max=400) => typeof value==="string" && Boolean(value.trim()) && value.length<=max;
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
  const labels=new Set();
  for(const item of items){
    if(!item||!string(item.label,100)||labels.has(item.label)||!Number.isInteger(item.page)||
      !boundaries.ranges.some(r=>r.role===(kind==="QP"?"questions":"answers")&&item.page>=r.from&&item.page<=r.to)) throw Error("Duplicate label or invalid academic page");
    labels.add(item.label);
    if(kind==="QP"){
      if(!string(item.chapterId)||!string(item.format)||!Number.isInteger(item.marksHalf)||item.marksHalf<1||
        !Array.isArray(item.parts)||!item.parts.length||item.parts.length>60||
        item.parts[0].label!==item.label)throw Error("Invalid question marks, chapter or hierarchy");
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
  return {...input,boundaries};
}

const normalized=text=>String(text??"").normalize("NFC").replace(/\s+/g," ").trim();
const flatten=blocks=>(blocks??[]).map(block=>normalized(block.text??block.latex??block.rows?.flat().join(" "))).filter(Boolean).join(" ");
function includesVerifiedContent(expected, actual){
 return ![...expected,...actual].some(block=>["image","diagram","formula","choice-marker"].includes(block.type))
   && flatten(expected)===flatten(actual)
   && JSON.stringify(expected.filter(block=>block.type==="table").map(block=>block.rows))
       ===JSON.stringify(actual.filter(block=>block.type==="table").map(block=>block.rows));
}
export function checkQuestion(item, extracted) {
 for(const [index,part] of item.parts.entries()) {
  const matches=extracted.filter(row=>row.label===part.label);
  const row=matches[0];
  const parent=item.parts.find(x=>x.key===part.parentKey);
  const blocks=row?.blocks.map((block,i)=>{
   if(i!==0||typeof block.text!=="string"||row.marksHalf===null)return block;
   return {...block,text:block.text.replace(/\s*\((\d+(?:\.5)?) marks?\)\s*$/i,(match,value)=>Number(value)*2===row.marksHalf?"":match)};
  });
  if(matches.length!==1||row.locator.page!==(part.page??item.page)||row.marksHalf!==(index===0?item.marksHalf:part.marksHalf??null)||
    (row.parent??null)!==(parent?.label??null)||row.scenarioId||part.scenario||part.choiceGroup||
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
