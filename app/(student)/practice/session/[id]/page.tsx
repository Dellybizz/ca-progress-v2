import "katex/dist/katex.min.css";
import "@/app/styles/notes-workspace.css";
import { notFound } from "next/navigation";
import { getStudentContext } from "@/lib/academic/student-context";
import { practiceOwner } from "@/lib/academic/practice-bank/page-data";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { createPracticePlayer } from "@/lib/academic/practice-player/service.mjs";
import { LoginRequired } from "@/components/auth/login-required";
import { PracticePlayer } from "@/components/practice/player";

export default async function PracticeSessionPage({ params, searchParams }: {
  params:Promise<{id:string}>;
  searchParams:Promise<{question?:string;work?:string}>;
}) {
  const {id}=await params;
  if(!/^[a-f0-9-]{36}$/i.test(id)) notFound();
  const context=await getStudentContext();
  const owner=await practiceOwner(context);
  if(!owner) return <LoginRequired next={`/practice/session/${id}`} title="Sign in to open your Practice session"/>;
  const query=await searchParams;
  const requested=Number(query.question);
  const db=getD1RuntimeDatabase();
  const model=await createPracticePlayer({db}).read(owner,id,Number.isInteger(requested)&&requested>0?requested:null);
  if(!model) notFound();
  const marked=await db.prepare("SELECT 1 AS marked FROM cp_question_bookmarks WHERE user_id=? AND question_id=?")
    .bind(owner,model.item.questionId).first();
  return <PracticePlayer key={model.session.id} model={model} owner={owner} bookmarked={Boolean(marked)} initialUpload={query.work==="upload"}/>;
}
