import 'server-only';
import {getD1RuntimeDatabase as database} from '@/lib/data/d1/client';
import {optionalUser} from '@/lib/auth/server';
import {noOpenStrictTestSql} from '@/lib/academic/assessment/answer-embargo.mjs';
import {examIntelligence} from '@/lib/tests/centre-intelligence';
import {listCuratedResources} from './curated-service';
import {vettedOriginalPdf} from './official-original.mjs';
import {paperRows, preparedAnswerLinks, safeSource, sortMonth, type Material, type PdfLink} from './material-rows';

const published = `s.stage='published' AND (d.rights_state='link-only' AND d.official_url IS NOT NULL
 OR d.rights_state='authorized' AND f.document_id=d.id AND f.original_filename IS NOT NULL
 AND (f.role='original' OR f.role='edition' AND s.adaptation_allowed=1))`;
const scope = `FROM cp_source_documents d JOIN cp_document_repository_state s ON s.document_id=d.id
 LEFT JOIN cp_document_files f ON f.id=s.approved_file_id`;
type Registered = {id:string;identity:string;paperId:string;schemeId:string;attemptId:string|null;title:string;paperLabel:string;subject:string;groupLabel:string|null;level:string;category:string;
 kind:string|null;attempt:string|null;month:string|null;series:number|null;seriesLabel:string|null;chapters:string;topics:string;
 official:string|null;rights:string;filename:string|null;generation:number;legacyId:string|null};
const categories:Record<string,string>={PYQ:'pyq',RTP:'rtp',MTP:'mtp',SA:'answers',SM:'study',SU:'amendments'};

export async function academicDocument(id:string) {
 if(!/^[a-z0-9_.:-]{1,140}$/i.test(id))return null;
 return database().prepare(`SELECT d.id,d.original_designation AS title,CASE WHEN d.source_type='SA' THEN 'answer' ELSE d.document_kind END AS kind,d.official_url AS official,
  d.rights_state AS rights,f.original_filename AS filename,s.generation ${scope} WHERE d.id=? AND ${published}`)
  .bind(id).first<Pick<Registered,'id'|'title'|'kind'|'official'|'rights'|'filename'|'generation'>>();
}

export async function academicAnswerAccess() {
 const user=await optionalUser();
 return !user||Boolean(await database().prepare('SELECT 1 WHERE '+noOpenStrictTestSql).bind(user.id).first());
}

export function protectedDocument(kind:string|null) {
 return kind==='answer'||kind==='combined';
}

function pdf(id:string,repository:boolean,kind='paper',original?:string|null,viewOnly=false):PdfLink{
 const key=encodeURIComponent(id);
 const query=new URLSearchParams(repository?{repository:'1'}:kind==='answer'?{kind}:{});
 const api='/api/curated-resources/'+key+'/'+kind;
 return {view:'/resources/library/'+key+(query.size?'?'+query:''),
  download:viewOnly?null:api+(repository?'?repository=1&download=1':'?download=1'),original:original||null};
}

