import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { getStudentContext } from "@/lib/academic/student-context";
import { practiceOwner } from "@/lib/academic/practice-bank/page-data";
import { createPracticePlayer } from "@/lib/academic/practice-player/service.mjs";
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
    if(input.action==="read"){
      const model=await player.read(owner,input.sessionId,input.ordinal);
      if(!model||model.item.ordinal!==input.ordinal)return reply({error:"Practice question unavailable."},404);
      const marked=await db.prepare("SELECT 1 AS marked FROM cp_question_bookmarks WHERE user_id=? AND question_id=?")
        .bind(owner,model.item.questionId).first();
      return reply({model,bookmarked:Boolean(marked)});
    }
    if(["note","select","submit"].includes(input.action)) return reply({error:"Upload your work or mark the question done."},409);
    const result=await player.command(owner,input.sessionId,input.ordinal,input);
    return reply(result);
  } catch (error) {
    const message=error instanceof Error ? error.message : "";
    const known=/^(A verified answer|This Practice session|Select an option|Invalid option|Invalid self-assessment|Invalid revision interval|Revision schedule changed|This response|Attach an owned|Attachment order)/.test(message);
    return reply({error:known?message:"Practice action could not be saved."},409);
  }
}
