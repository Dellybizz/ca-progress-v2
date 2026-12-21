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
export function videoCatalogueHref(q:string,after?:string,filters?:VideoLibraryFilters){
 const params=new URLSearchParams();if(q)params.set('q',q);if(after)params.set('after',after);if(filters){if(filters.mode!=='browse')params.set('mode',filters.mode);if(filters.course)params.set('course',filters.course);if(filters.subject)params.set('subject',filters.subject);if(filters.chapter)params.set('chapter',filters.chapter);}
 const query=params.toString();return '/resources/videos'+(query?'?'+query:'');
}

export type VideoLibraryFilters={mode:'browse'|'continue'|'history'|'playlists';course:string;subject:string;chapter:string};
const facetId=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,120}$/.test(v)?v:'';
export function normalizeVideoLibraryFilters(p:Record<string,unknown>):VideoLibraryFilters{
 return {mode:p.mode==='continue'||p.mode==='history'||p.mode==='playlists'?p.mode:'browse',course:facetId(p.course),subject:facetId(p.subject),chapter:facetId(p.chapter)};
}
export function videoLibraryWhere(filters:VideoLibraryFilters,search:unknown){
 const params:(string|number)[]=[],clauses:string[]=[];
 for(const [column,value] of [['s.level_id',filters.course],['v.subject_id',filters.subject],['v.chapter_id',filters.chapter]])if(value){clauses.push(column+'=?');params.push(value);}
 const q=normalizeVideoSearch(search);
 for(const token of q?q.split(' '):[]){clauses.push("instr(lower(v.title||' '||coalesce(v.description,'')||' '||v.owner_label||' '||coalesce(s.title,'')||' '||coalesce(c.title,'')),lower(?))>0");params.push(token);}
 return {sql:clauses.length?' AND '+clauses.join(' AND '):'',params,q};
}
export function videoLibraryQuery(base:string,filters:VideoLibraryFilters,search:unknown,after:unknown){
 const where=videoLibraryWhere(filters,search),history=filters.mode==='continue'||filters.mode==='history',cursor=history?parseWatchCursor(after):parseVideoCursor(after),params=[...where.params];
 const sort=history?'st.captured_at':'v.published_at';
 let sql=base+where.sql;
 if(filters.mode==='continue')sql+=' AND st.position_seconds>1 AND st.watched_seconds>0 AND st.watched_seconds<st.duration_seconds*.95';
 if(filters.mode==='history')sql+=' AND st.watched_seconds>0';
 if(cursor){sql+=' AND ('+sort+'<? OR ('+sort+'=? AND v.id<?))';const position=history?Number(cursor.published_at):cursor.published_at;params.push(position,position,cursor.id);}
 return {sql:sql+' ORDER BY '+sort+' DESC,v.id DESC LIMIT ?',params:[...params,VIDEO_PAGE_SIZE+1],q:where.q,cursor};
}

export function parseWatchCursor(value:unknown):VideoCursor|null {
 if(typeof value!=='string'||value.length>100)return null;
 const [published_at,id,...extra]=value.split('|');
 if(extra.length||!/^\d{1,16}$/.test(published_at)||!Number.isSafeInteger(Number(published_at))||!id||!/^[0-9a-f-]{36}$/i.test(id))return null;
 return {published_at,id};
}
