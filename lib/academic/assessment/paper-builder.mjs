import { TEST_TEMPLATES, validateTemplate } from "./templates.mjs";

export const builderKinds = ["quick","chapter","multi-chapter","half-syllabus","full-mock","custom"];
export const answeringModes = {
  digital:"Digital answering",
  handwritten:"Physical paper with answer upload",
  "self-assessment":"Physical paper with self-assessment",
};

export function builderConfig(raw) {
  const durationMinutes=Number(raw.duration), marksHalf=Number(raw.marks)*2, count=Number(raw.count);
  if(!builderKinds.includes(raw.kind)||!Object.hasOwn(answeringModes,raw.mode)
    ||!Number.isInteger(durationMinutes)||durationMinutes<1||durationMinutes>300
    ||!Number.isInteger(marksHalf)||marksHalf<1||marksHalf>400
    ||!Number.isInteger(count)||count<1||count>40) throw new Error("Choose a valid test type, duration, total and question count.");
  const evaluation=raw.mode==="digital"?"objective":raw.mode==="handwritten"?"reviewed-rubric":"self-assessed";
  return {kind:raw.kind,mode:raw.mode,evaluation,durationMinutes,marksHalf,count};
}

// Each connected family offers at most one question. Search all feasible
// count/half-mark combinations within the deliberately bounded candidate set.
export function choosePaper(candidates,edges,{count,marksHalf},chapters=[]) {
  const byId=new Map();
  for(const item of candidates) {
    if(!Number.isInteger(item.marksHalf)||item.marksHalf<=0)continue;
    const options=byId.get(item.id);
    if(!options)byId.set(item.id,[item]);
    else if(count==null&&!options.some(option=>option.chapter===item.chapter))options.push(item);
  }
  const parents=new Map([...byId.keys()].map(id=>[id,id]));
  function root(id) {
    while(parents.get(id)!==id)id=parents.get(id);
    return id;
  }
  for(const [a,b] of edges)if(parents.has(a)&&parents.has(b))parents.set(root(a),root(b));
  const families=new Map();
  for(const [id,options] of byId) {
    const key=root(id);
    if(!families.has(key))families.set(key,[]);
    families.get(key).push(...options);
  }
  const maxCount=count??Math.min(40,marksHalf,families.size);
  const states=Array.from({length:maxCount+1},()=>new Map());
  const chapterMasks=new Map(chapters.map((chapter,index)=>[chapter,1n<<BigInt(index)]));
  const sumBase=BigInt(marksHalf+1);
  const maskAll=(1n<<BigInt(chapters.length))-1n;
  if(chapters.length>maxCount)return [];
  const orderedFamilies=[...families.values()];
  const remainingMasks=Array(orderedFamilies.length+1).fill(0n);
  for(let index=orderedFamilies.length-1;index>=0;index--){
    remainingMasks[index]=orderedFamilies[index].reduce((mask,item)=>mask|(chapterMasks.get(item.chapter)??0n),remainingMasks[index+1]);
  }
  if(remainingMasks[0]!==maskAll)return [];
  const goal=BigInt(marksHalf)+maskAll*sumBase;
  let combinations=1;
  states[0].set(0n,null);
  let chosen;
  for(const [index,family] of orderedFamilies.entries()){
    const remaining=remainingMasks[index+1];
    for(let size=maxCount;size>0;size--){
      for(const [encoded,previous] of states[size-1])for(const item of family){
        const total=encoded%sumBase+BigInt(item.marksHalf);
        if(total>marksHalf)continue;
        const mask=encoded/sumBase|(chapterMasks.get(item.chapter)??0n);
        if((mask|remaining)!==maskAll)continue;
        const state=total+mask*sumBase;
        if(states[size].has(state))continue;
        if(++combinations>100_000)throw new Error("Narrow the filters to check an exact combination of marks and chapters.");
        states[size].set(state,{item,previous});
      }
    }
    if(remaining!==maskAll)for(const state of states){
      for(const key of state.keys())if((key/sumBase|remaining)!==maskAll)state.delete(key);
    }
    chosen=count==null?states.find(state=>state.has(goal))?.get(goal):states[count].get(goal);
    if(chosen)break;
  }
  const items=[];
  for(let pick=chosen;pick;pick=pick.previous)items.push(pick.item);
  return items.reverse();
}

export function paperTemplate(config) {
  const rules=TEST_TEMPLATES.find(rule=>rule.kind===config.kind);
  return validateTemplate({...rules,...config,selectionVersion:1});
}
