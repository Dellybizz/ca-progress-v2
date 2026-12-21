import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {createTranscodeQueue} from '../scripts/resources/video-transcode-queue.mjs';
import {runOne,validReady} from '../scripts/resources/run-video-transcoder.mjs';
const hash='a'.repeat(64),changed='b'.repeat(64),bucket='test-resources';
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE uploaded_resources(id TEXT PRIMARY KEY,owner_user_id TEXT,storage_path TEXT,mime_type TEXT,storage_bucket TEXT,size_bytes INTEGER,visibility TEXT,moderation_status TEXT);
 CREATE TABLE resource_inspections(resource_id TEXT,owner_user_id TEXT,source_key TEXT,content_sha256 TEXT,state TEXT);
 CREATE TABLE resource_workspace_entries(entity_kind TEXT,entity_id TEXT,trashed_at TEXT);
 CREATE TABLE storage_cleanup_deletions(file_kind TEXT,file_id TEXT,state TEXT);
 CREATE TABLE published_videos(upload_id TEXT,source_hash TEXT,source_key TEXT,state TEXT);
 CREATE TABLE _ca_schema_migrations(version TEXT PRIMARY KEY,description TEXT,source_freeze_commit TEXT);`);
 db.exec(readFileSync(new URL('../d1/migrations/0141_video_transcode_jobs.sql',import.meta.url),'utf8'));
 function add(id,visibility='private',status='pending',state='ready',mime='video/mp4',size=100){
  db.prepare('INSERT INTO uploaded_resources VALUES(?,?,?,?,?,?,?,?)').run(id,'owner',id,mime,'r2:'+bucket,size,visibility,status);
  db.prepare('INSERT INTO resource_inspections VALUES(?,?,?,?,?)').run(id,'owner',id,hash,state);
 }
 const query=async(sql,params)=>db.prepare(sql).all(...params);
 return {db,add,queue:createTranscodeQueue(query,bucket)};
}
test('automatic discovery includes private and approved shared verified videos only and prioritizes published',async()=>{
 const {db,add,queue}=fixture();
 add('a-private');add('b-public','shared','approved');add('c-pending','shared','pending');add('d-unverified','private','pending','queued');add('e-pdf','private','pending','ready','application/pdf');add('f-big','private','pending','ready','video/mp4',2**31);add('g-trash');add('h-deleting');
 db.prepare("INSERT INTO published_videos VALUES(?,?,?,'published')").run('b-public',hash,'b-public');
 db.exec("INSERT INTO resource_workspace_entries VALUES('upload','g-trash','now'); INSERT INTO storage_cleanup_deletions VALUES('resource','h-deleting','deleting');");
 await queue.discover();await queue.discover();
 assert.deepEqual(db.prepare('SELECT resource_id FROM video_transcode_jobs ORDER BY resource_id').all().map(x=>x.resource_id),['a-private','b-public']);
 const first=await queue.claim(300),second=await queue.claim(300);
 assert.equal(first.resource_id,'b-public');assert.equal(second.resource_id,'a-private');assert.equal(await queue.claim(300),null);
 assert.equal((await queue.finish(first,true)).length,1);assert.equal((await queue.finish(first,true)).length,0);
 assert.equal(db.prepare("SELECT visibility FROM uploaded_resources WHERE id='a-private'").get().visibility,'private');
 db.close();
});
test('retry delay, expired lease ownership, revision change, and cancellation are enforced',async()=>{
 const {db,add,queue}=fixture();add('a');await queue.discover();
 let j=await queue.claim(300);assert.equal(j.attempts,1);await queue.finish(j,false);assert.equal(await queue.claim(300),null);
 db.exec('UPDATE video_transcode_jobs SET next_attempt_at=0');j=await queue.claim(300);assert.equal(j.attempts,2);
 db.exec('UPDATE video_transcode_jobs SET lease_until=0');const renewed=await queue.claim(300);assert.equal(renewed.attempts,3);assert.notEqual(renewed.lease_id,j.lease_id);
 assert.equal((await queue.finish(j,true)).length,0);await queue.finish(renewed,false);
 assert.equal(db.prepare('SELECT state FROM video_transcode_jobs').get().state,'failed');
 db.prepare('UPDATE resource_inspections SET content_sha256=?').run(changed);await queue.discover();assert.equal((await queue.claim(300)).source_hash,changed);
 db.exec("UPDATE uploaded_resources SET visibility='shared'; UPDATE video_transcode_jobs SET lease_until=0");
 await queue.discover();assert.equal(db.prepare('SELECT state FROM video_transcode_jobs WHERE source_hash=?').get(changed).state,'cancelled');assert.equal(await queue.claim(300),null);
 db.close();
});
test('runner reuses an already encoded revision and requires a valid committed pointer after a new encode',async()=>{
 const {db,add,queue}=fixture();add('a');add('b');
 const ready={version:1,revision:hash,generation:'d5df68be-8bdd-4b45-aa3e-d90b4bdbd5cb',duration:24,renditions:[{height:144,width:256,segments:6}]};
 assert.ok(validReady(ready,hash));assert.equal(validReady({...ready,revision:changed},hash),false);
 let count=0;
 assert.equal(await runOne({queue,leaseSeconds:300,readReady:async()=>ready,encode:async()=>{count++;}}),'ready');assert.equal(count,0);
 assert.equal(await runOne({queue,leaseSeconds:300,readReady:async()=>null,encode:async()=>{count++;}}),'retry_or_failed');assert.equal(count,1);
 assert.equal(db.prepare("SELECT state FROM video_transcode_jobs WHERE resource_id='b'").get().state,'queued');
 db.close();
});
