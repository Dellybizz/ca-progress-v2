export async function freezeSuppliedOriginal({db,applicability},actor,fileId){
 const bind=(sql,...args)=>db.prepare(sql).bind(...args);
 const source=await bind(`SELECT j.report_json AS report,m.manifest_json AS manifest,
  d.attempt_id AS attemptId,d.source_type AS sourceType,d.original_designation AS title,d.scheme_node_id AS scheme
  FROM cp_academic_publication_outbox j JOIN cp_publication_manifests m USING(file_id)
  JOIN cp_source_documents d ON d.id=j.document_id
  JOIN cp_document_repository_state s ON s.document_id=d.id AND s.approved_file_id=j.file_id AND s.current_original_id=j.file_id
  WHERE j.file_id=? AND s.stage='published' AND d.rights_state='authorized'
   AND d.document_kind='question-paper' AND d.source_type IN ('PYQ','RTP','MTP')
   AND d.attempt_id IS NOT NULL AND d.official_url IS NOT NULL`,fileId).first();
 if(!source)return null;
 const {paper,items}=JSON.parse(source.manifest);
 const report=JSON.parse(source.report);
 if(!paper||!report.readiness?.weightage||!report.readiness?.paperStructure||
    paper.durationMinutes>300||paper.offeredMarksHalf!==paper.attemptableMarksHalf||
    paper.choices?.length||items.some(item=>item.parts.some(part=>part.choiceGroup)))return null;
 const id=fileId;
 if(await bind("SELECT 1 FROM cp_test_papers WHERE test_id=? AND state='frozen'",id).first())return id;
 const {results}=await bind(`SELECT i.printed_label AS originalNumber,i.master_id AS id,i.revision,o.id AS occurrenceId,o.marks_half AS marksHalf
   FROM cp_publication_items i JOIN cp_question_occurrences o ON o.id=i.occurrence_id
   JOIN cp_public_question_headers q ON (q.question_id,q.revision)=(i.master_id,i.revision)
   WHERE i.file_id=? AND o.verification_state='verified'`,fileId).all();
 if(results.length!==paper.questionOrder.length||results.reduce((sum,row)=>sum+row.marksHalf,0)!==paper.attemptableMarksHalf)return null;
 const byLabel=new Map(results.map(row=>[row.originalNumber,row]));
 const pins=paper.questionOrder.map((label,index)=>({...byLabel.get(label),ordinal:index+1}));
 if(pins.some(pin=>!pin.id||!(pin.marksHalf>0)))return null;
 const decisions=await Promise.all(pins.map(pin=>applicability.evaluate(pin,source.attemptId)));
 if(decisions.some(decision=>decision.status!=="applicable"||!decision.answerId))return null;
 const template={selectionVersion:1,marksHalf:paper.attemptableMarksHalf,
  source:{approved:true,automated:true,fileId,originalAttemptId:source.attemptId,sourceType:source.sourceType,
   instructions:paper.instructions.map(block=>block.text).join("\n"),sections:paper.sections},
  release:{mode:"immediate",answers:"on-result-release"},pins};
 const duration=[...template.source.instructions.matchAll(/(?:duration|time allowed)\b[^\d\n]{0,70}(\d+)\s*(hours?|hrs?|minutes?|mins?)\b/gi)]
  .map(match=>Number(match[1])*(/^(?:h|hr)/i.test(match[2])?60:1));
 if(!duration.length||duration.some(minutes=>minutes!==paper.durationMinutes))return null;
 await db.batch([
  bind(`INSERT INTO cp_test_templates(id,revision,title,duration_minutes,blueprint) VALUES(?,1,?,?,?)
    ON CONFLICT(id,revision) DO NOTHING`,id,source.title,paper.durationMinutes,JSON.stringify(template)),
  bind(`INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at,owner_id)
    VALUES(?,?,?,'subject',?,?,?,CURRENT_TIMESTAMP,NULL) ON CONFLICT(id) DO NOTHING`,
    id,source.title,source.scheme.split(".")[0],paper.durationMinutes,JSON.stringify(pins),actor.id),
  bind(`INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES(?,?,1)
    ON CONFLICT(test_id) DO NOTHING`,id,id),
  ...pins.map((pin,index)=>bind(`INSERT INTO cp_test_paper_items(test_id,item_key,ordinal,question_id,question_revision,answer_id,marks_half)
    SELECT ?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM cp_test_papers WHERE test_id=? AND state='draft')`,
    id,String(pin.ordinal),pin.ordinal,pin.id,pin.revision,decisions[index].answerId,pin.marksHalf,id)),
  bind("UPDATE cp_test_papers SET state='frozen' WHERE test_id=? AND state='draft'",id),
 ]);
 return id;
}