export async function academicCatalogue(){
 const db=database();
 const [registered,relations,legacy,originals,access]=await Promise.all([
  db.prepare(`SELECT d.id,d.identity_key AS identity,d.paper_node_id AS paperId,d.scheme_node_id AS schemeId,d.attempt_id AS attemptId,
   d.original_designation AS title,d.original_paper_label AS paperLabel,p.label AS subject,
   g.label AS groupLabel,substr(d.scheme_node_id,1,instr(d.scheme_node_id,'.')-1) AS level,d.source_type AS category,
   d.document_kind AS kind, a.label AS attempt,coalesce(a.attempt_key,substr(d.publication_date,1,7)) AS month,
   d.series_number AS series,d.original_series_designation AS seriesLabel,d.official_url AS official,d.rights_state AS rights,
   d.curated_resource_id AS legacyId,
   coalesce((SELECT json_group_array(DISTINCT q.chapter) FROM cp_document_files src
     JOIN cp_question_occurrences o ON o.original_file_id=src.id AND o.verification_state='verified'
     JOIN question_versions q ON (q.question_id,q.revision)=(o.question_id,o.question_revision) AND q.state='published'
     WHERE src.document_id=d.id),'[]') AS chapters,
   coalesce((SELECT json_group_array(DISTINCT n.label) FROM cp_document_files src
     JOIN cp_question_occurrences o ON o.original_file_id=src.id AND o.verification_state='verified'
     JOIN question_versions q ON (q.question_id,q.revision)=(o.question_id,o.question_revision) AND q.state='published'
     JOIN cp_question_academic_links l ON (l.question_id,l.question_revision)=(o.question_id,o.question_revision) AND l.relation='topic'
     JOIN cp_taxonomy_memberships n ON (n.revision_id,n.node_id)=(l.taxonomy_revision_id,l.node_id)
     WHERE src.document_id=d.id),'[]') AS topics
   ${scope} JOIN cp_taxonomy_memberships p ON (p.revision_id,p.node_id)=(d.taxonomy_revision_id,d.paper_node_id)
   LEFT JOIN cp_taxonomy_memberships g ON (g.revision_id,g.node_id)=(p.revision_id,p.parent_id)
   LEFT JOIN cp_attempt_keys a ON a.id=d.attempt_id WHERE ${published}`).all<Registered>(),
  db.prepare("SELECT source_id AS answer,target_id AS paper FROM cp_document_relationships WHERE relationship='suggested_answer_to'").all<{answer:string;paper:string}>(),
  listCuratedResources(),
  db.prepare(`SELECT curated_resource_id AS id,min(official_url) AS url FROM cp_source_documents
    WHERE curated_resource_id IS NOT NULL AND document_kind='question-paper' AND rights_state IN ('link-only','authorized')
    AND official_url IS NOT NULL GROUP BY curated_resource_id HAVING COUNT(*)=1`).all<{id:string;url:string}>(),
  academicAnswerAccess(),
 ]);
 const canonical=(registered.results??[]).map((r):Material=>{
  const answerOnly=r.kind==='answer'||r.category==='SA';
  const original=protectedDocument(r.kind)||answerOnly?null:safeSource(r.official);
  const link=pdf(r.id,true,'paper',original,r.rights==='link-only');
  const provenance=r.identity.split(':')[3];
  if(answerOnly&&r.identity.startsWith('prepared:')){
   link.label=(provenance==='CP'?'CA Progress answer':'Suggested answer')+(/:PART\d+$/.test(r.identity)?' · Partial':'');
  }
  return {id:r.id,title:r.kind==='combined'?r.title+' · Combined paper and answers':r.title,subject:r.subject,group:r.groupLabel??'',level:r.level,
   category:answerOnly?'answers':categories[r.category]??'study',attempt:r.attempt??'',month:r.month??'',series:r.series,
   seriesLabel:r.seriesLabel,chapters:JSON.parse(r.chapters),topics:JSON.parse(r.topics),
   paper:!answerOnly&&(!protectedDocument(r.kind)||access)?link:null,answers:answerOnly&&access?[link]:[]};
 });
 const legacyIds=new Set((registered.results??[]).map(row=>row.legacyId).filter(Boolean));
 return paperRows([...canonical,...legacy.filter(r=>!legacyIds.has(r.id)).map((r):Material=>{
  const source=vettedOriginalPdf((originals.results??[]).find(row=>row.id===r.id)?.url);
  return {id:r.id,title:r.title,subject:r.subject,group:r.group_label,level:r.level,category:r.category,
   attempt:[r.session,r.year].filter(Boolean).join(' '),month:sortMonth(r.year,r.session),series:null,seriesLabel:null,
   chapters:r.chapter?[r.chapter]:[],topics:[],paper:pdf(r.id,false,'paper',source?'/api/curated-resources/'+encodeURIComponent(r.id)+'/original':null),
   answers:r.has_answer&&access?[pdf(r.id,false,'answer')]:[]};
 })],[...(relations.results??[]),...preparedAnswerLinks(registered.results??[])]);
}

export async function academicWeightage(level:string,subject:string){
 const {results=[]}=await database().prepare(`WITH tagged AS (
  SELECT o.id,p.label AS subject,q.chapter,o.marks_half AS marks,
    (SELECT m.label FROM cp_question_academic_links t JOIN cp_taxonomy_memberships m
      ON (m.revision_id,m.node_id)=(t.taxonomy_revision_id,t.node_id)
      WHERE (t.question_id,t.question_revision)=(q.question_id,q.revision) AND t.relation='topic' AND t.is_primary=1
      ORDER BY t.node_id LIMIT 1) AS topic
  FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
  JOIN question_versions q ON (q.question_id,q.revision)=(o.question_id,o.question_revision)
  JOIN cp_document_files f ON f.id=o.original_file_id
  JOIN cp_source_documents d ON d.id=f.document_id
  JOIN cp_document_repository_state s ON s.document_id=d.id AND s.current_original_id=f.id
  JOIN cp_taxonomy_memberships p ON (p.revision_id,p.node_id)=(d.taxonomy_revision_id,d.paper_node_id)
  WHERE q.state='published' AND o.verification_state='verified' AND o.marks_half>0
    AND d.source_type='PYQ' AND d.document_kind IN ('question-paper','combined') AND s.stage='published'
    AND d.rights_state IN ('authorized','link-only')
    AND (?1='all' OR substr(d.scheme_node_id,1,instr(d.scheme_node_id,'.')-1)=?1)
    AND (?2='' OR p.label=?2)
 )
 SELECT subject,chapter,topic,sum(marks) AS marks,count(*) AS occurrences
 FROM tagged GROUP BY subject,chapter,topic ORDER BY subject,sum(marks) DESC,chapter,topic`)
 .bind(level,subject).all<{subject:string;chapter:string;topic:string|null;marks:number;occurrences:number}>();
 const canonicalSubjects=new Set(results.map(row=>row.subject));
 const levels=level==='all'?['foundation','intermediate','final']:[level];
 const archives=await Promise.all(levels.map(scope=>examIntelligence(scope,'pyq',new Date().getUTCFullYear())));
 const older=new Map<string,(typeof results)[number]>();
 for(const archive of archives){
  const papers=new Map(archive.papers.map(row=>[row.id,row]));
  for(const evidence of archive.evidence){
   const name=papers.get(evidence.resource_id)?.subject;
   if(!name||canonicalSubjects.has(name)||(subject&&name!==subject)||!(evidence.marks_half>0))continue;
   const key=JSON.stringify([name,evidence.chapter]);
   const row=older.get(key)??{subject:name,chapter:evidence.chapter,topic:null,marks:0,occurrences:0};
   row.marks+=evidence.marks_half;
   row.occurrences++;
   older.set(key,row);
  }
 }
 return [...results,...older.values()];
}
