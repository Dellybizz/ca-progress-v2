import { notFound } from "next/navigation";
import { QuestionInsights } from "@/components/practice/insights";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { parseFilters } from "@/lib/academic/practice-bank/filters.mjs";
import { readStudentInsights } from "@/lib/academic/intelligence/student-insights.mjs";

export default async function InsightsPage({params,searchParams}:{
  params:Promise<{id:string}>; searchParams:Promise<Record<string,string|string[]|undefined>>;
}) {
  const {id}=await params;
  const query=await searchParams;
  const revision=Number(query.revision);
  if (!/^[a-f0-9-]{36}$/i.test(id)||!Number.isSafeInteger(revision)||revision<1) notFound();
  const {target}=parseFilters(query);
  const data=await readStudentInsights(getD1RuntimeDatabase(),id,revision,target);
  if (!data) notFound();
  return <QuestionInsights data={data} id={id} revision={revision} target={target}/>;
}
