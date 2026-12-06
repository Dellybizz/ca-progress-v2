import {validateDirectQuestions} from "./direct-submission.mjs";
import {text} from "./content.mjs";

export const stagedFiles = Object.freeze([
 ["aa",15,12],["law",15,18],["tax",16,15],["cost",15,14],["audit",15,18]
].flatMap(([subject,mcq,descriptive])=>[
 {name:"ca-inter-"+subject+"-september-2026-part-i-mcq-complete.json",count:mcq},
 {name:"ca-inter-"+subject+"-september-2026-part-ii-descriptive-complete.json",count:descriptive}
]));
const prefix="academic-private/staged/sep2026/";
const attempt="intermediate.new-scheme:2026-09";
function authorize(actor,cap){if(!actor?.id||!actor.capabilities?.includes(cap))throw Object.assign(new Error("Access denied"),{status:403});}
function fail(message){throw Object.assign(new Error(message),{status:422});}
async function load(bucket,name){
 const expected=stagedFiles.find(f=>f.name===name);
 if(!expected)fail("Unknown staged file");
 const object=await bucket.get(prefix+name);
 if(!object||object.size>700000)fail("Staged file unavailable");
 const input=JSON.parse(await object.text());
 const questions=validateDirectQuestions(input);
 if(input.schemaVersion!==3||input.paper.attemptId!==attempt||questions.length!==expected.count||
 questions.some(q=>!q.id.startsWith("sep2026-")||q.expectedRevision!==0))fail("Staged file does not match the replacement inventory");
 return {input,questions};
}
export async function registerStaged({actor,bank,bucket},name){
 authorize(actor,"academic.edit");
 const {input,questions}=await load(bucket,name);
 return bank.saveQuestionBatch(actor,questions,{schemaVersion:3,paper:input.paper,section:input.section});
}
export async function replaceStaged({actor,db,bucket},input){
 authorize(actor,"academic.edit");authorize(actor,"academic.publish");
 if(input?.confirmation!=="REPLACE 153 QUESTIONS")fail("Confirm the full question-bank replacement");
 const evidence=text(input.evidence,"academic review evidence",16000);
 const rights=text(input.rightsReference,"publication rights reference",2000);
 const loaded=await Promise.all(stagedFiles.map(f=>load(bucket,f.name)));
 const all=loaded.flatMap(({input,questions})=>questions.map(q=>({id:q.id,revision:1,paperId:input.paper.paperId,source:q.source})));
 if(all.length!==153||new Set(all.map(q=>q.id)).size!==153)fail("Replacement inventory incomplete");
 const pins=JSON.stringify(all);
 const before=await db.prepare(`SELECT count(*) AS n FROM json_each(?1) p
 JOIN cp_question_import_metadata_v3 m ON m.question_id=json_extract(p.value,'$.id') AND m.revision=1
 JOIN question_versions q ON (q.question_id,q.revision)=(m.question_id,m.revision)
 JOIN cp_direct_question_submissions s ON (s.question_id,s.revision)=(m.question_id,m.revision)
 WHERE q.state IN ('draft','published') AND s.deleted_at IS NULL
 AND json_extract(m.paper_json,'$.attemptId')=?2
 AND json_extract(m.paper_json,'$.paperId')=json_extract(p.value,'$.paperId')
 AND json_extract(s.source_json,'$.primary.referenceUrl')=json_extract(p.value,'$.source.referenceUrl')
 AND json_extract(s.source_json,'$.primary.originalNumber')=json_extract(p.value,'$.source.originalNumber')`).bind(pins,attempt).first();
 if(before?.n!==153)fail("Register all ten staged files before replacing the question bank");
 const countSql=`SELECT count(*) FROM json_each(?1) p JOIN cp_question_import_metadata_v3 m
 ON m.question_id=json_extract(p.value,'$.id') AND m.revision=1
 JOIN question_versions q ON (q.question_id,q.revision)=(m.question_id,m.revision)
 JOIN cp_direct_question_submissions s ON (s.question_id,s.revision)=(m.question_id,m.revision)
 WHERE s.deleted_at IS NULL AND q.state IN ('draft','published') AND json_extract(m.paper_json,'$.attemptId')='intermediate.new-scheme:2026-09'`;
 // One D1 batch is atomic: preserve old revisions for history and do not leave an empty catalogue.
 // CHECK on the transaction guard rolls back all statements if the batch inventory has changed.
 const statements=[
 db.prepare("INSERT INTO cp_question_replacement_guards(id,expected_count,actual_count) VALUES(?,153,("+countSql.replace("?1","?2")+"))").bind(crypto.randomUUID(),pins),
 db.prepare(`INSERT INTO cp_question_publication_archive(question_id,revision,archived_by,reason)
 SELECT q.question_id,q.revision,?2,'September 2026 question bank replacement' FROM question_versions q
 WHERE q.state='published' AND NOT EXISTS(SELECT 1 FROM json_each(?1) p WHERE json_extract(p.value,'$.id')=q.question_id AND q.revision=1)
 ON CONFLICT DO NOTHING`).bind(pins,actor.id),
 db.prepare(`DELETE FROM cp_question_publication_archive WHERE revision=1 AND question_id IN(SELECT json_extract(value,'$.id') FROM json_each(?))`).bind(pins),
 db.prepare(`INSERT INTO cp_direct_verified_occurrences(id,question_id,question_revision,paper_node_id,source_type,attempt_id,series_number,original_number,reference_url,reviewer_id,review_evidence,rights_reference)
 SELECT 'sep2026-reviewed:'||json_extract(p.value,'$.id'),json_extract(p.value,'$.id'),1,json_extract(p.value,'$.paperId'),
 json_extract(p.value,'$.source.type'),json_extract(p.value,'$.source.attemptId'),json_extract(p.value,'$.source.series'),
 json_extract(p.value,'$.source.originalNumber'),json_extract(p.value,'$.source.referenceUrl'),?2,?3,?4
 FROM json_each(?1) p WHERE NOT EXISTS(SELECT 1 FROM cp_direct_verified_occurrences v WHERE v.question_id=json_extract(p.value,'$.id') AND v.question_revision=1)
 `).bind(pins,actor.id,evidence,rights),
 db.prepare(`UPDATE cp_question_bank_versions SET reviewer_id=?2,review_evidence=?3 WHERE reviewer_id IS NULL AND revision=1 AND question_id IN(SELECT json_extract(value,'$.id') FROM json_each(?1))`).bind(pins,actor.id,evidence),
 db.prepare(`UPDATE question_versions SET state='published',published_at=CURRENT_TIMESTAMP WHERE state='draft' AND revision=1 AND question_id IN(SELECT json_extract(value,'$.id') FROM json_each(?))`).bind(pins),
 db.prepare(`INSERT INTO cp_question_replacement_guards(id,expected_count,actual_count)
 VALUES(?,153,(SELECT count(*) FROM cp_public_question_headers WHERE revision=1 AND question_id IN(SELECT json_extract(value,'$.id') FROM json_each(?))))`).bind(crypto.randomUUID(),pins)
 ];
 const result=await db.batch(statements);
 return {published:153,removed:result[1].meta.changes,verifiedSources:result[3].meta.changes};
}
