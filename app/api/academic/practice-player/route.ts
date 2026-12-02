import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { getStudentContext } from "@/lib/academic/student-context";
import { practiceOwner } from "@/lib/academic/practice-bank/page-data";
import { createPracticePlayer } from "@/lib/academic/practice-player/service.mjs";
import { getNoteDetailModel } from "@/lib/resources/service";
import { savePhase6Note } from "@/lib/notes/phase6";
import { stageOfflineWrites } from "@/lib/offline/atomic";
import { offlineTransaction } from "@/lib/offline/transaction-context";
import { boundedBytes } from "@/lib/resources/inspection";

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});

export async function POST(request:Request) {
  const url=new URL(request.url);
  const origin=request.headers.get("origin");
  if ((origin && origin!==url.origin)||request.headers.get("sec-fetch-site")==="cross-site"
    || request.headers.get("x-ca-practice-player")!=="1") return reply({error:"Invalid request."},403);
  const context=await getStudentContext();
  const owner=await practiceOwner(context);
  if(!owner) return reply({error:"Sign in to practise."},401);
  try {
    if(!request.body) return reply({error:"Missing request."},400);
    const input=JSON.parse(new TextDecoder().decode(await boundedBytes(request.body,16384)));
    if(!input||Array.isArray(input)||typeof input.sessionId!=="string"||!Number.isInteger(input.ordinal)||input.ordinal<1) {
      return reply({error:"Invalid practice request."},400);
    }
    const db=getD1RuntimeDatabase();
    const player=createPracticePlayer({db});
    if(input.action==="note") {
      const view=await player.read(owner,input.sessionId,input.ordinal);
      if(!view||!view.question||view.item.ordinal!==input.ordinal) return reply({error:"Practice question unavailable."},404);
      const {item,question,session}=view;
      const existing=item.noteId ? await getNoteDetailModel(item.noteId) : null;
      if(existing?.mode==="ready" && existing.canManage) return reply(existing);
      if(session.state!=="active") return reply({error:"This session is read-only."},409);
      const staged=stageOfflineWrites(db);
      const id=crypto.randomUUID();
      const note=await offlineTransaction.run({db:staged.db,afterCommit:[]},()=>savePhase6Note({
        id:null,createId:id,userId:owner,ownerLabel:context.displayName,title:("Practice · "+question.title).slice(0,160),
        bodyHtml:"<p></p>",bodyText:"",subjectId:null,chapterId:null,topicId:null,tags:[],
        visibility:"private",sourceMessageId:null,resourceIds:[],
      }));
      try {
        await db.batch([
          ...staged.writes,
          db.prepare("INSERT INTO cp_question_note_links(note_id,user_id,question_id) VALUES (?,?,?)").bind(note.id,owner,item.questionId),
          db.prepare(`INSERT INTO cp_practice_player_items(item_id,user_id,note_id) VALUES (?,?,?)
            ON CONFLICT(item_id) DO UPDATE SET note_id=excluded.note_id
            WHERE cp_practice_player_items.user_id=excluded.user_id AND cp_practice_player_items.note_id IS ?`).bind(item.id,owner,note.id,item.noteId),
          db.prepare("INSERT INTO resource_save_guards(id,ok) VALUES (?,CASE WHEN EXISTS(SELECT 1 FROM cp_practice_player_items WHERE item_id=? AND user_id=? AND note_id=?) THEN 1 ELSE 0 END)").bind(id,item.id,owner,note.id),
          db.prepare("DELETE FROM resource_save_guards WHERE id=?").bind(id),
        ]);
      } catch(error) {
        const saved=await player.read(owner,input.sessionId,input.ordinal);
        if(!saved?.item.noteId || saved.item.noteId===item.noteId) throw error;
        return reply(await getNoteDetailModel(saved.item.noteId));
      }
      return reply(await getNoteDetailModel(note.id));
    }
    const result=await player.command(owner,input.sessionId,input.ordinal,input);
    return reply(result);
  } catch (error) {
    const message=error instanceof Error ? error.message : "";
    const known=/^(A verified answer|This Practice session|Select an option|Invalid option|Invalid self-assessment|Invalid revision interval|Revision schedule changed|This response|Attach an owned|Attachment order)/.test(message);
    return reply({error:known?message:"Practice action could not be saved."},409);
  }
}
