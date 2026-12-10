import "server-only";
import {optionalUser} from "@/lib/auth/server";
import {getD1RuntimeDatabase} from "@/lib/data/d1/client";
import {getChapterHubModel} from "./service";
import type {ChapterHubModel,ChapterHubItem,ChapterHubItemKind,ChapterHubLink} from "./types";
import type {ProgressState,ProgressStage} from "@/lib/progress/types";
export const EMPTY_UNIT:ProgressState={completed_at:null,revision_1_at:null,revision_2_at:null,test_1_at:null,test_2_at:null};
type UnitRow={id:string;title:string;unit_number:string|null;topic_kind:string;subject_id:string};
type UnitProgress=ProgressState&{updated_at:string|null};
export async function assertUnitScope(userId:string,chapterId:string,unitId:string,db=getD1RuntimeDatabase()){
 const row=await db.prepare(`SELECT t.id,t.title,t.unit_number,t.topic_kind,sv.subject_id FROM topics t
 JOIN chapters c ON c.id=t.chapter_id JOIN syllabus_versions sv ON sv.id=c.syllabus_version_id
 JOIN profiles p ON p.user_id=?1 JOIN course_levels l ON l.code=p.ca_level
 JOIN attempt_syllabus_map asm ON asm.syllabus_version_id=c.syllabus_version_id AND asm.level_id=l.id AND asm.attempt_key=p.attempt_key
 JOIN course_groups g ON g.id=asm.group_id
 WHERE c.id=?2 AND t.id=?3 AND p.onboarding_completed_at IS NOT NULL AND (p.ca_level='foundation' OR p.group_choice IN ('both','not_applicable') OR g.code=p.group_choice) LIMIT 1`).bind(userId,chapterId,unitId).first<UnitRow>();
 if(!row)throw Error("This sub-unit is not available in your current academic profile.");
 return row;
}
type Candidate={source_kind:ChapterHubItemKind;source_id:string;title:string;meta:string};
const visibleCandidates=`
 SELECT CASE WHEN n.user_id=?1 THEN 'personal_note' ELSE 'community_note' END AS source_kind,n.id AS source_id,n.title,CASE WHEN n.user_id=?1 THEN 'Personal note' ELSE 'Community note' END AS meta
 FROM notes n WHERE (n.user_id=?1 OR (n.subject_id=?2 AND n.visibility='shared' AND n.moderation_status='approved')) AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries rw WHERE rw.entity_kind='note' AND rw.entity_id=n.id AND rw.trashed_at IS NOT NULL)
 UNION ALL
 SELECT CASE WHEN u.owner_user_id=?1 THEN 'personal_file' ELSE 'community_resource' END,u.id,u.title,CASE WHEN u.owner_user_id=?1 THEN 'Personal file' ELSE 'Community resource' END
 FROM uploaded_resources u WHERE (u.owner_user_id=?1 OR (u.subject_id=?2 AND u.visibility='shared' AND u.moderation_status='approved')) AND NOT EXISTS(SELECT 1 FROM resource_workspace_entries rw WHERE rw.entity_kind='upload' AND rw.entity_id=u.id AND rw.trashed_at IS NOT NULL)`;
export async function assertUnitItem(userId:string,subjectId:string,kind:string,id:string,db=getD1RuntimeDatabase()){
 const row=await db.prepare(`SELECT 1 AS ok FROM (${visibleCandidates}) WHERE source_kind=?3 AND source_id=?4 LIMIT 1`).bind(userId,subjectId,kind,id).first();
 if(!row)throw Error("This resource is not available to attach.");
}
export async function getUnitHubModel(chapterId:string,unitId:string):Promise<ChapterHubModel>{
 const parent=await getChapterHubModel(chapterId);
 if(parent.mode!=="ready")return parent;
 const identity=await optionalUser();if(!identity)return {mode:"guest"};
 const db=getD1RuntimeDatabase();
 let unit:UnitRow;
 try{unit=await assertUnitScope(identity.id,chapterId,unitId,db);}catch{return {mode:"scope_mismatch"};}
 const [progress,events,preference,links,pinned,candidates]=await Promise.all([
 db.prepare("SELECT completed_at,revision_1_at,revision_2_at,test_1_at,test_2_at,updated_at FROM progress_topic_state WHERE user_id=?1 AND topic_id=?2").bind(identity.id,unitId).first<UnitProgress>(),
 db.prepare("SELECT id,stage,action,created_at FROM progress_topic_events WHERE user_id=?1 AND topic_id=?2 ORDER BY created_at DESC LIMIT 10").bind(identity.id,unitId).all<{id:string;stage:ProgressStage;action:string;created_at:string}>(),
 db.prepare("SELECT understanding_level FROM unit_workspace_preferences WHERE user_id=?1 AND topic_id=?2").bind(identity.id,unitId).first<{understanding_level:number|null}>(),
 db.prepare("SELECT id,link_kind,title,url FROM unit_workspace_links WHERE user_id=?1 AND topic_id=?2 ORDER BY created_at DESC LIMIT 80").bind(identity.id,unitId).all<{id:string;link_kind:ChapterHubLink["kind"];title:string;url:string}>(),
 db.prepare(`SELECT i.id,c.source_kind,c.source_id,c.title,c.meta FROM unit_workspace_items i JOIN (${visibleCandidates}) c ON c.source_kind=i.source_kind AND c.source_id=i.source_id WHERE i.user_id=?1 AND i.topic_id=?3 ORDER BY i.created_at DESC LIMIT 120`).bind(identity.id,unit.subject_id,unitId).all<Candidate&{id:string}>(),
 db.prepare(`SELECT c.source_kind,c.source_id,c.title,c.meta FROM (${visibleCandidates}) c WHERE NOT EXISTS(SELECT 1 FROM unit_workspace_items i WHERE i.user_id=?1 AND i.topic_id=?3 AND i.source_kind=c.source_kind AND i.source_id=c.source_id) LIMIT 600`).bind(identity.id,unit.subject_id,unitId).all<Candidate>()
 ]);
 const item=(row:Candidate,id:string):ChapterHubItem=>({id,sourceKind:row.source_kind,sourceId:row.source_id,title:row.title,meta:row.meta,href:row.source_kind.endsWith("note")?`/notes/${encodeURIComponent(row.source_id)}`:`/resources/${encodeURIComponent(row.source_id)}`});
 const state=progress?{completed_at:progress.completed_at,revision_1_at:progress.revision_1_at,revision_2_at:progress.revision_2_at,test_1_at:progress.test_1_at,test_2_at:progress.test_2_at}:EMPTY_UNIT;
 return {...parent,unit:{id:unitId,parentTitle:parent.academic.chapterTitle},academic:{...parent.academic,chapterTitle:unit.title,chapterNumber:unit.topic_kind==="accounting_standard"?(unit.unit_number??"AS"):`${parent.academic.chapterNumber}.${unit.unit_number??"Unit"}`},topics:[],progress:state,progressUpdatedAt:progress?.updated_at??null,progressEvents:(events.results??[]).map(row=>({id:row.id,stage:row.stage,action:row.action,createdAt:row.created_at})),understandingLevel:preference?.understanding_level??null,notes:[],files:[],links:(links.results??[]).map(row=>({id:row.id,kind:row.link_kind,title:row.title,url:row.url})),pinnedItems:(pinned.results??[]).map(row=>item(row,row.id)),availableItems:(candidates.results??[]).map(row=>item(row,`${row.source_kind}:${row.source_id}`))};
}
