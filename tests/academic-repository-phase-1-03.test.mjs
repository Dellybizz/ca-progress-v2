import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { taxonomySeed } from "../d1/seeds/phase-1-03-taxonomy.mjs";

const migrations = [
  "0001_phase2_platform", "0002_phase2_billing_mentor_catalog", "0099_curated_resource_library",
  "0100_question_bank", "0101_test_centre", "0105_centre_revision",
  "0107_curated_archive_controls", "0108_resource_ai_usage",
];
const sql = name => readFileSync(new URL("../d1/migrations/" + name + ".sql", import.meta.url), "utf8");
const migration = sql("0109_academic_repository_foundation");
const revisionId = "intermediate.new-scheme.bos-2026-05.r1";
const schemeId = "intermediate.new-scheme";
const attemptId = schemeId + ":2026-05";
const topicId = schemeId + ".p3.b.c8.blocked-credits";

function fixture(t) {
  const db = new DatabaseSync(":memory:");
  t.after(() => db.close());
  db.exec("PRAGMA foreign_keys=ON");
  for (const name of migrations) db.exec(sql(name));
  db.exec(`
    INSERT INTO app_users(user_id) VALUES ('student'),('other');
    INSERT INTO profiles(user_id,display_name) VALUES ('student','Fixture learner');
    INSERT INTO notes(id,user_id,owner_label,title,body_html,body_text,visibility,moderation_status)
      VALUES ('note','student','Fixture learner','Title','<p>Original</p>','Original','private','approved');
    INSERT INTO curated_resources(id,level,subject,year,session,category,scheme,title,state,paper_key,paper_hash,updated_by,updated_at)
      VALUES ('resource','intermediate','Taxation',2026,'May','pyq','New Scheme','Taxation','published','legacy.pdf','hash','staff','v1');
    INSERT INTO question_versions(question_id,revision,state,resource_id,level,subject,chapter,scheme,applicability,difficulty,title,marks_half,content,actor_id,created_at)
      VALUES ('legacy',1,'published','resource','intermediate','Taxation','ITC','New Scheme','historical','standard','Existing question',2,'{"solution":"private legacy solution"}','staff','2026-01-01');
    INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at)
      VALUES ('existing','Existing mock','intermediate','mock',30,'[{"id":"legacy","revision":1}]','staff','v1');
    INSERT INTO centre_attempts(id,user_id,test_id,deadline,answers)
      VALUES ('legacy-attempt','student','existing',9999999999999,'{"legacy":"1"}');
  `);
  return db;
}
function seed(db) {
  db.exec("BEGIN");
  try {
    for (const { sql, params } of taxonomySeed()) db.prepare(sql).run(...params);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
function migrate(t) {
  const db = fixture(t);
  db.exec(migration);
  seed(db);
  return db;
}
function question(db, id) {
  db.prepare(`INSERT INTO question_versions(question_id,revision,state,level,subject,chapter,scheme,applicability,difficulty,title,marks_half,content,actor_id,created_at)
    VALUES (?,1,'draft','intermediate','Taxation','ITC','New Scheme','pending','standard','New question',2,'{}','staff','2026-12-01')`).run(id);
}
function source(db) {
  db.prepare(`INSERT INTO cp_source_documents
    (id,identity_key,taxonomy_revision_id,paper_node_id,scheme_node_id,attempt_id,source_type,requires_attempt,supports_series,
      original_designation,original_paper_label,series_status,curated_resource_id)
    VALUES ('doc','official-example',?,?,?,?,'PYQ',1,0,'May 2026','Paper 3','not-stated','resource')`)
    .run(revisionId,schemeId+".p3",schemeId,attemptId);
  db.exec(`INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count)
    VALUES ('original','doc',1,'original',printf('%064d',1),'fixture/original.pdf',1024,10);
    INSERT INTO cp_document_files(id,document_id,revision,role,sha256,object_key,byte_count,page_count,derived_from_file_id)
    VALUES ('edition','doc',1,'edition',printf('%064d',2),'fixture/edition.pdf',1024,10,'original');`);
}
function publishCanonical(db) {
  question(db,"new");
  db.exec(`
    INSERT INTO cp_case_versions VALUES ('case',1,'published','[{"text":"Shared scenario"}]');
    INSERT INTO cp_question_parts(question_id,revision,part_key,depth,label,ordinal,prompt_blocks,scenario_id,scenario_revision)
      VALUES ('new',1,'parent',0,'Q1',1,'[]','case',1);
    INSERT INTO cp_question_parts(question_id,revision,part_key,depth,parent_key,parent_depth,label,ordinal,prompt_blocks)
      VALUES ('new',1,'child',1,'parent',0,'(a)',1,'[{"text":"Public prompt"}]');
    INSERT INTO cp_mcq_options VALUES ('new',1,'child','a','A',1,'[{"text":"Public option A"}]'),
      ('new',1,'child','b','B',2,'[{"text":"Public option B"}]');
    UPDATE question_versions SET state='published' WHERE question_id='new';
    INSERT INTO cp_answer_versions(id,question_id,question_revision,revision,state,solution_blocks)
      VALUES ('answer','new',1,1,'draft','[{"text":"Private solution"}]');
    INSERT INTO cp_answer_keys VALUES ('answer','new',1,'child','b');
    INSERT INTO cp_marking_rubrics VALUES ('answer','new',1,'child',1,'Private scoring step',2);
    UPDATE cp_answer_versions SET state='published' WHERE id='answer';
  `);
}

test("upgrade and seed preserve all established user, material and examination rows", t => {
  const db = fixture(t);
  const legacy = ["app_users","profiles","notes","curated_resources","question_versions","centre_tests","centre_attempts"];
  const snapshot = () => legacy.map(name => db.prepare("SELECT * FROM " + name).all());
  const before = snapshot();
  db.exec(migration);
  seed(db); seed(db);
  assert.deepEqual(snapshot(),before);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
  assert.equal(db.prepare("PRAGMA integrity_check").get().integrity_check,"ok");
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_taxonomy_nodes").get().n,168);
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_attempt_keys").get().n,9);
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_attempt_keys WHERE material_revision_id IS NOT NULL").get().n,3);
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_source_types").get().n,8);
  assert.equal(db.prepare("SELECT id FROM cp_question_masters").get().id,"legacy");
  assert.throws(()=>db.exec("UPDATE cp_taxonomy_memberships SET label='Changed'"),/immutable/);
  assert.equal(db.prepare("SELECT version FROM _ca_schema_migrations WHERE version='0109'").get().version,"0109");
});

test("original occurrences retain printed references, allow repeats and keep numerical variants distinct", t => {
  const db = migrate(t);
  source(db);question(db,"same");question(db,"variant");
  const occurrence = db.prepare(`INSERT INTO cp_question_occurrences(id,question_id,question_revision,original_file_id,
    occurrence_key,original_number,pdf_page,marks_half,verification_state) VALUES (?,?,1,?,?,?,?,?,'verified')`);
  occurrence.run("o1","same","original","page-3/Q3(a)","Q3(a)",3,2);
  occurrence.run("o2","same","original","page-4/Q4(b)","Q4(b)",4,3);
  occurrence.run("o3","variant","original","page-5/Q5","Q5",5,2);
  db.exec("INSERT INTO cp_question_relationships VALUES ('same','variant','numeric_variant','verified')");
  assert.throws(()=>occurrence.run("duplicate","same","original","page-3/Q3(a)","Q3(a)",3,2),/UNIQUE/);
  assert.throws(()=>occurrence.run("bad-page","same","original","missing","Q7",11,2),/original page/);
  assert.throws(()=>occurrence.run("bad-file","same","edition","edition-page","Q3(a)",3,2),/original page/);
  assert.throws(()=>db.exec("UPDATE cp_question_occurrences SET original_number='Q10' WHERE id='o1'"),/immutable/);
  assert.throws(()=>db.exec("UPDATE cp_document_files SET object_key='changed' WHERE id='original'"),/immutable/i);
  assert.throws(()=>occurrence.run("fraction","same","original","new-locator","Q6",6,1.25),/CHECK/);
  assert.throws(()=>db.exec("UPDATE cp_source_documents SET attempt_id=NULL WHERE id='doc'"),/immutable/);
  db.exec("INSERT INTO cp_document_sections VALUES ('original','part-2',NULL,'Part II',1,3,5)");
  assert.throws(()=>db.exec(`INSERT INTO cp_question_occurrences
    (id,question_id,question_revision,original_file_id,section_key,occurrence_key,original_number,pdf_page)
    VALUES ('out-of-section','same',1,'original','part-2','part-2/outside','Q1',2)`),/outside/);
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_question_occurrences WHERE question_id='same'").get().n,2);
});

test("public projections exclude answers and freeze published content", t => {
  const db=migrate(t);
  publishCanonical(db);
  for(const name of ["cp_public_question_headers","cp_public_question_parts","cp_public_mcq_options"]){
    const data=JSON.stringify(db.prepare("SELECT * FROM "+name).all());
    assert.doesNotMatch(data,/Private|private legacy solution|rubric|correct/);
  }
  assert.match(db.prepare("SELECT prompt_blocks FROM cp_public_question_parts WHERE part_key='child'").get().prompt_blocks,/Public prompt/);
  assert.throws(()=>db.exec("UPDATE cp_mcq_options SET original_label='Z'"),/immutable/);
  assert.throws(()=>db.exec("UPDATE cp_question_parts SET depth=4 WHERE part_key='child'"),/immutable/);
  assert.throws(()=>db.exec("DELETE FROM cp_answer_keys"),/immutable/);
  assert.throws(()=>db.exec("UPDATE cp_marking_rubrics SET marks_half=10"),/immutable/);
  assert.throws(()=>db.exec("UPDATE cp_case_versions SET prompt_blocks='[]' WHERE scenario_id='case'"),/immutable/);
  db.prepare("INSERT INTO cp_question_academic_links VALUES ('new',1,?,?,'topic',1)").run(revisionId,topicId);
  assert.throws(()=>db.prepare("INSERT INTO cp_question_academic_links VALUES ('new',1,?,?,'topic',0)").run(revisionId,topicId+".cgst-17-5"),/Invalid topic/);
});

test("practice, owned notes, and exam responses respect owner, deadline and frozen pins", t => {
  const db=migrate(t);
  publishCanonical(db);
  db.exec(`
    INSERT INTO cp_practice_sessions(id,user_id,state) VALUES ('practice','student','active');
    INSERT INTO cp_practice_session_items VALUES ('practice-item','practice','student',1,'new',1);
    INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind) VALUES ('revealed','practice-item','student','req-1','reveal');
    INSERT INTO cp_question_note_links VALUES ('note','student','new');
    INSERT INTO cp_test_templates VALUES ('template',1,'Mock',30,'{}');
    INSERT INTO centre_tests(id,title,level,kind,duration,items,actor_id,published_at)
      VALUES ('new-test','New mock','intermediate','mock',30,'[]','staff','v1');
    INSERT INTO cp_test_papers(test_id,template_id,template_revision) VALUES ('new-test','template',1);
    INSERT INTO cp_test_paper_items VALUES ('new-test','item',1,'new',1,'answer',2);
    UPDATE cp_test_papers SET state='frozen' WHERE test_id='new-test';
    INSERT INTO centre_attempts(id,user_id,test_id,deadline) VALUES ('new-attempt','student','new-test',9999999999999);
    INSERT INTO cp_test_responses(attempt_id,user_id,test_id,item_key,response_json)
      VALUES ('new-attempt','student','new-test','item','"b"');
  `);
  assert.throws(()=>db.exec("INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind) VALUES ('cross','practice-item','other','req-1','reveal')"),/FOREIGN KEY/);
  assert.throws(()=>db.exec("INSERT INTO cp_question_note_links VALUES ('note','other','legacy')"),/FOREIGN KEY/);
  assert.throws(()=>db.exec("INSERT INTO cp_question_attempts(id,item_id,user_id,request_key,kind) VALUES ('replay','practice-item','student','req-1','reveal')"),/UNIQUE/);
  assert.throws(()=>db.exec("UPDATE cp_test_paper_items SET marks_half=4 WHERE test_id='new-test'"),/immutable/);
  assert.throws(()=>db.exec("UPDATE centre_tests SET duration=20 WHERE id='new-test'"),/immutable/);
  assert.throws(()=>db.exec("UPDATE cp_test_responses SET response_json='null'"),/stale/);
  db.exec("UPDATE cp_test_responses SET response_json='null',revision=2");
  db.exec("UPDATE centre_attempts SET deadline=1 WHERE id='new-attempt'");
  assert.throws(()=>db.exec("UPDATE cp_test_responses SET response_json='null',revision=3"),/closed/);
  assert.throws(()=>db.exec("INSERT INTO cp_test_results(attempt_id,user_id,test_id,awarded_half,available_half) VALUES ('new-attempt','student','new-test',1,2)"),/submitted/);
  db.exec("UPDATE centre_attempts SET submitted_at=1 WHERE id='new-attempt'");
  db.exec("INSERT INTO cp_test_results(attempt_id,user_id,test_id,awarded_half,available_half,state,released_at_ms) VALUES ('new-attempt','student','new-test',1,2,'released',2)");
  assert.throws(()=>db.exec("UPDATE cp_test_results SET awarded_half=2"),/immutable/);
  db.exec("DELETE FROM app_users WHERE user_id='student'");
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_test_results").get().n,0);
  assert.equal(db.prepare("SELECT count(*) AS n FROM cp_question_attempts").get().n,0);
  assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(),[]);
});

test("uncommitted migration rolls back without changing the previous schema or rows", t => {
  const db=fixture(t);
  const before=db.prepare("SELECT name,type FROM sqlite_schema ORDER BY name").all();
  db.exec("BEGIN");
  db.exec(migration);
  assert.throws(()=>db.exec("INSERT INTO cp_taxonomy_nodes(id,kind) VALUES ('bad','invented')"),/CHECK/);
  db.exec("ROLLBACK");
  assert.deepEqual(db.prepare("SELECT name,type FROM sqlite_schema ORDER BY name").all(),before);
  assert.equal(db.prepare("SELECT body_text FROM notes WHERE id='note'").get().body_text,"Original");
});
