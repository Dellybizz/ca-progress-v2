import 'server-only';
import {getD1RuntimeDatabase as db} from '@/lib/data/d1/client';
import {getCuratedResource} from '@/lib/resources/curated-service';
import {resourceLevels} from '@/lib/resources/curated-types';
import {noOpenStrictTestSql} from '@/lib/academic/assessment/answer-embargo.mjs';
import {field,validateContent,type Content} from './content';

export type QuestionVersion={
 question_id:string;revision:number;state:'draft'|'published';resource_id:string|null;
 source_page:number|null;source_number:string|null;source_paper_key:string|null;
 level:string;subject:string;chapter:string;scheme:string;applicability:string;
 difficulty:string;title:string;marks_half:number;content:string;
};
export async function latestQuestions() {
 return (await db().prepare(`SELECT v.* FROM question_versions v WHERE json_extract(v.content,'$.structuredBank') IS NULL AND v.revision=
 (SELECT MAX(r.revision) FROM question_versions r WHERE r.question_id=v.question_id)
 ORDER BY v.created_at DESC`).all<QuestionVersion>()).results??[];
}
export async function practiceQuestions(level:string,subject:string,chapter:string,source='',kind='',topic='',search='') {
 const stop=new Set(['a','an','for','of','on','the','with','show','find','about','questions','question','me','and','from']);
 const tokens=[...new Set(search.toLowerCase().match(/[\p{L}\p{N}]+/gu)??[])].filter(token=>!stop.has(token)).slice(0,8);
 return (await db().prepare(`SELECT v.question_id,v.revision,v.title,v.subject,v.chapter,v.scheme,v.applicability,v.difficulty,v.marks_half,
 v.source_page,v.source_number,r.id AS resource_id,r.category AS source_category,
 json_extract(v.content,'$.questionType') AS question_type,json_extract(v.content,'$.topic') AS topic
 FROM question_versions v LEFT JOIN curated_resources r ON r.id=v.resource_id AND r.state='published' AND r.paper_key=v.source_paper_key
 WHERE v.state='published' AND EXISTS(SELECT 1 FROM cp_public_question_headers h WHERE h.question_id=v.question_id AND h.revision=v.revision) AND json_extract(v.content,'$.structuredBank') IS NULL AND v.level=?1 AND (?2='' OR v.subject=?2 COLLATE NOCASE)
 AND (?3='' OR v.chapter=?3 COLLATE NOCASE) AND (?4='' OR r.category=?4)
 AND (?5='' OR json_extract(v.content,'$.questionType')=?5)
 AND (?6='' OR json_extract(v.content,'$.topic')=?6 COLLATE NOCASE)
 AND NOT EXISTS(SELECT 1 FROM json_each(?7) token WHERE instr(LOWER(v.title||' '||v.subject||' '||v.chapter||' '||
  COALESCE(json_extract(v.content,'$.topic'),'')||' '||COALESCE(r.category,'')),token.value)=0)
 AND v.revision=(SELECT MAX(latest.revision)
 FROM question_versions latest WHERE latest.question_id=v.question_id AND latest.state='published')
 ORDER BY v.subject,v.chapter,v.title LIMIT 100`).bind(level,subject,chapter,source,kind,topic,JSON.stringify(tokens))
 .all<Pick<QuestionVersion,'question_id'|'revision'|'title'|'subject'|'chapter'|'scheme'|'applicability'|'difficulty'|'marks_half'|'resource_id'|'source_number'|'source_page'> & {source_category:string|null;question_type:string|null;topic:string|null}>()).results??[];
}
export async function questionFacets(level:string) {
 return (await db().prepare(`SELECT DISTINCT subject,chapter,json_extract(content,'$.topic') AS topic
 FROM question_versions v WHERE state='published' AND EXISTS(SELECT 1 FROM cp_public_question_headers h WHERE h.question_id=v.question_id AND h.revision=v.revision) AND json_extract(v.content,'$.structuredBank') IS NULL AND level=?
 AND revision=(SELECT MAX(r.revision) FROM question_versions r WHERE r.question_id=v.question_id AND r.state='published')
 ORDER BY subject,chapter`).bind(level).all<{subject:string;chapter:string;topic:string|null}>()).results??[];
}
// Test builders and graders can pin this exact immutable question and rubric.
export async function publishedQuestion(id:string,revision:number) {
 const row=await db().prepare("SELECT * FROM question_versions WHERE question_id=? AND revision=? AND state='published' AND json_extract(content,'$.structuredBank') IS NULL").bind(id,revision).first<QuestionVersion>();
 return row?{...row,body:JSON.parse(row.content) as Content}:null;
}
export async function canReadStudentSolutions(userId:string) {
 const gate=await db().prepare(`SELECT ${noOpenStrictTestSql} AS allowed`).bind(userId).first<{allowed:number}>();
 return gate?.allowed===1;
}
export async function legacyPracticeSolution(id:string,revision:number,userId:string) {
 const row=await db().prepare(`SELECT content FROM question_versions WHERE question_id=? AND revision=? AND state='published'
   AND json_extract(content,'$.structuredBank') IS NULL AND ${noOpenStrictTestSql}`).bind(id,revision,userId).first<{content:string}>();
 return row?JSON.parse(row.content) as Content:null;
}
export async function saveQuestion(form:FormData,actor:string) {
 const id=field(form.get('id'),'question ID',36,true), revision=Number(form.get('revision'));
 if(id&&(!Number.isSafeInteger(revision)||revision<1)) throw Error('Refresh before editing this question.');
 const level=field(form.get('level'),'level'),difficulty=field(form.get('difficulty'),'difficulty');
 if(!resourceLevels.some(v=>v===level)||!['introductory','standard','advanced'].includes(difficulty)) throw Error('Choose a valid level and difficulty.');
 const {content,marksHalf}=validateContent(String(form.get('content')??''), form.has('question_type') ? {questionType:form.get('question_type'),topic:form.get('topic')} : undefined);
 const resourceId=field(form.get('resource_id'),'source resource',36,true);
 const resource=resourceId?await getCuratedResource(resourceId,true):null;
 const page=resourceId?Number(form.get('source_page')):null;
 if(resourceId&&(!resource||resource.level!==level||page===null||!Number.isInteger(page)||page<1||page>10000)) throw Error('Choose a source PDF for this level and enter its page number.');
 const sourceNumber=resourceId?field(form.get('source_number'),'source question number',80):null;
 const row=await db().prepare(`INSERT INTO question_versions
 (question_id,revision,state,resource_id,source_page,source_number,source_paper_key,level,subject,chapter,scheme,applicability,difficulty,title,marks_half,content,actor_id,created_at)
 SELECT ?,?,'draft',?,?,?,?,?,?,?,?,?,?,?,?,?,?,?
 ${id ? "WHERE ?=(SELECT MAX(revision) FROM question_versions WHERE question_id=? HAVING count(json_extract(content,'$.structuredBank'))=0)" : ''} RETURNING question_id`)
 .bind(id||crypto.randomUUID(),id?revision+1:1,resourceId||null,page,sourceNumber,resource?.paper_key??null,level,
 field(form.get('subject'),'subject'),field(form.get('chapter'),'chapter'),field(form.get('scheme'),'scheme'),
 field(form.get('applicability'),'applicability',240,true),difficulty,field(form.get('title'),'title'),marksHalf,JSON.stringify(content),
 actor,new Date().toISOString(),...(id?[revision,id]:[])).first();
 if(!row) throw Error('This question changed. Refresh before saving.');
}
export async function publishQuestion(id:string,revision:number,actor:string) {
 const row=await db().prepare(`UPDATE question_versions SET state='published',published_at=?,actor_id=?
 WHERE question_id=? AND revision=? AND state='draft' AND json_extract(content,'$.structuredBank') IS NULL AND revision=(SELECT MAX(r.revision)
 FROM question_versions r WHERE r.question_id=question_versions.question_id)
 AND (resource_id IS NULL OR EXISTS(SELECT 1 FROM curated_resources r WHERE r.id=resource_id AND r.state='published' AND r.paper_key=source_paper_key))
 RETURNING question_id`).bind(new Date().toISOString(),actor,id,revision).first();
 if(!row) throw Error('The draft changed or its source PDF still needs review and publication.');
}

