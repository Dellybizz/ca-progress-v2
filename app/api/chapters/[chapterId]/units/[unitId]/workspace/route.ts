import {NextResponse} from "next/server";
import {optionalUser} from "@/lib/auth/server";
import {getD1RuntimeDatabase} from "@/lib/data/d1/client";
import {assertUnitScope,assertUnitItem} from "@/lib/chapter-hub/unit-service";
import {PROGRESS_STAGES,type ProgressState} from "@/lib/progress/types";
export const dynamic="force-dynamic";
const str=(value:unknown,max:number)=>typeof value==="string"?value.trim().slice(0,max):"";
const kinds=["personal_note","personal_file","community_note","community_resource"];
const fields=PROGRESS_STAGES.map(stage=>`${stage}_at` as keyof ProgressState);
const dateValid=(value:unknown):value is string=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value&&value<=new Date().toISOString().slice(0,10);
export async function POST(request:Request,{params}:{params:Promise<{chapterId:string;unitId:string}>}){
 const user=await optionalUser();if(!user)return NextResponse.json({error:"Sign in to update this sub-unit."},{status:401});
 const {chapterId,unitId}=await params;
 try{
 const body=await request.json() as Record<string,unknown>,db=getD1RuntimeDatabase();
 const unit=await assertUnitScope(user.id,chapterId,unitId,db);
 if(body.action==="set_understanding"){
   const level=Number(body.level);if(!Number.isInteger(level)||level<0||level>100)throw Error("Understanding must be a whole number from 0 to 100.");
   await db.prepare("INSERT INTO unit_workspace_preferences(user_id,topic_id,understanding_level,updated_at) VALUES(?1,?2,?3,CURRENT_TIMESTAMP) ON CONFLICT(user_id,topic_id) DO UPDATE SET understanding_level=excluded.understanding_level,updated_at=CURRENT_TIMESTAMP").bind(user.id,unitId,level).run();return NextResponse.json({ok:true,level});
 }
 if(body.action==="add_link"){
   const kind=str(body.kind,20),title=str(body.title,160),url=str(body.url,2048);
   if(!["useful","youtube","revision"].includes(kind)||!title||url.length<8||!["https:","http:"].includes(new URL(url).protocol))throw Error("Choose a valid link type, title and URL.");
   const id=crypto.randomUUID();await db.prepare("INSERT INTO unit_workspace_links(id,user_id,topic_id,link_kind,title,url) VALUES(?1,?2,?3,?4,?5,?6)").bind(id,user.id,unitId,kind,title,url).run();return NextResponse.json({ok:true,link:{id,kind,title,url}},{status:201});
 }
 if(body.action==="remove_link"){await db.prepare("DELETE FROM unit_workspace_links WHERE id=?1 AND user_id=?2 AND topic_id=?3").bind(str(body.id,80),user.id,unitId).run();return NextResponse.json({ok:true});}
 if(body.action==="attach_item"){
   const kind=str(body.sourceKind,30),id=str(body.sourceId,180);if(!kinds.includes(kind)||!id)throw Error("Choose a resource.");
   await assertUnitItem(user.id,unit.subject_id,kind,id,db);
   await db.prepare("INSERT OR IGNORE INTO unit_workspace_items(id,user_id,topic_id,source_kind,source_id) VALUES(?1,?2,?3,?4,?5)").bind(crypto.randomUUID(),user.id,unitId,kind,id).run();
   const saved=await db.prepare("SELECT id FROM unit_workspace_items WHERE user_id=?1 AND topic_id=?2 AND source_kind=?3 AND source_id=?4").bind(user.id,unitId,kind,id).first<{id:string}>();return NextResponse.json({ok:true,id:saved?.id},{status:201});
 }
 if(body.action==="remove_item"){await db.prepare("DELETE FROM unit_workspace_items WHERE id=?1 AND user_id=?2 AND topic_id=?3").bind(str(body.id,80),user.id,unitId).run();return NextResponse.json({ok:true});}
 if(body.action==="set_stage_dates"){
   if(!body.dates||typeof body.dates!=="object"||Array.isArray(body.dates))throw Error("Choose valid milestone dates.");
   const entries=Object.entries(body.dates);if(!entries.length||entries.some(([field,date])=>!fields.includes(field as keyof ProgressState)||!dateValid(date)))throw Error("Choose valid milestone dates that are not in the future.");
   const row=await db.prepare("SELECT completed_at,revision_1_at,revision_2_at,test_1_at,test_2_at,updated_at FROM progress_topic_state WHERE user_id=?1 AND topic_id=?2").bind(user.id,unitId).first<ProgressState&{updated_at:string}>();
   if(!row)throw Error("Complete the milestone first in Progress.");
   const previous=Object.fromEntries(fields.map(field=>[field,row[field]])) as ProgressState,next={...previous};
   for(const [field,date] of entries){const key=field as keyof ProgressState;if(!previous[key])throw Error("Complete the milestone first in Progress.");next[key]=`${date}T12:00:00.000Z`;}
   const at=new Date().toISOString(),guard=crypto.randomUUID(),changes=entries.filter(([field])=>previous[field as keyof ProgressState]!==next[field as keyof ProgressState]);
   if(!changes.length)return NextResponse.json({ok:true,state:previous});
   let cursor={...previous};
   const events=changes.map(([field])=>{const before={...cursor};cursor={...cursor,[field]:next[field as keyof ProgressState]};return db.prepare("INSERT INTO progress_topic_events(id,user_id,topic_id,stage,action,previous_state,new_state) VALUES(?1,?2,?3,?4,'set',?5,?6)").bind(crypto.randomUUID(),user.id,unitId,field.replace(/_at$/,""),JSON.stringify(before),JSON.stringify(cursor));});
   await db.batch([
   db.prepare("INSERT INTO progress_batch_guard(id,expected,actual) SELECT ?1,1,(SELECT count(*) FROM progress_topic_state WHERE user_id=?2 AND topic_id=?3 AND updated_at=?4)").bind(guard,user.id,unitId,row.updated_at),
   db.prepare("UPDATE progress_topic_state SET completed_at=?1,revision_1_at=?2,revision_2_at=?3,test_1_at=?4,test_2_at=?5,updated_at=?6 WHERE user_id=?7 AND topic_id=?8").bind(next.completed_at,next.revision_1_at,next.revision_2_at,next.test_1_at,next.test_2_at,at,user.id,unitId),
   ...events,db.prepare("DELETE FROM progress_batch_guard WHERE id=?1").bind(guard)]);
   return NextResponse.json({ok:true,state:next});
 }
 return NextResponse.json({error:"Unknown sub-unit action."},{status:400});
 }catch(error){return NextResponse.json({error:error instanceof Error?error.message:"Sub-unit could not be updated."},{status:400});}
}
