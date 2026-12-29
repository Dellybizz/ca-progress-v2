export const intermediateSubjectLabels:Record<string,string>={'Advanced Accounting':'Accounts','Corporate and Other Laws':'Law',
 'Taxation':'Tax','Cost and Management Accounting':'Cost','Auditing and Ethics':'Audit',
 'Financial Management and Strategic Management':'FM & SM'};
const intermediatePaperOrder = new Map(Object.keys(intermediateSubjectLabels).map((subject, index) => [subject, index]));

/** Group choices belong to the academic structure, not the current inventory. */
export function resourceGroups(level: string): string[] {
 return level === 'intermediate' || level === 'final' ? ['Group 1','Group 2'] : [];
}
export function normalizeResourceGroup(group: string): string {
 const normalized = group.trim().toLowerCase().replace(/^group\s*/,'');
 if (normalized === '1' || normalized === 'i') return 'Group 1';
 if (normalized === '2' || normalized === 'ii') return 'Group 2';
 return group;
}
export function academicResourceGroup(material: Pick<Material,'level'|'subject'|'group'>): string {
 if (material.level === 'foundation') return '';
 if (material.level === 'intermediate') {
  const index = intermediatePaperOrder.get(material.subject);
  if (index !== undefined) return index < 3 ? 'Group 1' : 'Group 2';
 }
 return normalizeResourceGroup(material.group);
}

function paperOrder(material: Material) {
 return material.level === 'intermediate'
  ? intermediatePaperOrder.get(material.subject) ?? intermediatePaperOrder.size
  : intermediatePaperOrder.size;
}
export type PdfLink={view:string;coverSource?:string;download:string|null;original:string|null;label?:string};
export type Material={id:string;title:string;subject:string;group:string;level:string;category:string;attempt:string;month:string;
 series:number|null;seriesLabel:string|null;chapters:string[];topics:string[];paper:PdfLink|null;answers:PdfLink[]};
export function safeSource(value:string|null) {
 if(!value)return null;
 const url=URL.parse(value);
 return url?.protocol==='https:'&&!url.username&&!url.password?url.href:null;
}
export function sortMonth(year:number,session:string){
 const month=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'].indexOf(session.trim().slice(0,3).toLowerCase())+1;
 return String(year)+'-'+String(month).padStart(2,'0');
}
export function paperRows(materials:Material[],links:{paper:string;answer:string}[]) {
 const byId=new Map(materials.map(row=>[row.id,row]));
 const attached=new Map<string,PdfLink[]>(), paired=new Set<string>();
 for(const link of links){
  const paper=byId.get(link.paper), answer=byId.get(link.answer);
  if(!paper||!answer||answer.category!=='answers'||paper.category==='answers'||paper.subject!==answer.subject||paper.attempt!==answer.attempt||
    (paper.series!==null&&answer.series!==null&&paper.series!==answer.series))continue;
  const answers=attached.get(paper.id)??[...paper.answers];
  for(const document of answer.answers)if(!answers.some(existing=>existing.view===document.view))answers.push(document);
  attached.set(paper.id,answers);
  paired.add(answer.id);
 }
 return materials.filter(row=>!paired.has(row.id)).map(row=>({...row,answers:attached.get(row.id)??row.answers}));
}
export function filterMaterials(materials:Material[],filters:Record<string,string>){
 const terms=(filters.q??'').toLowerCase().trim().split(/\s+/).filter(Boolean);
 return materials.filter(row=>
  (!filters.level||row.level===filters.level)&&(!filters.subject||row.subject===filters.subject)&&
  (!filters.group||row.group===filters.group)&&(!filters.attempt||row.attempt===filters.attempt)&&
  (!filters.category||filters.category===row.category||filters.category==='answers'&&row.answers.length>0)&&
  (!filters.series||String(row.series)===filters.series)&&
  (!filters.chapter||row.chapters.includes(filters.chapter))&&(!filters.topic||row.topics.includes(filters.topic))&&
  terms.every(term=>[row.title,row.subject,row.group,row.category,row.attempt,row.seriesLabel,...row.chapters,...row.topics].join(' ').toLowerCase().includes(term))
 ).sort((a,b)=>filters.sort==='title'?a.title.localeCompare(b.title):
  (filters.sort==='oldest'?a.month.localeCompare(b.month):b.month.localeCompare(a.month))||paperOrder(a)-paperOrder(b)||a.title.localeCompare(b.title)||a.id.localeCompare(b.id));
}

type RegisteredIdentity={id:string;identity:string;paperId:string;schemeId:string;attemptId:string|null;series:number|null;kind:string|null};
export function preparedAnswerLinks(documents:RegisteredIdentity[]){
 const papers=new Map(documents.filter(row=>row.kind==='question-paper').map(row=>[row.identity,row]));
 return documents.flatMap(answer=>{
  if(answer.kind!=='answer')return [];
  const match=/^prepared:([^:]+):ANS:(?:OFFICIAL|CP)(?::PART[1-9]\d*)?$/.exec(answer.identity);
  if(!match)return [];
  const paper=papers.get('prepared:'+match[1]+':QP');
  if(!paper||paper.paperId!==answer.paperId||paper.schemeId!==answer.schemeId||
    paper.attemptId!==answer.attemptId||paper.series!==answer.series)return [];
  return [{paper:paper.id,answer:answer.id}];
 });
}

