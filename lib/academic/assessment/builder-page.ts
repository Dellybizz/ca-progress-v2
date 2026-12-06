import "server-only";

import { getBankContext } from "@/lib/academic/practice-bank/page-data";
import type { SearchParams } from "@/lib/academic/practice-bank/urls";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { createQuestionBank } from "@/lib/academic/question-bank/service.mjs";
import { builderConfig, choosePaper, paperTemplate, type BuilderConfig } from "./paper-builder.mjs";

export async function getExamBuilder(params:SearchParams,level:string) {
  const {service,facets,filters,owner}=await getBankContext(params);
  const chapters=Array.isArray(params.chapters)?params.chapters:params.chapters?[params.chapters]:[];
  const plan=async()=>{
    if(!owner)throw new Error("Sign in to prepare an examination.");
    const config=builderConfig(params);
    if(!filters.target||!facets.attempts.some(attempt=>attempt.id===filters.target&&attempt.schemeId.startsWith(level+".")))
      throw new Error("Choose a reviewed target examination attempt.");
    if(!filters.paper||!facets.nodes.some(node=>node.kind==="paper"&&node.id===filters.paper))
      throw new Error("Choose a subject.");
    for(const field of ["paper","chapter","topic","attempt","series","difficulty","priority","format","minMarks","maxMarks","source"] as const){
      const submitted=[params[field]].flat().filter(Boolean);
      const parsed=[filters[field]].flat().filter(value=>value!==null&&value!=="");
      if(submitted.length!==parsed.length)throw new Error("Choose valid examination filters.");
    }
    for(const kind of ["chapter","topic"] as const)
      if(filters[kind]&&!facets.nodes.some(node=>node.kind===kind&&node.id===filters[kind]&&node.path.includes(filters.paper)))
        throw new Error("Choose a chapter and topic within the selected subject.");
    if((config.kind==="chapter"&&!filters.chapter)||(config.kind==="quick"&&!filters.topic))
      throw new Error("Choose the chapter or topic for this test.");
    if(config.kind==="multi-chapter"&&new Set(chapters).size<2)throw new Error("Choose at least two chapters.");
    if(config.kind==="half-syllabus"&&!chapters.length)throw new Error("Choose the chapters covered by your partial syllabus.");
    if(config.kind==="full-mock"&&(filters.chapter||filters.topic||chapters.length))throw new Error("Choose a full subject scope for a full syllabus mock.");
    const subjectChapters=[...new Map(facets.nodes.filter(node=>node.kind==="chapter"&&node.path.includes(filters.paper)).map(node=>[node.id,node])).values()];
    const allowed=subjectChapters.filter(node=>chapters.includes(node.id));
    if(allowed.length!==new Set(chapters).size||allowed.length>15)throw new Error("Choose up to 15 chapters in the selected subject.");
    const requested=allowed.length?allowed.map(node=>({...filters,chapter:node.id})): [filters];
    const sets=await Promise.all(requested.map(scope=>service.examinationCandidates(scope,level,config.evaluation==="objective")));
    const candidates=[...new Map(sets.flat().map(row=>[row.id,row])).values()];
    if(candidates.length>400)throw new Error("Narrow the filters to check an exact combination of marks.");
    const coverage=[...new Set((config.kind==="full-mock"?subjectChapters:allowed).map(node=>node.label))];
    if(coverage.length>15||coverage.length>config.count)throw new Error("Choose more questions or narrow the syllabus to at most 15 chapters.");
    if(config.kind==="full-mock"&&!coverage.length)throw new Error("No reviewed chapter scope is available for this full syllabus mock.");
    const items=choosePaper(candidates,await service.examinationVariants(candidates),config,coverage);
    if(!items.length)throw new Error(`No exact ${config.marksHalf/2}-mark combination of ${config.count} questions was found among ${candidates.length} eligible questions.`);
    return {config,items,owner,target:filters.target,difficulty:filters.difficulty||null};
  };
  return {facets,filters,owner,plan};
}

type FrozenSelection={config:BuilderConfig;items:{id:string;revision:number;occurrenceId:string|null;format:string;answerId:string;marksHalf:number}[];owner:string;target:string;difficulty:string|null};
type PaperIdentity={id:string;request:string};

export async function freezeBuilderPaper(params:SearchParams,level:string) {
  const {plan}=await getExamBuilder(params,level);
  return freezeSelectedPaper(await plan(),level);
}

