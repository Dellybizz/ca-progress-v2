import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import { noOpenStrictTestSql } from "../lib/academic/assessment/answer-embargo.mjs";
import { vettedOriginalPdf } from "../lib/resources/official-original.mjs";
import { approvedEditionMatches,editionReviewEvidence,EDITION_CHECKS } from "../lib/academic/repository/edition-review.mjs";

test("an unfinalized strict attempt embargoes answers even past deadline, without embargoing practice sessions",()=>{
 const db=new DatabaseSync(":memory:");
 try {
  db.exec(`CREATE TABLE centre_attempts(user_id TEXT,mode TEXT,deadline INTEGER,submitted_at INTEGER,test_id TEXT);
    CREATE TABLE centre_live_mocks(test_id TEXT,published_at INTEGER);
    INSERT INTO centre_attempts VALUES('learner','practice',1,NULL,'practice'),('other','exam',1,NULL,'other')`);
  const gate=db.prepare(`SELECT ${noOpenStrictTestSql} AS allowed`);
  assert.equal(gate.get("learner").allowed,1);
  db.exec("INSERT INTO centre_attempts VALUES('learner','exam',1,NULL,'mock')");
  assert.equal(gate.get("learner").allowed,0);
  db.exec("UPDATE centre_attempts SET submitted_at=1 WHERE user_id='learner' AND mode='exam'");
  assert.equal(gate.get("learner").allowed,1);
  db.exec("INSERT INTO centre_live_mocks VALUES('mock',NULL)");
  assert.equal(gate.get("learner").allowed,0);
  db.exec("UPDATE centre_live_mocks SET published_at=1 WHERE test_id='mock'");
  assert.equal(gate.get("learner").allowed,1);
 } finally { db.close(); }
});

test("original resolver accepts only the approved HTTPS ICAI PDF host",()=>{
 const source="https://resource.cdn.icai.org/example.pdf";
 assert.equal(vettedOriginalPdf(source),source);
 for(const input of ["http://resource.cdn.icai.org/a.pdf","https://resource.cdn.icai.org.evil.test/a.pdf",
   "https://resource.cdn.icai.org:8443/a.pdf","https://user@resource.cdn.icai.org/a.pdf",
   "https://resource.cdn.icai.org/page.html",null]) assert.equal(vettedOriginalPdf(input),null);
});

test("an edition approval is bound to the exact file, visual audit, and declared review checks",()=>{
 const file={sha256:"a".repeat(64),page_count:12};
 const checks=Object.fromEntries(EDITION_CHECKS.map(check=>[check,true]));
 const review={sha256:file.sha256,renderedPages:12,auditReference:"fixture audit",checks};
 const proof=editionReviewEvidence(file,review,"Fixture approved");
 assert.equal(approvedEditionMatches(proof,file),true);
 assert.equal(approvedEditionMatches(proof,{...file,sha256:"b".repeat(64)}),false);
 assert.throws(()=>editionReviewEvidence(file,{...review,renderedPages:11},"fixture"),/visual audit/);
 assert.throws(()=>editionReviewEvidence(file,{...review,checks:{...checks,publicationRights:false}},"fixture"),/visual audit/);
});

