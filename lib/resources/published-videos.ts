import 'server-only';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {getResourceR2Bucket} from './r2';
export type PublishedVideo={id:string;title:string;description:string|null;owner_label:string;published_at:string;source_hash:string;source_key:string;source_etag:string;mime_type:string;size_bytes:number};
const eligible=`FROM uploaded_resources u JOIN resource_inspections i ON i.resource_id=u.id AND i.owner_user_id=u.owner_user_id AND i.source_key=u.storage_path
 WHERE u.visibility='shared' AND u.moderation_status='approved' AND u.mime_type IN ('video/mp4','video/webm') AND i.state='ready' AND length(i.content_sha256)=64
 AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w WHERE w.entity_kind='upload' AND w.entity_id=u.id AND w.trashed_at IS NOT NULL)`;
const selected=`u.id,u.title,u.description,u.owner_label,u.mime_type,u.size_bytes,i.content_sha256 source_hash,i.source_key,i.source_etag`;
// The published row is only valid while the original shared, approved revision is unchanged.
const liveQuery=`SELECT v.*,p.published_at FROM (SELECT ${selected} ${eligible}) v JOIN published_videos p ON p.upload_id=v.id AND p.source_hash=v.source_hash AND p.source_key=v.source_key WHERE p.state='published'`;
export async function listVideoPublicationCandidates(){
 return (await getHotD1Database().prepare(`SELECT v.id,v.title,v.owner_label,CASE WHEN p.state='published' AND p.source_hash=v.source_hash AND p.source_key=v.source_key THEN 1 ELSE 0 END published FROM (SELECT ${selected} ${eligible}) v LEFT JOIN published_videos p ON p.upload_id=v.id ORDER BY v.title LIMIT 200`).all<{id:string;title:string;owner_label:string;published:number}>()).results??[];
}
export async function listPublishedVideos(){return (await getHotD1Database().prepare(liveQuery+' ORDER BY p.published_at DESC LIMIT 100').all<PublishedVideo>()).results??[];}
export async function getPublishedVideo(id:string){return getHotD1Database().prepare(liveQuery+' AND v.id=?1').bind(id).first<PublishedVideo>();}
export async function publishVideo(id:string,actor:string,rights:string){
 const db=getHotD1Database();
 const row=await db.prepare('SELECT '+selected+' '+eligible+' AND u.id=?1').bind(id).first<PublishedVideo>();
 if(!row||!/^([0-9a-f]{64})$/i.test(row.source_hash))throw Error('Select a verified, approved shared MP4 or WebM upload.');
 const object=await getResourceR2Bucket().head?.(row.source_key);
 if(!object||object.httpEtag!==row.source_etag)throw Error('The verified video revision changed.');
 await db.prepare("INSERT INTO published_videos(upload_id,source_hash,source_key,published_by,rights_reference,state) VALUES(?1,?2,?3,?4,?5,'published') ON CONFLICT(upload_id) DO UPDATE SET source_hash=excluded.source_hash,source_key=excluded.source_key,published_by=excluded.published_by,rights_reference=excluded.rights_reference,state='published',published_at=CURRENT_TIMESTAMP").bind(id,row.source_hash,row.source_key,actor,rights).run();
 return row.source_hash;
}
export async function withdrawVideo(id:string){await getHotD1Database().prepare("UPDATE published_videos SET state='withdrawn' WHERE upload_id=?1").bind(id).run();}
