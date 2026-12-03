import { freezeSuppliedOriginal } from "./freeze.mjs";
import { validateSubmission, checkQuestion, checkAnswer, checkScenario, checkPaper, checkChoiceBoundaries } from "./contract.mjs";
import { createApplicabilityService } from "../applicability/service.mjs";
import { createQuestionBank } from "../question-bank/service.mjs";
import { createAnswerWorkflow } from "../answers/service.mjs";
import { createQuestionIntelligence } from "../intelligence/service.mjs";

const capabilities=["academic.read","academic.edit","academic.publish"];
const ensure=(actor,cap)=>{if(!actor?.capabilities?.includes(cap))throw Object.assign(Error("Academic publication access denied"),{status:403});};
const reason=e=>e instanceof Error?e.message.slice(0,300):"Unexpected processing failure";

export function academicPublication({db,repository,ingestion,now=Date.now}){
 const bind=(sql,...args)=>db.prepare(sql).bind(...args);
 const one=(sql,...args)=>bind(sql,...args).first();
 const bank=createQuestionBank({db});
 const answers=createAnswerWorkflow({db,repository,ingestion});
 const intelligence=createQuestionIntelligence({db});
 const applicability=createApplicabilityService({db});
 const active=`EXISTS(SELECT 1 FROM cp_document_repository_state s JOIN cp_source_documents d ON d.id=s.document_id
   WHERE s.document_id=j.document_id AND s.approved_file_id=j.file_id AND s.current_original_id=j.file_id
   AND s.stage='published' AND d.rights_state='authorized')`;

 async function publish(actor,documentId,{fileId,manifest}){
  ensure(actor,"academic.publish");
  const {document,files}=await repository.metadata(actor,documentId);
  const file=files.find(record=>record.id===fileId);
  if(!file)throw Error("File does not belong to the document");
  const prepared=validateSubmission(manifest,document,file);
  const encoded=JSON.stringify(prepared);
  await bind(`INSERT INTO cp_publication_manifests(file_id,actor_id,manifest_json) VALUES(?,?,?)
    ON CONFLICT(file_id) DO NOTHING`,fileId,actor.id,encoded).run();
  const stored=await one("SELECT manifest_json FROM cp_publication_manifests WHERE file_id=?",fileId);
  if(stored?.manifest_json!==encoded)throw Error("The file already has a different pinned manifest");
  const transitions=["imported","under-review","verified","approved","published"];
  const index=transitions.indexOf(document.stage);
  if(index<0)throw Error("This document requires lifecycle review before publication");
  for(const stage of transitions.slice(index+1)){
   const current=(await repository.metadata(actor,documentId)).document;
   if(current.current_original_id!==fileId||(current.stage==="approved"&&current.approved_file_id!==fileId))throw Error("Document changed before publication");
   if(transitions.indexOf(current.stage)>=transitions.indexOf(stage))continue;
   await repository.transition(actor,documentId,{stage,expectedGeneration:current.generation,
    evidence:prepared.reviewEvidence,releaseFileId:fileId});
  }
  // Reconcile a manifest added to a previously published exact version through the same outbox.
  await bind(`INSERT INTO cp_academic_publication_outbox(file_id,document_id)
   SELECT ?,? FROM cp_document_repository_state WHERE document_id=? AND stage='published' AND approved_file_id=? AND current_original_id=?
   ON CONFLICT(file_id) DO NOTHING`,fileId,documentId,documentId,fileId,fileId).run();
  return status(actor,documentId);
 }

 async function status(actor,id){
  ensure(actor,"academic.read");
  const {results}=await bind(`SELECT file_id AS fileId,state,ingestion_id AS ingestionId,attempts,report_json AS report,updated_at AS updatedAt
    FROM cp_academic_publication_outbox WHERE document_id=? ORDER BY updated_at DESC,file_id`,id).all();
  return results.map(job=>({...job,report:JSON.parse(job.report)}));
 }

 async function applyDecisions(actor,pin,item,report,answerId=null){
  for(const entry of item.applicability??[]){
   if(entry.status==="applicable"&&!answerId){
    (report.applicabilityAwaitingAnswer??=[]).push({label:item.label,attemptId:entry.attemptId});
    continue;
   }
   try {
    const resolved=entry.status==="applicable"?answerId:null;
    if(!await one(`SELECT 1 FROM cp_applicability_decisions WHERE question_id=? AND question_revision=? AND attempt_id=?
     AND syllabus_generation=? AND status=? AND answer_id IS ? AND evidence_url=? AND review_notes=?
     AND rowid=(SELECT max(rowid) FROM cp_applicability_decisions WHERE question_id=? AND question_revision=? AND attempt_id=?)`,
      pin.id,pin.revision,entry.attemptId,entry.syllabusGeneration,entry.status,resolved,new URL(entry.evidenceUrl).href,
      entry.notes.trim(),pin.id,pin.revision,entry.attemptId)){
     await applicability.decide(actor,pin,{...entry,expectedGeneration:entry.syllabusGeneration,answerId:resolved});
    }
   }catch(error){report.issues.push({feature:"applicability",label:item.label,page:item.page,cause:reason(error)});}
  }
 }

 async function runNext(){
  const time=now(),lease=crypto.randomUUID();
  const job=await one(`UPDATE cp_academic_publication_outbox AS j SET state='processing',lease=?,due_ms=?,updated_at=CURRENT_TIMESTAMP
    WHERE file_id=(SELECT j.file_id FROM cp_academic_publication_outbox j WHERE j.state IN ('queued','waiting','processing')
      AND j.due_ms<=? AND ${active} ORDER BY j.due_ms,j.file_id LIMIT 1)
    RETURNING file_id,document_id,ingestion_id,attempts,report_json`,lease,time+180_000,time);
  if(!job)return null;
  const pinned=await one("SELECT actor_id,manifest_json FROM cp_publication_manifests WHERE file_id=?",job.file_id);
  const actor={id:pinned.actor_id,capabilities};
  const manifest=JSON.parse(pinned.manifest_json);
  const finish=(state,report,due=0,attempts=job.attempts)=>bind(`UPDATE cp_academic_publication_outbox SET state=?,report_json=?,due_ms=?,attempts=?,lease=NULL,
   updated_at=CURRENT_TIMESTAMP WHERE file_id=? AND lease=?`,state,JSON.stringify(report),due,attempts,job.file_id,lease).run();
  const current=()=>one(`SELECT 1 AS active FROM cp_academic_publication_outbox j WHERE file_id=? AND lease=? AND ${active}`,job.file_id,lease);
  try {
   const labels=manifest.items.flatMap(item=>item.parts?.map(p=>p.label)??item.labels);
   const ingestionId=job.ingestion_id??await ingestion.enqueue(actor,job.file_id,{
    boundaries:manifest.boundaries,expectedQuestionLabels:labels,
   });
   if(!job.ingestion_id)await bind("UPDATE cp_academic_publication_outbox SET ingestion_id=? WHERE file_id=? AND lease=?",ingestionId,job.file_id,lease).run();
   const step=await ingestion.status(actor,ingestionId);
   if(step.state==="failed")return finish("failed",{stage:"extraction",code:step.lastError,failures:step.failures});
   if(step.state!=="needs_review"&&step.state!=="complete")return finish("waiting",{stage:"extraction",state:step.state},time+15_000);
   const isAnswer=manifest.identityKey.split(":")[2]==="ANS";
   const priorFile=isAnswer?null:await one(`SELECT j.file_id FROM cp_academic_publication_outbox j
     JOIN cp_document_files f ON f.id=j.file_id
     WHERE j.document_id=? AND j.file_id<>? AND EXISTS(
       SELECT 1 FROM cp_publication_items i WHERE i.file_id=j.file_id AND i.occurrence_id IS NOT NULL)
     ORDER BY f.revision DESC LIMIT 1`,job.document_id,job.file_id);
   const priorItems=priorFile?(await bind(`SELECT printed_label,master_id,revision FROM cp_publication_items
      WHERE file_id=? AND occurrence_id IS NOT NULL`,priorFile.file_id).all()).results:[];
   const predecessors=new Map(priorItems.map(item=>[item.printed_label,item]));
   if(priorFile&&(predecessors.size!==manifest.items.length||manifest.items.some(item=>!predecessors.has(item.label)))){
    return finish("blocked",{stage:"replacement",action:"Review changed printed labels before mapping the replacement to existing question identities."});
   }
   let review=await ingestion.approvedHandoff(actor,ingestionId);
   if(!review){
    const draft=await ingestion.getReview(actor,ingestionId);
    const accepted=new Set(["edge-layout-review"]);
    const choicesParents=new Set();
    if(!isAnswer&&manifest.items.some(item=>item.parts.some(part=>part.choiceGroup))){
     const native=draft.draft.paper;
     try {
      const markers=new Set(manifest.items.flatMap(item=>[...checkChoiceBoundaries(item,native.questions)]));
      const nativeMarkers=native.questions.flatMap(question=>question.blocks.filter(block=>block.type==="choice-marker").map(()=>question.label));
      if(markers.size===nativeMarkers.length&&nativeMarkers.every(label=>markers.has(label))&&
         native.ambiguities.filter(issue=>issue.code==="choice-boundary").length===markers.size){
       accepted.add("choice-boundary");
       for(const item of manifest.items)for(const part of item.parts){
        if(part.choiceGroup)choicesParents.add(item.parts.find(parent=>parent.key===part.parentKey)?.label);
       }
      }
     }catch {
      // Keep the native review issues when the supplied choice structure is ambiguous.
     }
    }
    const issues=draft.issues.filter(issue=>issue.blocking||
      (!accepted.has(issue.code)&&!(issue.code==="part-marks-total"&&choicesParents.has(issue.key))));
    if(issues.length)return finish("blocked",{stage:"academic-review",issues});
    const resolutions=Object.fromEntries(draft.issues.map(issue=>[issue.id,manifest.reviewEvidence]));
    if(!await current())return;
    await ingestion.decide(actor,ingestionId,{expectedRevision:draft.revision,action:"approved",evidence:manifest.reviewEvidence,resolutions});
    review=await ingestion.approvedHandoff(actor,ingestionId);
   }
   if(!review)throw Error("Approved extraction is unavailable");
   const source=review.data.sources.paper;
   const extracted=review.data.paper.questions;
   const report={stage:"indexing",indexed:0,answers:0,waiting:[],issues:[],readiness:{practice:0,weightage:false,
    timedPaper:"Requires complete frozen paper and verified examination rules",
    gradedTest:"Requires eligible frozen question and answer pins",answerCoverage:"See academic answer queue"}};
   if(manifest.paper){
    try{
     checkPaper(manifest.paper,review.data.paper);
     report.readiness.paperStructure="Instructions, sections and question order verified";
    }catch(error){report.issues.push({cause:reason(error)});}
   }
   const verifiedScenarios=new Map();
   for(const scenario of manifest.scenarios??[]){
    try{
     verifiedScenarios.set(scenario.key,checkScenario(scenario,review.data.paper.scenarios));
    }catch(error){report.issues.push({label:scenario.key,page:scenario.page,cause:reason(error)});}
   }
   const scenarioPins=new Map();
   const matched=isAnswer?await answers.matches(actor,ingestionId):null;
   for(const item of manifest.items){
    if(!await current())return;
    try {
     if(isAnswer){
      checkAnswer(item,extracted);
      const candidate=matched.matched.find(row=>row.label===item.label);
      if(candidate?.status==="missing-question"){report.waiting.push(item.label);continue;}
      const reviewedId=item.questionSha256&&candidate?.candidateOccurrenceIds?.length===1?candidate.candidateOccurrenceIds[0]:null;
      const occurrenceId=candidate?.occurrenceId??reviewedId;
      if(!occurrenceId)throw Error("Answer requires an unambiguous verified occurrence");
      const questionSource=await one(`SELECT f.id AS fileId,f.sha256,f.revision FROM cp_question_occurrences o
        JOIN cp_document_files f ON f.id=o.original_file_id WHERE o.id=?`,occurrenceId);
      if(!questionSource||(item.questionSha256&&item.questionSha256!==questionSource.sha256)||
        (questionSource.revision>1&&!item.questionSha256)){
       throw Error("An answer for a corrected paper requires the matching question PDF checksum");
      }
      for(const key of item.keys??[]){
       const option=await one(`SELECT p.label,o.original_label FROM cp_question_occurrences c
        JOIN cp_question_parts p ON (p.question_id,p.revision)=(c.question_id,c.question_revision)
        JOIN cp_mcq_options o ON (o.question_id,o.revision,o.part_key)=(p.question_id,p.revision,p.part_key)
        WHERE c.id=? AND p.part_key=? AND o.option_key=?`,occurrenceId,key.partKey,key.optionKey);
       const options=extracted.find(row=>row.label===option?.label)?.blocks
        .flatMap(block=>Array.from((block.text??"").matchAll(/correct option\s*:\s*([A-Za-z0-9]+)\b/gi),match=>match[1]));
       if(options?.length!==1||options[0]!==option.original_label)throw Error("MCQ key must match the printed correct-option label");
      }
      const matchEvidence=candidate.occurrenceId?null:manifest.reviewEvidence;
      const {answerId}=await answers.register(actor,{...item,jobId:ingestionId,occurrenceId,matchEvidence});
      const result=await bank.getAnswerForReview(actor,answerId);
      if(result.state==="draft")await bank.publishAnswer(actor,answerId,manifest.reviewEvidence);
      if(item.applicability?.length){
       if(item.coverage!=="complete"||!item.questionSha256){
        report.issues.push({feature:"applicability",label:item.label,page:item.page,
         cause:"Target applicability requires a complete answer and the exact question PDF checksum"});
       }else{
        const pin=await one("SELECT question_id AS id,question_revision AS revision FROM cp_question_occurrences WHERE id=?",occurrenceId);
        await applyDecisions(actor,pin,item,report,answerId);
       }
      }
      try {
       const testId=await freezeSuppliedOriginal({db,applicability},actor,questionSource.fileId);
       if(testId){
        await bind(`UPDATE cp_academic_publication_outbox SET report_json=json_set(report_json,
         '$.readiness.timedPaper','Frozen original paper','$.readiness.gradedTest','Verified answers pinned','$.readiness.testId',?)
         WHERE file_id=? AND state IN ('indexed','blocked')`,testId,questionSource.fileId).run();
        report.readiness.timedPaper="Frozen original paper";
        report.readiness.gradedTest="Verified answers pinned";
        report.readiness.testId=testId;
       }
      }catch(error){report.issues.push({feature:"gradedTest",label:item.label,page:item.page,cause:reason(error)});}
      report.answers++;
      continue;
     }
     checkQuestion(item,extracted,verifiedScenarios);
     const parts=[];
     for(const part of item.parts){
      const key=part.scenarioKey;
      if(key&&!scenarioPins.has(key)){
       if(!verifiedScenarios.has(key))throw Error("Shared scenario needs academic review");
       const content=manifest.scenarios.find(scene=>scene.key===key).blocks;
       const id=job.file_id+":"+key;
       await bank.saveScenario(actor,{id,content},{reuseExact:true});
       scenarioPins.set(key,{id,revision:1});
      }
      parts.push({...part,scenario:key?scenarioPins.get(key):undefined});
     }
     const question={...item,parts,title:item.title??"Question "+item.label,taxonomyRevisionId:(await repository.metadata(actor,job.document_id)).document.taxonomy_revision_id};
     const predecessor=predecessors.get(item.label);
     await bind(`INSERT INTO cp_publication_items(file_id,printed_label,master_id,revision)
       VALUES(?,?,?,?) ON CONFLICT(file_id,printed_label) DO NOTHING`,job.file_id,item.label,
       predecessor?.master_id??crypto.randomUUID(),(predecessor?.revision??0)+1).run();
     const pin=await one("SELECT master_id AS id,revision,occurrence_id AS occurrence FROM cp_publication_items WHERE file_id=? AND printed_label=?",job.file_id,item.label);
     let occurrence=pin.occurrence??(await one(`SELECT id FROM cp_question_occurrences WHERE original_file_id=? AND question_id=? AND question_revision=?`,
      job.file_id,pin.id,pin.revision))?.id;
     if(!occurrence){
      const existing=await one("SELECT state FROM question_versions WHERE question_id=? AND revision=?",pin.id,pin.revision);
      if(!existing)await bank.saveQuestion(actor,{...question,id:pin.id,expectedRevision:pin.revision-1},{createReserved:true});
      occurrence=await bank.addOccurrence(actor,pin.id,pin.revision,{candidate:question,fileId:job.file_id,originalNumber:item.label,
       occurrenceKey:"prepared:"+item.label,page:item.page,marksHalf:item.marksHalf,evidence:manifest.reviewEvidence},{publishDraft:true});
     }
     await bind("UPDATE cp_publication_items SET occurrence_id=? WHERE file_id=? AND printed_label=?",occurrence,job.file_id,item.label).run();
     report.indexed++;
     await applyDecisions(actor,pin,item,report);
     for(const relationship of item.relationships??[]){
      try{
       await intelligence.importRelationship(actor,pin,relationship);
      }catch(error){report.issues.push({feature:"repetition",label:item.label,page:item.page,cause:reason(error)});}
     }
     if(item.assessment)try{
      const {attemptId,ruleRevision,evidence,difficulty,priority}=item.assessment;
      await intelligence.calculate(actor,pin,{attemptId,ruleRevision,kind:"difficulty",observations:{evidence,factors:difficulty.factors}},
       {expectedCategory:difficulty.category});
      await intelligence.calculate(actor,pin,{attemptId,ruleRevision,kind:"priority",observations:{evidence,
       syllabusImportance:priority.syllabusImportance,amendmentRelevance:priority.amendmentRelevance}});
     }catch(error){report.issues.push({feature:"classification",label:item.label,page:item.page,cause:reason(error)});}
    }catch(error){report.issues.push({label:item.label,page:item.page,cause:reason(error)});}
   }
   const declared=new Set(labels);
   if(extracted.some(item=>!declared.has(item.label)))report.issues.push({cause:"The PDF contains undeclared printed questions or answers"});
   report.readiness.practice=report.indexed;
   const hasChoices=!isAnswer&&(manifest.paper?.choices?.length||
    manifest.items.some(item=>item.parts.some(part=>part.choiceGroup)));
   if(hasChoices&&!manifest.paper)report.readiness.weightageNote="Internal choices require verified paper structure";
   if(!isAnswer&&(!hasChoices||Boolean(report.readiness.paperStructure))&&report.indexed===manifest.items.length&&!report.issues.some(issue=>!issue.feature)&&["PYQ","RTP","MTP"].includes(source.source_type)){
    await intelligence.recordCoverage(actor,job.document_id,job.file_id,manifest.reviewEvidence);
    report.readiness.weightage=true;
   }
   if(!isAnswer&&report.indexed>0)await bind(`UPDATE cp_academic_publication_outbox SET due_ms=0 WHERE state='waiting'
    AND json_array_length(report_json,'$.waiting')>0`).run();
   const next=report.waiting.length?"waiting":report.issues.length?"blocked":"indexed";
   return finish(next,report,next==="waiting"?time+300_000:0);
  }catch(error){
   const attempts=job.attempts+1;
   return finish(attempts>=5?"failed":"queued",{stage:"processing",cause:reason(error)},time+Math.min(600_000,15_000*2**attempts),attempts);
  }
 }

 async function retry(actor,id){
  ensure(actor,"academic.publish");
  const job=await one(`SELECT file_id,ingestion_id FROM cp_academic_publication_outbox j
    WHERE document_id=? AND state IN ('failed','blocked','waiting') AND ${active}`,id);
  if(!job)throw Error("No current publication job is eligible for retry");
  if(job.ingestion_id)await ingestion.retryFailed(actor,job.ingestion_id);
  await bind(`UPDATE cp_academic_publication_outbox AS j SET attempts=0,state='queued',due_ms=0,lease=NULL
   WHERE file_id=? AND state IN ('failed','blocked','waiting') AND ${active}`,job.file_id).run();
  return status(actor,id);
 }

 return {publish,status,retry,runNext};
}
