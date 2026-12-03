import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {choiceExclusions,objectiveAward,releaseGates} from '../lib/tests/result-rules.mjs';

test('objective scoring uses the pinned option order and explicit penalty',()=>{
 assert.equal(objectiveAward(['b','a'],'a','1',5,2),5);
 assert.equal(objectiveAward(['b','a'],'a','0',5,2),-2);
 assert.equal(objectiveAward(['b','a'],'a',undefined,5,2),0);
 assert.equal(objectiveAward(['b','a'],null,'0',5,2),null);
 assert.equal(objectiveAward(['b','a'],'a','5',5,2),null);
});

test('submission, result release, solution release and live publication are separate gates',()=>{
 assert.deepEqual(releaseGates({mode:'immediate',answers:'on-result-release'},null,null,true,100),{results:false,solutions:false});
 assert.deepEqual(releaseGates({mode:'scheduled',resultAt:80,answers:'scheduled',answersAt:120},null,65,true,100),{results:true,solutions:false});
 assert.deepEqual(releaseGates({mode:'manual',answers:'never'},50,null,false,100),{results:true,solutions:false});
 assert.deepEqual(releaseGates({mode:'manual',answers:'on-result-release'},null,null,false,100),{results:false,solutions:false});
 assert.deepEqual(releaseGates({mode:'manual',answers:'on-result-release'},50,null,false,100),{results:true,solutions:true});
});

test('choice alternatives are excluded or disputed without selecting the best score',()=>{
 const group={id:'A',choose:1,itemKeys:['q1','q2']};
 assert.deepEqual([...choiceExclusions([group],[{key:'q1',attempted:true},{key:'q2',attempted:false}])],[['q2','excluded']]);
 assert.deepEqual([...choiceExclusions([group],[{key:'q1',attempted:true},{key:'q2',attempted:true}])],[['q1','pending'],['q2','pending']]);
});

test('result revisions require submitted attempts and preserve the original result',t=>{
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 sql.exec(`PRAGMA foreign_keys=ON;
  CREATE TABLE _ca_schema_migrations(version,description,source_freeze_commit);
  CREATE TABLE centre_attempts(id,user_id,test_id,submitted_at,PRIMARY KEY(id,user_id,test_id));
  INSERT INTO centre_attempts VALUES('attempt','owner','test',NULL);`);
 sql.exec(readFileSync(new URL('../d1/migrations/0124_exam_result_revisions.sql',import.meta.url),'utf8'));
 const write=sql.prepare("INSERT INTO cp_exam_result_revisions VALUES('attempt','owner','test',?,?,200)");
 assert.throws(()=>write.run(1,'{}'),/submitted/);
 sql.exec("UPDATE centre_attempts SET submitted_at=100");
 write.run(1,'{"method":"self","mark":2}');
 write.run(2,'{"method":"faculty","mark":3}');
 assert.throws(()=>sql.exec("UPDATE cp_exam_result_revisions SET payload='{}'"),/immutable/);
 assert.deepEqual(sql.prepare('SELECT json_extract(payload,\'$.method\') AS method FROM cp_exam_result_revisions ORDER BY revision').all().map(row=>row.method),['self','faculty']);
 assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);
});