export async function freezeSelectedPaper({config,items,owner,target,difficulty}:FrozenSelection,level:string,identity?:PaperIdentity){
  const db=getD1RuntimeDatabase();
  const id=identity?.id??crypto.randomUUID();
  const pins=items.map(({id,revision,occurrenceId},index)=>({id,revision,occurrenceId,ordinal:index+1}));
  const hasWritten=items.some(item=>!["mcq","case-mcq","true-false"].includes(item.format));
  const template={...paperTemplate(config),release:{mode:"immediate",answers:"on-result-release"},target,difficulty,pins,...(identity?{unifiedPractice:JSON.parse(identity.request)}:{}),
    evaluation:config.mode==="digital"&&hasWritten?"objective and reviewed written work":config.evaluation};
  const sql=(query:string,...args:unknown[])=>db.prepare(query).bind(...args);
  await db.batch([
    sql("INSERT INTO cp_test_templates(id,revision,title,duration_minutes,blueprint) VALUES(?,1,?,?,?)",id,"Prepared examination",config.durationMinutes,JSON.stringify(template)),
    sql("INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at,owner_id) VALUES(?,?,?,?,?,?,?,CURRENT_TIMESTAMP,?)",id,"Prepared examination",level,
      config.kind==="full-mock"?"mock":config.kind==="quick"||config.kind==="chapter"?"chapter":"subject",config.durationMinutes,
      JSON.stringify(pins.map((pin,index)=>config.mode==="digital"&&["mcq","case-mcq","true-false"].includes(items[index].format)?{...pin,options:[]}:pin)),owner,owner),
    sql("INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES(?,?,1)",id,id),
    ...items.map((item,index)=>sql("INSERT INTO cp_test_paper_items(test_id,item_key,ordinal,question_id,question_revision,answer_id,marks_half) VALUES(?,?,?,?,?,?,?)",id,String(index+1),index+1,item.id,item.revision,item.answerId,item.marksHalf)),
    sql("UPDATE cp_test_papers SET state='frozen' WHERE test_id=?",id),
  ]);
  return id;
}

export async function frozenBuilderPaper(owner:string,id:string) {
  return getD1RuntimeDatabase().prepare(`SELECT t.title,p.test_id AS id,
    json_extract(b.blueprint,'$.mode') AS mode,json_extract(b.blueprint,'$.evaluation') AS evaluation,
    json_extract(b.blueprint,'$.marksHalf') AS marksHalf,b.duration_minutes AS duration,
    json_extract(b.blueprint,'$.source.instructions') AS instructions
    FROM cp_test_papers p JOIN cp_test_templates b ON (b.id,b.revision)=(p.template_id,p.template_revision)
    JOIN centre_tests t ON t.id=p.test_id WHERE p.state='frozen' AND t.owner_id=? AND t.id=?
    AND json_extract(b.blueprint,'$.selectionVersion')=1`).bind(owner,id)
    .first<{title:string;id:string;mode:string;evaluation:string;marksHalf:number;duration:number;instructions:string|null}>();
}

export async function originalBuilderPapers(level:string,view:string,paperId:string|null=null,target:string|null=null) {
  const {results=[]}=await getD1RuntimeDatabase().prepare(`SELECT t.id,t.title,b.duration_minutes AS duration,d.source_type AS source,
    d.attempt_id AS attempt, f.id AS fileId,json_extract(b.blueprint,'$.marksHalf') AS marksHalf,
    json_extract(b.blueprint,'$.source.instructions') AS instructions
    FROM cp_test_papers p JOIN cp_test_templates b ON (b.id,b.revision)=(p.template_id,p.template_revision)
    JOIN centre_tests t ON t.id=p.test_id
    JOIN cp_document_files f ON f.id=json_extract(b.blueprint,'$.source.fileId') AND f.role='original'
    JOIN cp_source_documents d ON d.id=f.document_id
    WHERE t.level=?1 AND t.owner_id IS NULL AND p.state='frozen' AND d.rights_state='authorized'
      AND t.duration=b.duration_minutes AND d.document_kind IN ('question-paper','combined')
      AND (json_extract(b.blueprint,'$.source.automated') IS NOT 1 OR EXISTS(
        SELECT 1 FROM cp_document_repository_state s WHERE s.document_id=d.id AND s.stage='published'
         AND s.approved_file_id=f.id AND s.current_original_id=f.id))
      AND d.source_type=json_extract(b.blueprint,'$.source.sourceType')
      AND d.attempt_id=json_extract(b.blueprint,'$.source.originalAttemptId')
      AND json_extract(b.blueprint,'$.source.approved')=1
      AND json_type(b.blueprint,'$.marksHalf')='integer' AND json_extract(b.blueprint,'$.marksHalf')>0
      AND length(trim(json_extract(b.blueprint,'$.source.instructions')))>0
      AND ((?2='pyq' AND d.source_type='PYQ') OR (?2='rtp' AND d.source_type IN ('RTP','MTP')))
      AND (?3 IS NULL OR d.paper_node_id=?3) AND (?4 IS NULL OR d.attempt_id=?4)
    ORDER BY d.attempt_id DESC,t.id LIMIT 40`).bind(level,view,paperId,target)
    .all<{id:string;title:string;duration:number;source:string;attempt:string;fileId:string;marksHalf:number;instructions:string}>();
  return results;
}

