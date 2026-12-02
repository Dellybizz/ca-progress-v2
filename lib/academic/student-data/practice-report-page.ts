import "server-only";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { getBankContext } from "@/lib/academic/practice-bank/page-data";
import { getStudentContext } from "@/lib/academic/student-context";
import { readPracticeReport } from "./practice-report.mjs";

export async function getPracticeReport(){
  const [context,{owner,filters}]=await Promise.all([getStudentContext(),getBankContext({})]);
  if(!owner)return null;
  const timezone=context.timezone||"Asia/Kolkata";
  return {report:await readPracticeReport(getD1RuntimeDatabase(),owner,{timezone,target:filters.target||null}),timezone};
}
