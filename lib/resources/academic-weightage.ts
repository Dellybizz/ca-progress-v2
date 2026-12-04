import 'server-only';
import {paperMarks} from '@/lib/academic/publishing/paper-marks.mjs';
import {eligibilityCte} from '@/lib/academic/applicability/service.mjs';
import {getD1RuntimeDatabase} from '@/lib/data/d1/client';
import {analyseWeightage,type Evidence,type Paper} from './weightage-metrics';
import {sortMonth} from './material-rows';

export type WeightageFilters={level:string;subject:string;scheme:string;source:string;range:string;attempt:string;from:string;to:string;target:string;chapter:string};
type Scope={scheme:string;schemeLabel:string;subject:string;paperId:string};
type Attempt={id:string;label:string;month:string;expected:number};
type SourcePaper={id:string;fileId:string|null;attemptId:string;label:string;month:string;series:number|null;reviewed:number;
 available:number;pageLinks:number;handoff:string|null;manifest:string|null;attemptable:number|null};
type Occurrence=Omit<Evidence,'topics'>&{fileId:string;topics:string};

export async function getAcademicWeightage(filters:WeightageFilters){
 const db=getD1RuntimeDatabase();
 const {results:scopes=[]}=await db.prepare(`SELECT DISTINCT r.scheme_node_id AS scheme,s.label AS schemeLabel,
  p.label AS subject,p.node_id AS paperId
  FROM cp_taxonomy_revisions r JOIN cp_taxonomy_memberships p ON p.revision_id=r.id
  JOIN cp_taxonomy_nodes n ON n.id=p.node_id AND n.kind='paper'
  JOIN cp_taxonomy_memberships s ON (s.revision_id,s.node_id)=(r.id,r.scheme_node_id)
  WHERE r.state='published' AND (?1='all' OR substr(r.scheme_node_id,1,instr(r.scheme_node_id,'.')-1)=?1)
  ORDER BY schemeLabel,subject,paperId`).bind(filters.level).all<Scope>();
 const selected=scopes.find(row=>(!filters.scheme||row.scheme===filters.scheme)&&(!filters.subject||row.subject===filters.subject))??null;
 if(!selected)return {scopes,selected,attempts:[],targets:[],report:analyseWeightage([])};
 const [attemptRows,documents,archive]=await Promise.all([
  db.prepare(`SELECT id,label,attempt_key AS month,evidence_status='past-paper-in-archive' AS expected FROM cp_attempt_keys
   WHERE scheme_node_id=? ORDER BY attempt_key DESC`).bind(selected.scheme).all<Attempt>(),
  db.prepare(`SELECT d.id,f.id AS fileId,a.id AS attemptId,a.label,a.attempt_key AS month,d.series_number AS series,
    c.document_id IS NOT NULL AS reviewed,
    (SELECT m.manifest_json FROM cp_publication_manifests m JOIN cp_academic_publication_outbox j USING(file_id)
      WHERE m.file_id=f.id AND json_extract(j.report_json,'$.readiness.paperStructure') IS NOT NULL
        AND json_extract(j.report_json,'$.readiness.weightage')=1) AS manifest,
    s.approved_file_id=f.id AS pageLinks,
    (s.stage='published' AND (s.approved_file_id IS NOT NULL OR d.rights_state='link-only' AND d.official_url IS NOT NULL)) AS available,
    (SELECT h.approved_json FROM cp_ingestion_handoffs h JOIN cp_document_files x ON x.id=h.file_id
      WHERE x.id=f.id OR (x.derived_from_file_id=f.id AND x.id=s.approved_file_id) ORDER BY x.derived_from_file_id IS NOT NULL LIMIT 1) AS handoff,
    (SELECT CASE WHEN count(DISTINCT json_extract(t.blueprint,'$.marksHalf'))=1 THEN max(json_extract(t.blueprint,'$.marksHalf')) END
      FROM cp_test_papers p JOIN cp_test_templates t ON (t.id,t.revision)=(p.template_id,p.template_revision)
      WHERE p.state='frozen' AND json_extract(t.blueprint,'$.source.approved')=1
       AND json_extract(t.blueprint,'$.source.fileId')=f.id) AS attemptable
   FROM cp_source_documents d JOIN cp_document_repository_state s ON s.document_id=d.id
   JOIN cp_attempt_keys a ON a.id=d.attempt_id
   LEFT JOIN cp_document_files f ON f.id=s.current_original_id AND f.role='original'
   LEFT JOIN cp_intelligence_coverage c ON (c.document_id,c.file_id)=(d.id,f.id)
   WHERE d.source_type=? AND d.paper_node_id=? AND d.scheme_node_id=?
    AND d.document_kind IN ('question-paper','combined')
    AND s.stage NOT IN ('archived','rejected','superseded')
    AND d.rights_state IN ('authorized','link-only')`)
   .bind(filters.source,selected.paperId,selected.scheme).all<SourcePaper>(),
  selected.scheme==='intermediate.new-scheme'?db.prepare(`SELECT id,year,session FROM curated_resources
   WHERE state='published' AND subject=? AND level='intermediate' AND lower(scheme)='new scheme' AND category=?`)
   .bind(selected.subject,filters.source.toLowerCase()).all<{id:string;year:number;session:string}>():{results:[]},
 ]);
 const targets=attemptRows.results??[];
 const target=targets.some(attempt=>attempt.id===filters.target)?filters.target:"";
 const {results:direct=[]}=await db.prepare(`${eligibilityCte} SELECT o.id,o.question_id AS questionId,o.question_revision AS revision,
 o.original_number AS label,x.page_start AS page,x.marks_half AS marks,q.chapter,o.reference_url AS sourceUrl,
 o.attempt_id AS attemptId,o.series_number AS series,coalesce((SELECT json_group_array(DISTINCT CASE WHEN l.relation='topic' THEN m.label ELSE topic.label END)
   FROM cp_question_academic_links l JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(l.taxonomy_revision_id,l.node_id)
   LEFT JOIN cp_taxonomy_memberships topic ON (topic.revision_id,topic.node_id)=(m.revision_id,m.parent_id)
   LEFT JOIN cp_taxonomy_nodes parent ON parent.id=topic.node_id
   WHERE (l.question_id,l.question_revision)=(o.question_id,o.question_revision)
    AND (l.relation='topic' OR parent.kind='topic')),'[]') AS topics,
 e.status AS applicability FROM cp_direct_verified_occurrence_details x
 JOIN cp_verified_question_source_occurrences o ON o.id=x.occurrence_id AND o.original_file_id IS NULL
 JOIN question_versions q ON (q.question_id,q.revision)=(o.question_id,o.question_revision)
 LEFT JOIN eligibility e ON (e.id,e.revision)=(o.question_id,o.question_revision)
 WHERE o.paper_node_id=?2 AND o.source_type=?3 ORDER BY o.id`)
 .bind(target,selected.paperId,filters.source).all<Omit<Evidence,'topics'>&{topics:string;attemptId:string;series:number|null}>();
 const byMonth=new Map(targets.map(attempt=>[attempt.month,attempt]));
 const known=new Map<string,Attempt>();
 const today=new Date().toISOString().slice(0,7);
 if(filters.source==='PYQ')for(const attempt of targets){
  if(attempt.expected&&attempt.month<=today)known.set(attempt.id,attempt);
 }
 for(const doc of documents.results??[])known.set(doc.attemptId,byMonth.get(doc.month)??{id:doc.attemptId,label:doc.label,month:doc.month,expected:0});
 for(const doc of archive.results??[]){
  const month=sortMonth(doc.year,doc.session),attempt=byMonth.get(month);
  if(attempt)known.set(attempt.id,attempt);
 }
 const byId=new Map(targets.map(a=>[a.id,a]));
 for(const row of direct){const a=byId.get(row.attemptId);if(a)known.set(a.id,a);}
 const attempts=[...known.values()].sort((a,b)=>b.month.localeCompare(a.month));
 const chosen=attempts.filter(attempt=>(!filters.attempt||filters.attempt===attempt.id)&&
  (!filters.from||attempt.month>=filters.from)&&(!filters.to||attempt.month<=filters.to))
  .slice(0,filters.attempt||filters.from||filters.to||filters.range==='all'?undefined:filters.range==='3'?3:6);
 const chosenIds=new Set(chosen.map(attempt=>attempt.id));
 const matched=(documents.results??[]).filter(doc=>chosenIds.has(doc.attemptId));
 const fileIds=matched.flatMap(doc=>doc.available&&doc.fileId?[doc.fileId]:[]);
 const {results:entries=[]}=fileIds.length?await db.prepare(`${eligibilityCte} SELECT o.id,o.original_file_id AS fileId,o.question_id AS questionId,
  o.question_revision AS revision,o.original_number AS label,o.pdf_page AS page,o.marks_half AS marks,q.chapter,
  coalesce((SELECT json_group_array(DISTINCT CASE WHEN l.relation='topic' THEN m.label ELSE topic.label END)
   FROM cp_question_academic_links l JOIN cp_taxonomy_memberships m ON (m.revision_id,m.node_id)=(l.taxonomy_revision_id,l.node_id)
   LEFT JOIN cp_taxonomy_memberships topic ON (topic.revision_id,topic.node_id)=(m.revision_id,m.parent_id)
   LEFT JOIN cp_taxonomy_nodes parent ON parent.id=topic.node_id
   WHERE (l.question_id,l.question_revision)=(o.question_id,o.question_revision)
    AND (l.relation='topic' OR parent.kind='topic')),'[]') AS topics,
  e.status AS applicability
  FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
  JOIN question_versions q ON (q.question_id,q.revision)=(o.question_id,o.question_revision)
  LEFT JOIN eligibility e ON (e.id,e.revision)=(o.question_id,o.question_revision)
  WHERE o.original_file_id IN (SELECT value FROM json_each(?2)) AND o.verification_state='verified' AND q.state='published'
  ORDER BY o.original_file_id,o.pdf_page,o.original_number,o.id`)
  .bind(target,JSON.stringify(fileIds)).all<Occurrence>():{results:[]};
 const papers:Paper[]=matched.map(doc=>{
  const declared=doc.manifest?JSON.parse(doc.manifest):null;
  const choiceMarks=declared?.paper&&(declared.paper.choices?.length||
   declared.items.some((item:{parts:{choiceGroup?:string}[]})=>item.parts.some(part=>part.choiceGroup)))
   ?paperMarks(declared.items,declared.paper.choices):null;
  const offeredByRoot:Record<string,number>={};
  if(choiceMarks)for(const item of declared.items){
   const totals=paperMarks([item]);
   if(totals&&totals.offered!==totals.attemptable)offeredByRoot[item.label]=totals.offered;
  }
  return {
  ...doc,available:Boolean(doc.available),pageLinks:Boolean(doc.pageLinks),reviewed:Boolean(doc.reviewed),expected:filters.source==='PYQ'&&Boolean(known.get(doc.attemptId)?.expected),
  href:doc.available?'/resources/library/'+encodeURIComponent(doc.id)+'?repository=1':null,
  entries:entries.filter(entry=>entry.fileId===doc.fileId).map(entry=>({...entry,topics:JSON.parse(entry.topics) as string[]})),
  structure:doc.handoff?(JSON.parse(doc.handoff).paper?.questions??[]):[],
  choiceMarks,offeredByRoot,
 };});
 for(const doc of archive.results??[]){
  const attempt=byMonth.get(sortMonth(doc.year,doc.session));
  if(!attempt||!chosenIds.has(attempt.id)||papers.some(p=>p.attemptId===attempt.id&&p.available))continue;
  papers.push({id:doc.id,attemptId:attempt.id,label:attempt.label,month:attempt.month,series:null,href:'/resources/library/'+doc.id,
   available:true,expected:filters.source==='PYQ'&&Boolean(attempt.expected),reviewed:false,attemptable:null,entries:[],structure:[]});
 }
 for(const row of direct){
  const attempt=known.get(row.attemptId);
  if(!attempt||!chosenIds.has(attempt.id))continue;
  let matches=papers.filter(p=>p.attemptId===attempt.id&&p.series===row.series);
  if(!matches.length){
   const paper:Paper={id:row.id,attemptId:attempt.id,label:attempt.label,month:attempt.month,series:row.series,
    href:null,expected:filters.source==='PYQ'&&Boolean(attempt.expected),reviewed:false,available:true,attemptable:null,structure:[],entries:[]};
   papers.push(paper);matches=[paper];
  }
  for(const paper of matches){paper.available=true;paper.entries.push({...row,topics:JSON.parse(row.topics) as string[]});}
 }
 for(const attempt of chosen)if(!papers.some(p=>p.attemptId===attempt.id)){
  papers.push({id:attempt.id,attemptId:attempt.id,label:attempt.label,month:attempt.month,series:null,
   href:null,available:false,expected:filters.source==='PYQ'&&Boolean(attempt.expected),reviewed:false,attemptable:null,entries:[],structure:[]});
 }
 return {scopes,selected,attempts,targets,report:analyseWeightage(papers,filters.chapter)};
}
