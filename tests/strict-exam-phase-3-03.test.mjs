import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { finalizeExpiredExams, hasRecoveredDraft, remainingSeconds } from "../lib/tests/strict-session.mjs";

test("server expiry is owner scoped, computes pinned scores and closes exactly once",async t=>{
  const sql=new DatabaseSync(":memory:");
  t.after(()=>sql.close());
  sql.exec(`CREATE TABLE _ca_schema_migrations(version,description,source_freeze_commit);
    CREATE TABLE centre_attempts(id TEXT PRIMARY KEY,user_id,test_id,mode,deadline,submitted_at,score_half,revision DEFAULT 0,answers,locked_questions DEFAULT '[]');
    CREATE TABLE centre_tests(id PRIMARY KEY,items,duration);
    CREATE TABLE question_versions(question_id,revision,marks_half);
    CREATE TABLE cp_test_paper_items(test_id,question_id,question_revision,answer_id,marks_half);
    CREATE TABLE cp_answer_keys(answer_id,question_id,question_revision,part_key,option_key);
    CREATE TABLE cp_mcq_options(question_id,revision,part_key,option_key,ordinal);
    INSERT INTO centre_tests VALUES('legacy','[{"id":"q","revision":1,"options":["A","B"],"correct":1}]',10),
      ('prepared','[{"id":"q","revision":1,"options":[]}]',10);
    INSERT INTO question_versions VALUES('q',1,8),('q',2,50);
    INSERT INTO cp_test_paper_items VALUES('prepared','q',1,'key',6);
    INSERT INTO cp_answer_keys VALUES('key','q',1,'root','b');
    INSERT INTO cp_mcq_options VALUES('q',1,'root','a',1),('q',1,'root','b',2);
  `);
  sql.exec(readFileSync(new URL("../d1/migrations/0122_strict_exam_integrity.sql",import.meta.url),"utf8"));
  sql.exec(readFileSync(new URL("../d1/migrations/0131_upload_only_attempts.sql",import.meta.url),"utf8"));
  const insert=sql.prepare(`INSERT INTO centre_attempts(id,user_id,test_id,mode,deadline,answers) VALUES(?,?,?,'exam',?,'{"q":"1"}')`);
  insert.run("expired","alice","prepared",100);
  insert.run("foreign","bob","legacy",100);
  insert.run("active","alice","legacy",Date.now()+60_000);
  insert.run("upload","alice","prepared",100);
  sql.exec("UPDATE centre_attempts SET upload_only=1 WHERE id=\x27upload\x27");
  const db={prepare(statement){return {bind(...args){return {run:async()=>sql.prepare(statement).run(Object.fromEntries(args.map((value,i)=>[`?${i+1}`,value])))}}}}};
  assert.throws(()=>sql.exec("UPDATE centre_attempts SET answers='{}' WHERE id='expired'"),/locked/);
  assert.throws(()=>sql.exec("UPDATE centre_attempts SET deadline=200 WHERE id='expired'"),/immutable/);
  await finalizeExpiredExams(db,"bob","expired");
  assert.equal(sql.prepare("SELECT submitted_at FROM centre_attempts WHERE id='expired'").get().submitted_at,null);
  await finalizeExpiredExams(db,"alice","expired");
  await finalizeExpiredExams(db);
  await finalizeExpiredExams(db);
  assert.deepEqual(sql.prepare("SELECT id,submitted_at,score_half,close_reason,revision FROM centre_attempts ORDER BY id").all().map(row=>Object.values(row)),[
    ["active",null,null,null,0],["expired",100,6,"expired",1],["foreign",100,8,"expired",1],["upload",100,null,"expired",1]
  ]);
  assert.throws(()=>sql.exec("UPDATE centre_attempts SET submitted_at=NULL WHERE id='expired'"),/locked/);
});

test("countdown uses an elapsed interval and recovery requires the same accepted revision",()=>{
  assert.equal(remainingSeconds(60_000,40_000,2_500),18);
  assert.equal(remainingSeconds(60_000,40_000,21_000),0);
  assert.equal(hasRecoveredDraft({revision:4,answers:{q:"1"}},4),true);
  assert.equal(hasRecoveredDraft({revision:3,answers:{q:"1"}},4),false);
  assert.equal(hasRecoveredDraft({revision:4,answers:{q:{correct:true}}},4),false);
});