export async function originalBuilderItems(paper:Awaited<ReturnType<typeof originalBuilderPapers>>[number]) {
  const db=getD1RuntimeDatabase();
  const bank=createQuestionBank({db});
  const {results=[]}=await db.prepare(`WITH verified AS (
      SELECT o.question_id,o.question_revision,min(o.id) AS occurrenceId,min(o.original_number) AS originalNumber
      FROM cp_question_occurrences o JOIN cp_occurrence_verifications v ON v.occurrence_id=o.id
      WHERE o.original_file_id=?2 AND o.verification_state='verified'
      GROUP BY o.question_id,o.question_revision HAVING COUNT(*)=1
    ) SELECT i.question_id AS id,i.question_revision AS revision,i.ordinal,i.marks_half AS marksHalf,
      v.occurrenceId,v.originalNumber
    FROM cp_test_paper_items i LEFT JOIN verified v ON (v.question_id,v.question_revision)=(i.question_id,i.question_revision)
    WHERE i.test_id=?1 ORDER BY i.ordinal`).bind(paper.id,paper.fileId)
    .all<{id:string;revision:number;ordinal:number;marksHalf:number;originalNumber:string|null;occurrenceId:string|null}>();
  if(!results.length||results.some(row=>!row.originalNumber))return [];
  const items=await Promise.all(results.map(async row=>({...row,question:await bank.getQuestion(row.id,row.revision)})));
  return items.every(row=>row.question)?items:[];
}

export async function freezeOriginalBuilderPaper(params:SearchParams,level:string,view:string,mode:string) {
  const {owner}=await getBankContext(params);
  if(!owner||!["handwritten","self-assessment"].includes(mode))throw new Error("Choose a physical examination mode.");
  const source=(await originalBuilderPapers(level,view)).find(paper=>paper.id===params.paperId);
  if(!source)throw new Error("Original examination unavailable.");
  return freezeReviewedOriginal(owner,source,mode);
}

export async function freezeReviewedOriginal(owner:string,source:Awaited<ReturnType<typeof originalBuilderPapers>>[number],mode:string,identity?:PaperIdentity){
  const items=await originalBuilderItems(source);
  if(!items.length||new Set(items.map(item=>item.id)).size!==items.length)throw new Error("Original examination sequence needs review.");
  const db=getD1RuntimeDatabase();
  const id=identity?.id??crypto.randomUUID();
  const pins=items.map(({id,revision,ordinal,originalNumber,occurrenceId})=>({id,revision,ordinal,originalNumber,occurrenceId}));
  const bind=(sql:string,...args:unknown[])=>db.prepare(sql).bind(...args);
  await db.batch([
    bind(`INSERT INTO cp_test_templates(id,revision,title,duration_minutes,blueprint)
      SELECT ?,1,b.title,b.duration_minutes,json_patch(b.blueprint,json_object('selectionVersion',1,'mode',?,
        'evaluation',?,'pins',json(?),'unifiedPractice',json(?))) FROM cp_test_papers p JOIN cp_test_templates b ON (b.id,b.revision)=(p.template_id,p.template_revision)
      WHERE p.test_id=? AND p.state='frozen'`,id,mode,mode==="handwritten"?"reviewed-rubric":"self-assessed",JSON.stringify(pins),identity?.request??"null",source.id),
    bind(`INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at,owner_id)
      SELECT ?,title,level,kind,duration,?, ?,CURRENT_TIMESTAMP,? FROM centre_tests WHERE id=? AND owner_id IS NULL`,
      id,JSON.stringify(pins),owner,owner,source.id),
    bind("INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES(?,?,1)",id,id),
    bind(`INSERT INTO cp_test_paper_items(test_id,item_key,ordinal,question_id,question_revision,answer_id,marks_half)
      SELECT ?,item_key,ordinal,question_id,question_revision,answer_id,marks_half FROM cp_test_paper_items WHERE test_id=?`,id,source.id),
    bind("UPDATE cp_test_papers SET state='frozen' WHERE test_id=?",id),
  ]);
  return id;
}
