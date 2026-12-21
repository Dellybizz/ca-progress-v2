import {randomUUID} from 'node:crypto';

// The same eligibility rules as the manual packager. A job can never grant access.
const eligibility=`FROM uploaded_resources u JOIN resource_inspections i
 ON i.resource_id=u.id AND i.owner_user_id=u.owner_user_id AND i.source_key=u.storage_path
 WHERE i.state='ready' AND length(i.content_sha256)=64 AND i.content_sha256 NOT GLOB '*[^0-9a-f]*'
 AND u.mime_type IN ('video/mp4','video/webm') AND u.storage_bucket=?
 AND u.size_bytes>0 AND u.size_bytes<=1073741824
 AND (u.visibility='private' OR (u.visibility='shared' AND u.moderation_status='approved'))
 AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries w WHERE w.entity_kind='upload' AND w.entity_id=u.id AND w.trashed_at IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM storage_cleanup_deletions d WHERE d.file_kind='resource' AND d.file_id=u.id AND d.state IN ('deleting','deleted','review'))`;
const eligibleRevision=`SELECT 1 ${eligibility} AND u.id=video_transcode_jobs.resource_id AND i.content_sha256=video_transcode_jobs.source_hash`;
export function createTranscodeQueue(query,bucket){
 const storage='r2:'+bucket;
 return {
  async discover(){
   await query(`INSERT OR IGNORE INTO video_transcode_jobs(resource_id,source_hash)
    SELECT u.id,i.content_sha256 ${eligibility}
    AND NOT EXISTS(SELECT 1 FROM video_transcode_jobs j WHERE j.resource_id=u.id AND j.source_hash=i.content_sha256)
    ORDER BY CASE WHEN EXISTS(SELECT 1 FROM published_videos p WHERE p.upload_id=u.id AND p.source_hash=i.content_sha256 AND p.source_key=i.source_key AND p.state='published') THEN 0 ELSE 1 END,u.id LIMIT 100`,[storage]);
   // Stale claims cannot be published; never cancel a running lease owned by another host.
   await query(`UPDATE video_transcode_jobs SET state='cancelled',lease_id=NULL,lease_until=NULL,updated_at=unixepoch()
    WHERE state IN ('queued','processing') AND (lease_until IS NULL OR lease_until<=unixepoch()) AND NOT EXISTS(${eligibleRevision})`,[storage]);
   await query("UPDATE video_transcode_jobs SET state='failed',lease_id=NULL,lease_until=NULL,failure_code='attempts_exhausted',updated_at=unixepoch() WHERE state='processing' AND lease_until<=unixepoch() AND attempts>=3",[]);
   // Re-approved files may resume; a new revision is always a new job.
   await query(`UPDATE video_transcode_jobs SET state='queued',attempts=0,next_attempt_at=0,failure_code=NULL,updated_at=unixepoch() WHERE state='cancelled' AND EXISTS(${eligibleRevision})`,[storage]);
  },
  async claim(leaseSeconds){
   const lease=randomUUID();
   const rows=await query(`UPDATE video_transcode_jobs SET state='processing',attempts=attempts+1,lease_id=?,lease_until=unixepoch()+?,updated_at=unixepoch(),failure_code=NULL
    WHERE (resource_id,source_hash)=(SELECT resource_id,source_hash FROM video_transcode_jobs
      WHERE attempts<3 AND ((state='queued' AND next_attempt_at<=unixepoch()) OR (state='processing' AND lease_until<=unixepoch()))
      AND EXISTS(${eligibleRevision})
      ORDER BY CASE WHEN EXISTS(SELECT 1 FROM published_videos p WHERE p.upload_id=video_transcode_jobs.resource_id AND p.source_hash=video_transcode_jobs.source_hash AND p.state='published') THEN 0 ELSE 1 END,next_attempt_at,resource_id LIMIT 1)
    RETURNING resource_id,source_hash,attempts,lease_id`,[lease,leaseSeconds,storage]);
   return rows[0]??null;
  },
  async finish(job,success,code='processing_failed'){
   const state=success?'ready':job.attempts>=3?'failed':'queued';
   return query("UPDATE video_transcode_jobs SET state=?,next_attempt_at=unixepoch()+?,lease_id=NULL,lease_until=NULL,failure_code=?,updated_at=unixepoch() WHERE resource_id=? AND source_hash=? AND state='processing' AND lease_id=? RETURNING resource_id",[state,success?0:Math.min(3600,60*2**job.attempts),success?null:code,job.resource_id,job.source_hash,job.lease_id]);
  },
 };
}
