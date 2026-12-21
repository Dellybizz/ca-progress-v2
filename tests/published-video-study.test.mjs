import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {mergeWatchRanges,watchSeconds,validateWatchSnapshot,combineWatchSnapshots,MAX_WATCH_RANGES} from '../lib/resources/video-coverage.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const now=Date.now(),hash='a'.repeat(64),other='b'.repeat(64);
test('actual played ranges union overlap, not skipped time or replay',()=>{
 const ranges=mergeWatchRanges(120,[[0,15],[10,20],[90,100]],[[12,18],[100,105]]);
 assert.deepEqual(ranges,[[0,20],[90,105]]);assert.equal(watchSeconds(ranges),35);
});
test('snapshot validation rejects oversized data, bad duration, out-of-bounds and future timestamps',()=>{
 const base={duration:120,position:30,capturedAt:now,ranges:[[0,10]]};
 assert.ok(validateWatchSnapshot(base,now));for(const patch of [{duration:Infinity},{position:121},{ranges:[[0,121]]},{ranges:[[10,0]]},{capturedAt:now+60001},{ranges:Array(129).fill([0,1])}])assert.equal(validateWatchSnapshot({...base,...patch},now),null);
 const fragments=Array.from({length:200},(_,i)=>[2*i,2*i+1]);const bounded=mergeWatchRanges(500,fragments);assert.equal(bounded.length,MAX_WATCH_RANGES);assert.equal(watchSeconds(bounded),MAX_WATCH_RANGES);
});
test('out-of-order device snapshots merge coverage without overriding newer resume position',()=>{
 const a={duration:120,position:90,capturedAt:now,ranges:[[0,20],[80,90]]},b={duration:120,position:15,capturedAt:now-1000,ranges:[[10,30]]};
 const merged=combineWatchSnapshots(a,b);assert.equal(merged.position,90);assert.equal(watchSeconds(merged.ranges),40);assert.equal(combineWatchSnapshots(a,{...b,duration:240}),a);
});
test('migration, optimistic write, account and revision isolation, withdrawal, deletion',()=>{
 const db=new DatabaseSync(':memory:');db.exec("PRAGMA foreign_keys=ON;CREATE TABLE app_users(user_id TEXT PRIMARY KEY,account_state TEXT);CREATE TABLE uploaded_resources(id TEXT PRIMARY KEY);CREATE TABLE published_videos(upload_id TEXT PRIMARY KEY,source_hash TEXT,state TEXT);CREATE TABLE _ca_schema_migrations(version TEXT PRIMARY KEY,description TEXT,source_freeze_commit TEXT);INSERT INTO app_users VALUES('a','active'),('b','active'),('c','deleted');INSERT INTO uploaded_resources VALUES('video');");
 db.exec(read('d1/migrations/0139_published_video_study.sql'));db.exec(read('d1/migrations/0139_published_video_study.sql'));
 db.prepare("INSERT INTO published_videos VALUES(?,?,'published')").run('video',hash);
 const sql=read('lib/resources/video-study-server.ts').match(/db\.prepare\("(INSERT INTO published_video_study[^"]+)"\)/)[1];
 const stmt=db.prepare(sql),save=(user,revision,version,position=15)=>stmt.get(user,'video',revision,120,position,now,'[[0,10]]',10,user,'video',revision,version);
 assert.equal(save('a',hash,0).version,1);assert.equal(save('a',hash,0),undefined);assert.equal(save('a',hash,1,30).version,2);assert.equal(save('b',hash,0).version,1);
 assert.equal(save('c',hash,0),undefined);assert.equal(save('a',other,0),undefined);
 assert.equal(db.prepare("SELECT position_seconds FROM published_video_study WHERE user_id='a'").get().position_seconds,30);
 db.prepare("UPDATE published_videos SET state='withdrawn'").run();assert.equal(save('a',hash,2),undefined);
 db.prepare("DELETE FROM published_video_study WHERE user_id=?").run('a');assert.equal(db.prepare("SELECT count(*) n FROM published_video_study").get().n,1);db.exec("DELETE FROM uploaded_resources");assert.equal(db.prepare("SELECT count(*) n FROM published_video_study").get().n,0);db.close();
});
test('API rechecks account, published revision, limits payload and includes export and deletion',()=>{
 const api=read('app/api/resources/[id]/study/route.ts');assert.match(api,/optionalUser\(\)/);assert.match(api,/headers.get\('X-CA-Study-Account'\)!==user.id/);assert.match(api,/published.source_hash!==revision/);assert.match(api,/size>20000/);assert.match(api,/private, no-store/);
 assert.match(read('lib/account-deletion/processor.ts'),/DELETE FROM published_video_study WHERE user_id/);assert.match(read('lib/exports/backup-data.mjs'),/dataset\("published-video-study", "published_video_study", "user_id"/);
 assert.match(read('lib/resources/video-study.ts'),/video.played.start/);assert.match(read('lib/resources/published-videos.ts'),/s.source_hash=v.source_hash WHERE s.user_id=\?/);
});
