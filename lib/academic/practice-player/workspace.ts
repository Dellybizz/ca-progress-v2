import "server-only";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { getStudentContext } from "@/lib/academic/student-context";
import { practiceOwner } from "@/lib/academic/practice-bank/page-data";
import { readWorkspace } from "./workspace-data.mjs";

export async function getPersonalPractice(view:"notes"|"history") {
  const context=await getStudentContext();
  const owner=await practiceOwner(context);
  return owner ? readWorkspace(getD1RuntimeDatabase(),owner,view) : null;
}
