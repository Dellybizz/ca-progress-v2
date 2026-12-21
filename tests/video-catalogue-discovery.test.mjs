import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {normalizeVideoSearch,parseVideoCursor,videoCatalogueQuery,videoCursor,relatedVideoQuery,VIDEO_PAGE_SIZE,videoCatalogueHref} from '../lib/resources/video-catalogue.ts';
const source=readFileSync(new URL('../lib/resources/published-videos.ts',import.meta.url),'utf8');
const eligible=source.match(/const eligible=`([^\x60]+)`;/)[1];
const selected=source.match(/const selected=`([^\x60]+)`;/)[1];
const base=source.match(/const liveQuery=`([^\x60]+)`;/)[1].replace('${selected}',selected).replace('${eligible}',eligible);
const hash='a'.repeat(64),id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`CREATE TABLE uploaded_resources(id TEXT PRIMARY KEY,title TEXT,description TEXT,owner_label TEXT,mime_type TEXT,size_bytes INTEGER,subject_id TEXT,chapter_id TEXT,owner_user_id TEXT,storage_path TEXT,visibility TEXT,moderation_status TEXT);
 CREATE TABLE resource_inspections(resource_id TEXT,owner_user_id TEXT,source_key TEXT,source_etag TEXT,content_sha256 TEXT,state TEXT);
 CREATE TABLE resource_workspace_entries(entity_kind TEXT,entity_id TEXT,trashed_at TEXT);
 CREATE TABLE published_videos(upload_id TEXT PRIMARY KEY,source_hash TEXT,source_key TEXT,published_by TEXT,rights_reference TEXT,state TEXT,published_at TEXT DEFAULT CURRENT_TIMESTAMP);`);
 function add(n,{title='Costing lecture',description='Marginal costing',subject='cost',chapter='marginal',visibility='shared',moderation='approved',inspection='ready',publication='published',revision=hash,trash=false}={}){
  const key='source/'+n;
  db.prepare('INSERT INTO uploaded_resources VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(id(n),title,description,'CA Progress','video/mp4',999,subject,chapter,'owner',key,visibility,moderation);
  db.prepare('INSERT INTO resource_inspections VALUES(?,?,?,?,?,?)').run(id(n),'owner',key,'etag',hash,inspection);
  db.prepare('INSERT INTO published_videos(upload_id,source_hash,source_key,published_by,rights_reference,state,published_at) VALUES(?,?,?,?,?,?,?)').run(id(n),revision,key,'owner','rights',publication,'2026-12-21 06:30:00');
  if(trash)db.prepare('INSERT INTO resource_workspace_entries VALUES(?,?,?)').run('upload',id(n),'2026-12-21');
 }
 return {db,add};
}
function browse(db,q='',cursor=null){const query=videoCatalogueQuery(base,q,cursor);return db.prepare(query.sql).all(...query.params);}
test('search is bounded, literal and cursor validation rejects malformed or external input',()=>{
 assert.equal(normalizeVideoSearch('  a   b c d e f g  '),'a b c d e f');
 assert.equal(normalizeVideoSearch(['x']),'');
 assert.equal(normalizeVideoSearch('x'.repeat(200)).length,120);
 assert.equal(parseVideoCursor('https://example.com'),null);
 assert.equal(parseVideoCursor('2026-12-21 06:30:00|'+id(1))?.id,id(1));
 assert.equal(videoCatalogueHref('a & b'),'/resources/videos?q=a+%26+b');
});
test('search applies all words to eligible published metadata and treats SQL syntax literally',()=>{
 const {db,add}=fixture();
 add(1);add(2,{title:'GST lecture',description:'Input tax credit'});
 add(3,{visibility:'private'});add(4,{moderation:'pending'});add(5,{inspection:'quarantined'});add(6,{publication:'withdrawn'});add(7,{revision:'b'.repeat(64)});add(8,{trash:true});
 assert.deepEqual(browse(db,'marginal CA').map(x=>x.id),[id(1)]);
 assert.deepEqual(browse(db,'GST INPUT').map(x=>x.id),[id(2)]);
 assert.equal(browse(db,"%' OR 1=1 --").length,0);
 assert.deepEqual(browse(db).map(x=>x.id),[id(2),id(1)]);
 db.close();
});
test('keyset pagination handles equal timestamps without duplicates or silently truncating the library',()=>{
 const {db,add}=fixture();for(let n=1;n<=60;n++)add(n);
 const all=[];let cursor=null;do{const rows=browse(db,'',cursor),page=rows.slice(0,VIDEO_PAGE_SIZE);all.push(...page.map(x=>x.id));cursor=rows.length>VIDEO_PAGE_SIZE?videoCursor(page.at(-1)):null;}while(cursor);
 assert.equal(all.length,60);assert.equal(new Set(all).size,60);assert.equal(all[0],id(60));assert.equal(all.at(-1),id(1));db.close();
});
test('related lessons prioritize the same chapter, exclude private and unrelated items, and avoid fake matches',()=>{
 const {db,add}=fixture();add(1);add(2);add(3,{chapter:'other'});add(4,{subject:'law',chapter:'law'});add(5,{visibility:'private'});
 const query=relatedVideoQuery(base,{id:id(1),subject_id:'cost',chapter_id:'marginal'});
 assert.deepEqual(db.prepare(query.sql).all(...query.params).map(x=>x.id),[id(2),id(3)]);
 assert.equal(relatedVideoQuery(base,{id:id(1),subject_id:null,chapter_id:null}),null);db.close();
});
test('publication write independently rechecks the approved revision after object validation',()=>{
 const {db,add}=fixture();add(1,{publication:'withdrawn'});
 const prefix=source.match(/db\.prepare\("(INSERT INTO published_videos[^"]+)"\s*\+eligible\+"([^"]+)"\)/);
 assert.ok(prefix);
 const insert=db.prepare(prefix[1]+eligible+prefix[2]);
 db.prepare("UPDATE uploaded_resources SET moderation_status='pending' WHERE id=?").run(id(1));
 assert.equal(insert.get('actor','rights',id(1),hash,'source/1','etag'),undefined);
 db.prepare("UPDATE uploaded_resources SET moderation_status='approved' WHERE id=?").run(id(1));
 assert.equal(insert.get('actor','rights',id(1),hash,'source/1','wrong-etag'),undefined);
 assert.equal(insert.get('actor','rights',id(1),hash,'source/1','etag').source_hash,hash);
 db.close();
});
