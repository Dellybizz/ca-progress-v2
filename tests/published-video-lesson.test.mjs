import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {parseLessonTime,parseLessonChapters,parseCaptionFile,makeCaptionFile,validateVideoLesson,editableLesson} from '../lib/resources/video-lesson.ts';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const vtt='WEBVTT\n\n00:00:00.000 --> 00:00:05.000\nTax &amp; law\n\n00:00:05.000 --> 00:00:09.000\nAmount &lt; threshold\n';
test('chapter times validated and unique; chapter titles retained',()=>{
 assert.equal(parseLessonTime('1:04:03.500'),3843.5);assert.equal(parseLessonTime('12:30'),750);
 assert.deepEqual(parseLessonChapters('00:00 Introduction\n12:30 Worked example'),[{start:0,title:'Introduction'},{start:750,title:'Worked example'}]);
 for(const s of ['00:60','-1:02','x:01','01:70:10'])assert.throws(()=>parseLessonTime(s));
 assert.throws(()=>parseLessonChapters('01:00 First\n00:00 Second'));assert.throws(()=>parseLessonChapters('00:00 A\n00:00 B'));
});
test('WebVTT plain-text normalization roundtrips captions and entities',()=>{
 const cues=parseCaptionFile(vtt);assert.equal(cues[0].text,'Tax & law');assert.equal(cues[1].text,'Amount < threshold');assert.deepEqual(parseCaptionFile(makeCaptionFile(cues)),cues);
 assert.throws(()=>parseCaptionFile('WEBVTT\n\nSTYLE\n::cue { color:red; }'));assert.throws(()=>parseCaptionFile('WEBVTT\n\n00:00:05.000 --> 00:00:01.000\nBackwards'));assert.throws(()=>parseCaptionFile('WEBVTT\n\n00:00:00.000 --> 00:00:01.000\n<script>x</script>'));
});
test('language uniqueness, size guards and edit roundtrip',()=>{
 const draft={sequence:3,chapters:'00:00 Start',tracks:[{language:'en',label:'English',vtt},{language:'hi',label:'Hindi',vtt:vtt.replace('Tax &amp; law','कर')} ]};
 const lesson=validateVideoLesson(draft);assert.deepEqual(validateVideoLesson(editableLesson(lesson)),lesson);
 assert.throws(()=>validateVideoLesson({...draft,sequence:1.5}));assert.throws(()=>validateVideoLesson({...draft,tracks:[draft.tracks[0],{...draft.tracks[0],language:'EN'}]}));
 assert.throws(()=>parseCaptionFile('x'.repeat(100001)));
});
test('migration and exact live source gate for lesson save and ordered chapter list',()=>{
 const db=new DatabaseSync(':memory:');db.exec("PRAGMA foreign_keys=ON;CREATE TABLE app_users(user_id TEXT PRIMARY KEY);CREATE TABLE uploaded_resources(id TEXT PRIMARY KEY,title TEXT,description TEXT,owner_label TEXT,mime_type TEXT,size_bytes INTEGER,subject_id TEXT,chapter_id TEXT,owner_user_id TEXT,storage_path TEXT,visibility TEXT,moderation_status TEXT);CREATE TABLE resource_inspections(resource_id TEXT,owner_user_id TEXT,source_key TEXT,source_etag TEXT,content_sha256 TEXT,state TEXT);CREATE TABLE resource_workspace_entries(entity_kind TEXT,entity_id TEXT,trashed_at TEXT);CREATE TABLE published_videos(upload_id TEXT PRIMARY KEY,source_hash TEXT,source_key TEXT,state TEXT,published_at TEXT);CREATE TABLE _ca_schema_migrations(version TEXT PRIMARY KEY,description TEXT,source_freeze_commit TEXT);");
 db.exec(read('d1/migrations/0140_published_video_lesson_details.sql'));db.exec(read('d1/migrations/0140_published_video_lesson_details.sql'));
 const hash='a'.repeat(64),model=read('lib/resources/published-videos.ts'),eligible=model.match(/const eligible=`([^\x60]+)`;/)[1],selected=model.match(/const selected=`([^\x60]+)`;/)[1],live=model.match(/const liveQuery=`([^\x60]+)`;/)[1].replace('${selected}',selected).replace('${eligible}',eligible);
 const add=(id,chapter,visibility='shared')=>{db.prepare("INSERT INTO uploaded_resources VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").run(id,id,null,'owner','video/mp4',100,'subject',chapter,'owner','key/'+id,visibility,'approved');db.prepare("INSERT INTO resource_inspections VALUES(?,?,?,?,?,?)").run(id,'owner','key/'+id,'etag',hash,'ready');db.prepare("INSERT INTO published_videos VALUES(?,?,?,?,?)").run(id,hash,'key/'+id,'published','2026-12-21');};
 add('a','chapter');add('b','chapter');add('c','other');add('d','chapter','private');add('e',null);
 const install=model.match(/db\(\)/);void install;
 const statement=model.match(/prepare\("(INSERT INTO published_video_lesson_details[^"]+)"\+liveQuery\+"([^"]+)"\)/);assert.ok(statement);
 const write=db.prepare(statement[1]+live+statement[2]),save=(id,rev,order)=>write.get(order,JSON.stringify({sequence:order,chapters:[],tracks:[]}),'staff',id,rev,order);
 assert.ok(save('a',hash,2));assert.ok(save('b',hash,1));assert.ok(save('c',hash,1));assert.equal(save('d',hash,3),undefined);assert.equal(save('e',hash,1),undefined);assert.ok(save('e',hash,null));assert.equal(save('a','b'.repeat(64),2),undefined);
 const q=model.match(/prepare\("(SELECT v.id,v.title,d.sequence_order FROM \()"\+liveQuery\+"([^"]+)"\)/);assert.ok(q);const list=db.prepare(q[1]+live+q[2]);assert.deepEqual(list.all('chapter','subject').map(x=>x.id),['b','a']);db.exec("UPDATE published_videos SET state='withdrawn' WHERE upload_id='b'");assert.deepEqual(list.all('chapter','subject').map(x=>x.id),['a']);assert.equal(save('b',hash,1),undefined);db.close();
});
test('caption endpoint and admin writes recheck permissions and source revision',()=>{
 const caption=read('app/api/resources/[id]/captions/route.ts'),admin=read('app/api/admin/published-videos/route.ts'),watch=read('components/viewers/published-video-watch.tsx');
 assert.match(caption,/optionalUser\(\)/);assert.match(caption,/query.get\('revision'\)!==video.source_hash/);assert.match(caption,/private, no-store/);
 assert.match(admin,/requireAdminCapability\('resources.configure'\)/);assert.match(admin,/recordAdminAuditEvent/);assert.match(watch,/track.kind='captions'/);assert.match(watch,/VideoLessonTools/);
});
