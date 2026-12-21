import 'server-only';
import {getHotD1Database} from '@/lib/data/d1/runtime';
import {combineWatchSnapshots,validateWatchSnapshot,watchSeconds,type WatchSnapshot} from './video-coverage';
type Row={duration_seconds:number;position_seconds:number;captured_at:number;ranges_json:string;version:number};
function snapshot(row:Row|null):WatchSnapshot|null{
 if(!row)return null;try{return validateWatchSnapshot({duration:row.duration_seconds,position:row.position_seconds,capturedAt:row.captured_at,ranges:JSON.parse(row.ranges_json)});}catch{return null;}
}
const select='SELECT duration_seconds,position_seconds,captured_at,ranges_json,version FROM published_video_study WHERE user_id=? AND upload_id=? AND source_hash=?';
export async function loadPublishedVideoStudy(user:string,id:string,hash:string){
 return snapshot(await getHotD1Database().prepare(select).bind(user,id,hash).first<Row>());
}
export async function savePublishedVideoStudy(user:string,id:string,hash:string,incoming:WatchSnapshot){
 const db=getHotD1Database();
 for(let attempt=0;attempt<4;attempt++){
  const current=await db.prepare(select).bind(user,id,hash).first<Row>();
  const merged=combineWatchSnapshots(snapshot(current),incoming);
  const encoded=JSON.stringify(merged.ranges);
  const saved=await db.prepare("INSERT INTO published_video_study(user_id,upload_id,source_hash,duration_seconds,position_seconds,captured_at,ranges_json,watched_seconds,version) SELECT ?,?,?,?,?,?,?,?,1 WHERE EXISTS(SELECT 1 FROM app_users WHERE user_id=? AND account_state<>'deleted') AND EXISTS(SELECT 1 FROM published_videos WHERE upload_id=? AND source_hash=? AND state='published') ON CONFLICT(user_id,upload_id,source_hash) DO UPDATE SET duration_seconds=excluded.duration_seconds,position_seconds=excluded.position_seconds,captured_at=excluded.captured_at,ranges_json=excluded.ranges_json,watched_seconds=excluded.watched_seconds,version=published_video_study.version+1,updated_at=CURRENT_TIMESTAMP WHERE published_video_study.version=? RETURNING version").bind(user,id,hash,merged.duration,merged.position,merged.capturedAt,encoded,Math.min(merged.duration,watchSeconds(merged.ranges)),user,id,hash,current?.version??0).first<{version:number}>();
  if(saved)return merged;
 }
 throw Error('Video progress changed or is unavailable.');
}
