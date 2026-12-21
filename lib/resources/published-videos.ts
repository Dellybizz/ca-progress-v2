import 'server-only';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {EMPTY_VIDEO_LESSON,type VideoLesson} from './video-lesson';
import {getResourceR2Bucket} from './r2';
import {videoCatalogueQuery,relatedVideoQuery,videoCursor,VIDEO_PAGE_SIZE} from './video-catalogue';
export type PublishedVideo={id:string;title:string;description:string|null;owner_label:string;published_at:string;source_hash:string;source_key:string;source_etag:string;mime_type:string;size_bytes:number;subject_id:string|null;chapter_id:string|null};
const eligible=`FROM uploaded_resources u JOIN resource_inspections i ON i.resource_id=u.id AND i.owner_user_id=u.owner_user_id AND i.source_key=u.storage_path
 WHERE u.visibility='shared' AND u.moderation_status='approved' AND u.mime_type IN ('video/mp4','video/webm') AND i.state='ready' AND length(i.content_sha256)=64
 AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w WHERE w.entity_kind='upload' AND w.entity_id=u.id AND w.trashed_at IS NOT NULL)`;
const selected=`u.id,u.title,u.description,u.owner_label,u.mime_type,u.size_bytes,u.subject_id,u.chapter_id,i.content_sha256 source_hash,i.source_key,i.source_etag`;
// The published row is only valid while the original shared, approved revision is unchanged.
const liveQuery=`SELECT v.*,p.published_at FROM (SELECT ${selected} ${eligible}) v JOIN published_videos p ON p.upload_id=v.id AND p.source_hash=v.source_hash AND p.source_key=v.source_key WHERE p.state='published'`;
export async function listVideoPublicationCandidates(){
 return (await getHotD1Database().prepare(`SELECT v.id,v.title,v.owner_label,CASE WHEN p.state='published' AND p.source_hash=v.source_hash AND p.source_key=v.source_key THEN 1 ELSE 0 END published FROM (SELECT ${selected} ${eligible}) v LEFT JOIN published_videos p ON p.upload_id=v.id ORDER BY v.title LIMIT 200`).all<{id:string;title:string;owner_label:string;published:number}>()).results??[];
}
export async function listPublishedVideos(search:unknown,after:unknown){
 const query=videoCatalogueQuery(liveQuery,search,after);
 const rows=(await getHotD1Database().prepare(query.sql).bind(...query.params).all<PublishedVideo>()).results??[];
 const videos=rows.slice(0,VIDEO_PAGE_SIZE);
 return {videos,q:query.q,after:query.cursor,next:rows.length>VIDEO_PAGE_SIZE?videoCursor(videos[videos.length-1]):null};
}
export async function listRelatedPublishedVideos(current:PublishedVideo){
 const query=relatedVideoQuery(liveQuery,current);if(!query)return [];
 const rows=(await getHotD1Database().prepare(query.sql).bind(...query.params).all<PublishedVideo>()).results??[];
 return rows.map(({id,title,owner_label})=>({id,title,author:owner_label}));
}
export async function getPublishedVideo(id:string){return getHotD1Database().prepare(liveQuery+' AND v.id=?1').bind(id).first<PublishedVideo>();}
export async function publishVideo(id:string,actor:string,rights:string){
 const db=getHotD1Database();
 const row=await db.prepare('SELECT '+selected+' '+eligible+' AND u.id=?1').bind(id).first<PublishedVideo>();
 if(!row||!/^([0-9a-f]{64})$/i.test(row.source_hash))throw Error('Select a verified, approved shared MP4 or WebM upload.');
 const object=await getResourceR2Bucket().head?.(row.source_key);
 if(!object||object.httpEtag!==row.source_etag)throw Error('The verified video revision changed.');
 // Recheck eligibility and the exact inspected revision in the same SQL write, after the R2 HEAD.
 const saved=await db.prepare("INSERT INTO published_videos(upload_id,source_hash,source_key,published_by,rights_reference,state) SELECT u.id,i.content_sha256,i.source_key,?,?,'published' "+eligible+" AND u.id=? AND i.content_sha256=? AND i.source_key=? AND i.source_etag=? ON CONFLICT(upload_id) DO UPDATE SET source_hash=excluded.source_hash,source_key=excluded.source_key,published_by=excluded.published_by,rights_reference=excluded.rights_reference,state='published',published_at=CURRENT_TIMESTAMP RETURNING source_hash").bind(actor,rights,id,row.source_hash,row.source_key,row.source_etag).first<{source_hash:string}>();
 if(!saved)throw Error('The approved video changed during publication. Refresh and try again.');
 return saved.source_hash;
}
export async function withdrawVideo(id:string){await getHotD1Database().prepare("UPDATE published_videos SET state='withdrawn' WHERE upload_id=?1").bind(id).run();}

export async function listContinueWatching(userId:string){
 return (await getHotD1Database().prepare("SELECT v.id,v.title,v.owner_label,s.position_seconds,s.duration_seconds,s.watched_seconds FROM ("+liveQuery+") v JOIN published_video_study s ON s.upload_id=v.id AND s.source_hash=v.source_hash WHERE s.user_id=? AND s.position_seconds>1 AND s.watched_seconds>0 AND s.watched_seconds<s.duration_seconds*.95 ORDER BY s.captured_at DESC,v.id DESC LIMIT 6").bind(userId).all<{id:string;title:string;owner_label:string;position_seconds:number;duration_seconds:number;watched_seconds:number}>()).results??[];
}

export async function getPublishedVideoLesson(video:PublishedVideo):Promise<VideoLesson>{
 const row=await getHotD1Database().prepare('SELECT details_json FROM published_video_lesson_details WHERE upload_id=? AND source_hash=?').bind(video.id,video.source_hash).first<{details_json:string}>();
 if(!row)return EMPTY_VIDEO_LESSON;return JSON.parse(row.details_json) as VideoLesson;
}
export async function savePublishedVideoLesson(id:string,hash:string,actor:string,details:VideoLesson){
 const result=await getHotD1Database().prepare("INSERT INTO published_video_lesson_details(upload_id,source_hash,sequence_order,details_json,updated_by) SELECT v.id,v.source_hash,?,?,? FROM ("+liveQuery+") v WHERE v.id=? AND v.source_hash=? AND (? IS NULL OR v.chapter_id IS NOT NULL) ON CONFLICT(upload_id,source_hash) DO UPDATE SET sequence_order=excluded.sequence_order,details_json=excluded.details_json,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP RETURNING source_hash").bind(details.sequence,JSON.stringify(details),actor,id,hash,details.sequence).first<{source_hash:string}>();
 if(!result)throw Error('The published revision changed, or the video has no assigned chapter for ordering.');
 return result.source_hash;
}
export async function listPublishedChapterSequence(video:PublishedVideo,lesson:VideoLesson){
 if(!video.chapter_id||lesson.sequence===null)return [];
 return (await getHotD1Database().prepare("SELECT v.id,v.title,d.sequence_order FROM ("+liveQuery+") v JOIN published_video_lesson_details d ON d.upload_id=v.id AND d.source_hash=v.source_hash WHERE v.chapter_id=? AND v.subject_id IS ? AND d.sequence_order IS NOT NULL ORDER BY d.sequence_order,v.id LIMIT 200").bind(video.chapter_id,video.subject_id).all<{id:string;title:string;sequence_order:number}>()).results??[];
}
