export type Evidence={id:string;questionId:string;revision:number;label:string;page:number|null;sourceUrl?:string;marks:number|null;chapter:string;
 topics:string[];applicability:string|null};
export type Paper={id:string;label:string;month:string;attemptId:string;series:number|null;href:string|null;pageLinks?:boolean;reviewed:boolean;
 choiceMarks?:{offered:number;attemptable:number;compulsory:number}|null;offeredByRoot?:Record<string,number>;
 entries:Evidence[];expected?:boolean;available?:boolean;attemptable:number|null;
 /** Reviewed source structure, indexed by printed label. */
 structure:{label:string;parent?:string|null;marksHalf:number|null;blocks?:{type:string}[]}[]};
export type Cell={marks:number|null;complete:boolean};
export type WeightageRow={name:string;total:number;average:number|null;share:number|null;appearances:number;
 occurrences:number;minimum:number|null;maximum:number|null;cells:Cell[];evidence:Evidence[]};

function paperEvidence(paper:Paper){
 const normalized=(label:string)=>label.replace(/\s+/g,'').toLowerCase();
 const structure=new Map(paper.structure.map(part=>[normalized(part.label),part]));
 const repeatedStructure=structure.size!==paper.structure.length;
 const unique=new Map<string,Evidence>();
 const disputed=new Set<string>();
 for(const entry of paper.available===false?[]:paper.entries){
  const key=normalized(entry.label);
  if(disputed.has(key))continue;
  const prior=unique.get(key);
  if(prior&&JSON.stringify([prior.marks,prior.chapter,prior.topics])!==JSON.stringify([entry.marks,entry.chapter,entry.topics])){
   unique.delete(key);disputed.add(key);continue;
  }
  if(!prior)unique.set(key,entry);
 }
 const valid=(row:Evidence|undefined):row is Evidence=>Boolean(row&&row.marks!==null&&Number.isSafeInteger(row.marks)&&row.marks>=0);
 const children=new Map<string,Paper["structure"]>();
 for(const part of structure.values()){
  if(!part.parent||!structure.has(normalized(part.parent)))continue;
  const parent=normalized(part.parent);
  children.set(parent,[...(children.get(parent)??[]),part]);
 }
 const visited=new Set<string>();
 function visit(part:Paper["structure"][number]):Evidence[]{
  const key=normalized(part.label);
  visited.add(key);
  const own=unique.get(key);
  const descendants=(children.get(key)??[]).flatMap(visit);
  if(!valid(own))return descendants;
  if(descendants.length&&descendants.reduce((n,row)=>n+(row.marks??0),0)===own.marks)return descendants;
  if(!descendants.length)return [own];
  const crossChapter=descendants.some(row=>row.chapter!==own.chapter);
  const topics=[...new Set([...own.topics,...descendants.flatMap(row=>row.topics)])];
  return [{...own,chapter:crossChapter?'':own.chapter,topics}];
 }
 const roots=[...structure.values()].filter(part=>!part.parent);
 const knownStructure=roots.length>0;
 const rows=knownStructure?[
  ...roots.flatMap(visit),
  ...[...unique.values()].filter(row=>valid(row)&&!structure.has(normalized(row.label))&&
    ![...unique].some(([key,other])=>valid(other)&&normalized(row.label).startsWith(key+'('))),
 ]:[...unique.values()].filter(row=>valid(row)&&
   ![...unique].some(([key,other])=>valid(other)&&normalized(row.label).startsWith(key+'(')));
 const covered=roots.every(part=>part.marksHalf!==null&&visit(part).reduce((sum,row)=>sum+(row.marks??0),0)===part.marksHalf);
 const includedLabels=new Set(rows.map(row=>row.label));
 const complete=paper.available!==false&&paper.reviewed&&knownStructure&&covered&&
  !repeatedStructure&&visited.size===structure.size&&disputed.size===0&&rows.length>0&&
  rows.every(row=>structure.has(normalized(row.label)))&&Object.keys(paper.offeredByRoot??{}).every(label=>includedLabels.has(label));
 const hasChoices=paper.structure.some(part=>part.blocks?.some(block=>block.type==='choice-marker'));
 const reportRows=complete&&paper.choiceMarks?rows.map(row=>{
  const offered=paper.offeredByRoot?.[row.label];
  return offered===undefined?row:{...row,marks:offered,chapter:'',topics:[]};
 }):rows;
 return {...paper,rows:reportRows,complete,
  attemptable:complete&&paper.choiceMarks?paper.choiceMarks.attemptable:paper.attemptable,
  offered:complete?(paper.choiceMarks?.offered??rows.reduce((sum,row)=>sum+(row.marks??0),0)):null,
  compulsory:complete?(paper.choiceMarks?.compulsory??(!hasChoices&&paper.attemptable===rows.reduce((sum,row)=>sum+(row.marks??0),0)?paper.attemptable:null)):null};
}

export function analyseWeightage(input:Paper[],chapter=''){
 const canonical=new Map<string,ReturnType<typeof paperEvidence>>();
 for(const original of input){
  const paper=paperEvidence(original);
  const key=JSON.stringify([paper.attemptId,paper.series]);
  const prior=canonical.get(key);
  const rank=(row:typeof paper)=>[Number(row.complete),Number(row.available),row.rows.length];
  if(!prior||rank(paper).some((value,index)=>value>rank(prior)[index]&&rank(paper).slice(0,index).every((v,i)=>v===rank(prior)[i])))canonical.set(key,paper);
  if(prior?.expected&&canonical.get(key))canonical.get(key)!.expected=true;
 }
 const papers=[...canonical.values()].sort((a,b)=>a.month.localeCompare(b.month)||Number(a.series)-Number(b.series)||a.id.localeCompare(b.id));
 const complete=papers.filter(p=>p.complete);
 const names=(entry:Evidence)=>chapter?entry.topics.length===1?entry.topics[0]:entry.topics.length?'Mixed / unallocated topic':'Unallocated topic':
  entry.chapter||'Mixed / unallocated chapter';
 const eligible=(entry:Evidence)=>!chapter||entry.chapter===chapter;
 const all=papers.flatMap(paper=>paper.rows.filter(eligible));
 const totals=all.reduce((n,row)=>n+(row.marks??0),0);
 const rows=[...new Set(all.map(names))].map((name):WeightageRow=>{
  const evidence=all.filter(row=>names(row)===name);
  const cells=papers.map(p=>{
   const found=p.rows.filter(row=>eligible(row)&&names(row)===name);
   return {marks:found.length||p.complete?found.reduce((sum,row)=>sum+(row.marks??0),0):null,complete:p.complete};
  });
  const total=evidence.reduce((sum,row)=>sum+(row.marks??0),0);
  const observed=cells.filter(c=>c.complete).map(c=>c.marks??0);
  return {name,total,share:totals?100*total/totals:null,average:observed.length?observed.reduce((a,b)=>a+b,0)/observed.length:null,
   appearances:cells.filter(c=>(c.marks??0)>0).length,occurrences:evidence.length,
   minimum:observed.length?Math.min(...observed):null,maximum:observed.length?Math.max(...observed):null,cells,evidence};
 }).sort((a,b)=>b.total-a.total||a.name.localeCompare(b.name));
 return {papers,rows,total:totals,expected:papers.filter(p=>p.expected).length,available:papers.filter(p=>p.available).length,
  complete:complete.length,analysed:papers.filter(p=>p.rows.length>0).length};
}
