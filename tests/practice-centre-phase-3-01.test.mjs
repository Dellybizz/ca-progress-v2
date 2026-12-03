import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { readPracticeCentre } from "../lib/tests/practice-centre.mjs";

test("Practice Test Centre scopes exams, respects live release, and uses frozen objective marks", async t => {
  const sqlite = new DatabaseSync(":memory:");
  t.after(() => sqlite.close());
  sqlite.exec(`
    CREATE TABLE question_versions(question_id,revision,chapter,marks_half);
    CREATE TABLE centre_tests(id,title,level,kind,duration,items,owner_id,published_at);
    CREATE TABLE cp_test_papers(test_id,template_id,template_revision);
    CREATE TABLE cp_test_templates(id,revision,blueprint);
    CREATE TABLE centre_attempts(id,user_id,test_id,mode,deadline,submitted_at,score_half);
    CREATE TABLE centre_live_mocks(test_id,starts_at,ends_at,published_at,cancelled_at);
    INSERT INTO question_versions VALUES ('q',1,'chapter-one',8),('q',2,'chapter-two',20),('r',1,'chapter-two',4);
    INSERT INTO centre_tests VALUES
      ('automated','Original chapter paper','intermediate','chapter',20,'[]',NULL,1),
      ('short','Short test','intermediate','chapter',20,'[{"id":"q","revision":1,"options":["A","B"]}]',NULL,1),
      ('long','Long test','intermediate','chapter',45,'[]',NULL,1),
      ('private','Private test','intermediate','chapter',10,'[]','someone',1),
      ('multi','Multiple chapters','intermediate','subject',45,'[{"id":"q","revision":1},{"id":"r","revision":1}]',NULL,1),
      ('live','Live mock','intermediate','mock',90,'[{"id":"q","revision":1,"options":["A","B"]}]',NULL,1),
      ('future','Upcoming mock','intermediate','mock',120,'[]',NULL,1),
      ('other','Other level','final','mock',90,'[]',NULL,1);
    INSERT INTO cp_test_templates VALUES ('original',1,'{"source":{"automated":true}}');
    INSERT INTO cp_test_papers VALUES ('automated','original',1);
    INSERT INTO centre_live_mocks(test_id,starts_at,ends_at,published_at) VALUES ('live',100,400,NULL),('future',600,800,NULL),('other',500,700,NULL);
    INSERT INTO centre_attempts VALUES
      ('done','alice','short','exam',320,210,6),
      ('held','alice','live','exam',330,230,8),
      ('practice','alice','short','practice',350,240,8),
      ('expired','alice','long','exam',290,NULL,NULL),
      ('resume','alice','short','exam',360,NULL,NULL),
      ('foreign','bob','short','exam',305,200,8);
  `);
  const db={prepare(sql){return {bind(...args){return {all:async()=>{
    const params=Object.fromEntries(args.map((value,index)=>[`?${index+1}`,value]));
    return {results:sqlite.prepare(sql).all(params)};
  }};}};}};
  const read=(view,user="alice")=>readPracticeCentre(db,{user,level:"intermediate",view,now:300});
  const result=await read("quick");
  assert.deepEqual({...result.stats},{taken:2,average:75,best:75});
  assert.deepEqual(result.catalogue.map(row=>row.id),["short"]);
  assert.deepEqual(result.recent.map(row=>[row.id,row.score,row.possible,row.embargoed]),[["held",null,null,1],["done",6,8,0]]);
  assert.equal(result.resume.id,"resume");
  assert.equal(result.upcoming.id,"future");
  assert.deepEqual((await read("multiple")).catalogue.map(row=>row.id),["multi"]);
  assert.deepEqual((await read("mock")).catalogue,[]);
  assert.equal((await read("results","bob")).recent[0].id,"foreign");
  assert.deepEqual(await read("quick",null),{stats:null,recent:[],resume:null,upcoming:null,catalogue:[]});
  sqlite.exec("UPDATE centre_live_mocks SET published_at=450 WHERE test_id='live'");
  assert.deepEqual({...((await read("results")).stats)},{taken:2,average:87.5,best:100});
});