/** Search only independently reviewed, published structured versions. */
export async function structuredPracticeQuestions(level:string,subject:string,chapter:string,source:string,kind:string,topic:string,search:string) {
 return (await db().prepare(`SELECT q.question_id,q.revision,q.title,q.subject,q.chapter,b.format
 FROM cp_public_question_headers q JOIN cp_question_bank_versions b ON (b.question_id,b.revision)=(q.question_id,q.revision)
 WHERE b.reviewer_id IS NOT NULL AND q.level=?1 AND (?2='' OR q.subject=?2 COLLATE NOCASE)
 AND (?3='' OR q.chapter=?3 COLLATE NOCASE) AND (?5='' OR b.format=?5)
 AND (?7='' OR instr(lower(q.title||' '||q.subject||' '||q.chapter),lower(?7))>0)
 AND (?4='' OR EXISTS(SELECT 1 FROM cp_question_occurrences o JOIN cp_document_files f ON f.id=o.original_file_id
  JOIN cp_source_documents d ON d.id=f.document_id WHERE o.question_id=q.question_id AND o.question_revision=q.revision
  AND o.verification_state='verified' AND d.rights_state='authorized' AND d.source_type=?4 COLLATE NOCASE))
 AND (?6='' OR EXISTS(SELECT 1 FROM cp_question_academic_links l JOIN cp_taxonomy_memberships m
  ON (m.revision_id,m.node_id)=(l.taxonomy_revision_id,l.node_id) WHERE l.question_id=q.question_id
  AND l.question_revision=q.revision AND m.label=?6 COLLATE NOCASE))
 AND q.revision=(SELECT max(v.revision) FROM cp_public_question_headers v WHERE v.question_id=q.question_id)
 ORDER BY q.subject,q.chapter,q.title LIMIT 100`).bind(level,subject,chapter,source,kind,topic,search)
 .all<{question_id:string;revision:number;title:string;subject:string;chapter:string;format:string}>()).results??[];
}
