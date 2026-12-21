// Independently implemented for D1; only append to an already authorization-filtered SELECT.
export const VIDEO_PAGE_SIZE=24;
export function normalizeVideoSearch(value:unknown):string {
 return typeof value==='string'?value.trim().replace(/\s+/g,' ').slice(0,120).split(' ').slice(0,6).join(' '):'';
}
export type VideoCursor={published_at:string;id:string};
export function parseVideoCursor(value:unknown):VideoCursor|null {
 if(typeof value!=='string'||value.length>100)return null;
 const [published_at,id,...extra]=value.split('|');
 if(extra.length||!/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z?$/.test(published_at)||!id||!/^[0-9a-f-]{36}$/i.test(id))return null;
 return {published_at,id};
}
export function videoCursor(row:VideoCursor){return row.published_at+'|'+row.id;}
export function videoCatalogueQuery(base:string,search:unknown,after:unknown){
 const q=normalizeVideoSearch(search),cursor=parseVideoCursor(after),params:(string|number)[]=[];
 let sql=base;
 for(const token of q?q.split(' '):[]){
  sql+=" AND instr(lower(v.title||' '||coalesce(v.description,'')||' '||v.owner_label),lower(?))>0";
  params.push(token);
 }
 if(cursor){sql+=' AND (p.published_at<? OR (p.published_at=? AND v.id<?))';params.push(cursor.published_at,cursor.published_at,cursor.id);}
 sql+=' ORDER BY p.published_at DESC,v.id DESC LIMIT ?';params.push(VIDEO_PAGE_SIZE+1);
 return {sql,params,q,cursor};
}
export function relatedVideoQuery(base:string,current:{id:string;subject_id:string|null;chapter_id:string|null}){
 if(!current.subject_id&&!current.chapter_id)return null;
 const sql=base+" AND v.id<>? AND ((? IS NOT NULL AND v.subject_id=?) OR (? IS NOT NULL AND v.chapter_id=?)) ORDER BY CASE WHEN ? IS NOT NULL AND v.chapter_id=? THEN 0 ELSE 1 END,p.published_at DESC,v.id DESC LIMIT 6";
 return {sql,params:[current.id,current.subject_id,current.subject_id,current.chapter_id,current.chapter_id,current.chapter_id,current.chapter_id]};
}
export function videoCatalogueHref(q:string,after?:string){
 const params=new URLSearchParams();if(q)params.set('q',q);if(after)params.set('after',after);
 const query=params.toString();return '/resources/videos'+(query?'?'+query:'');
}
