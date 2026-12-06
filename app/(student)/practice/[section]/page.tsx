import { getServerRuntimeValue } from "@/lib/cloudflare/runtime-env";
import { ExamHistory } from "@/components/tests/exam-history";
import {examHistory,examRevisionRequests} from '@/lib/tests/exam-history';
import Link from "next/link";
import { notFound } from "next/navigation";
import { QuestionBank } from "@/components/practice/question-bank";
import { SmartPractice } from "@/components/practice/smart";
import { PracticeHistory, PracticeNotes } from "@/components/practice/personal-workspace";
import { getPersonalPractice } from "@/lib/academic/practice-player/workspace";
import { getPracticeReport } from "@/lib/academic/student-data/practice-report-page";
import { MistakeBook,Performance,RevisionPlan } from "@/components/practice/performance";
import { practiceDestinations, practiceHref } from "@/components/practice/destinations";
import { PracticeBookmarks } from "@/components/practice/bookmarks";
import { TestCentre } from "@/components/practice/test-centre";
import { ExamBuilder } from "@/components/practice/exam-builder";
import { testNavigation, testTypes } from "@/components/practice/test-destinations";
import { getStudentContext } from "@/lib/academic/student-context";
import { getD1RuntimeDatabase } from "@/lib/data/d1/client";
import { optionalUser } from "@/lib/auth/server";
import { readPracticeCentre } from "@/lib/tests/practice-centre.mjs";
import { resourceLevels } from "@/lib/resources/curated-types";
import { getPracticeCollection } from "@/lib/academic/practice-overview";
import styles from "@/components/practice/practice.module.css";

const testViews = new Set<string>([...testTypes.map(item=>item.id),...testNavigation.map(([id])=>id)]);

export default async function PracticeSection({ params, searchParams }: {
  params: Promise<{ section: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { section } = await params;
  const destination = practiceDestinations.find(item => item.slug === section);
  if (!destination || !destination.slug) notFound();
  if (section === "question-bank") {
    return <QuestionBank params={await searchParams}/>;
  }
  if (section === "smart") return <SmartPractice params={await searchParams}/>;
  if (section === "tests") {
    const [query,context,user] = await Promise.all([searchParams,getStudentContext(),optionalUser()]);
    const view = typeof query.view==="string"&&testViews.has(query.view) ? query.view : "";
    const level = resourceLevels.find(value=>value===query.level)
      ?? resourceLevels.find(value=>value===context.selection?.level) ?? "intermediate";
    if(view==="custom"||view==="pyq"||view==="rtp")return <ExamBuilder params={query} level={level} view={view} owner={user?.id??null}/>;
    const data = await readPracticeCentre(getD1RuntimeDatabase(),{user:user?.id??null,level,view});
    return <TestCentre data={data} view={view} level={level} timezone={context.timezone||"Asia/Kolkata"}/>;
  }
  if (section==="notes"||section==="history") {
    const data=await getPersonalPractice(section);
    if (!data) return <section className={styles.overview}><h1>{destination.label}</h1><Link href={`/login?next=${encodeURIComponent(practiceHref(section))}`}>Sign in to open your private workspace</Link></section>;
    const {question}=await searchParams;
    if(section==="history"&&getServerRuntimeValue("CA_UNIFIED_PRACTICE")==="1"){
      const student=await optionalUser();
      const input=await searchParams;
      const filters=Object.fromEntries(Object.entries(input).filter((entry):entry is [string,string]=>typeof entry[1]==="string"));
      return <><Link href="/practice">Back to Practice</Link>
        {student&&<ExamHistory data={await examHistory(student.id)} params={filters} mode="attempts" historyPath="/practice/history"/>}
        <PracticeHistory sessions={data.sessions}/>
      </>;
    }
    return section==="history"?<PracticeHistory sessions={data.sessions}/>:
      <PracticeNotes notes={data.notes} question={typeof question==="string"?question:undefined}/>;
  }
  if(section==="revision"||section==="mistakes"||section==="performance"){
    const data=await getPracticeReport();
    if(!data)return <section className={styles.overview}><h1>{destination.label}</h1><Link href={`/login?next=${encodeURIComponent(practiceHref(section))}`}>Sign in to see your private Practice data</Link></section>;
    if(section==="revision"){
      const student=await optionalUser();
      const requested=student?await examRevisionRequests(student.id):[];
      return <><RevisionPlan report={data.report} timezone={data.timezone}/>
        {requested.length>0&&<section className={styles.overview}><h2>Requested from examinations</h2>
         <ul>{requested.map(row=><li key={row.id}><Link href={`/practice/question-bank?target=&bookmarked=1`}>{row.title}</Link></li>)}</ul>
        </section>}</>;
    }
    if(section==="mistakes"){
      const student=await optionalUser();
      const mistakes=student?(await examHistory(student.id)).summary.mistakes:[];
      return <><MistakeBook report={data.report}/>{mistakes.length>0&&<section className={styles.overview}><h2>Examination mistakes</h2>
        <ul>{mistakes.slice(0,30).map(row=><li key={row.questionId+':'+row.revision}>
         <Link href={`/tests/centre?attempt=${row.attemptId}#question-${row.questionId}`}>{row.chapter} · {row.category} · {row.lost/2} marks lost</Link>
        </li>)}</ul></section>}</>;
    }
    return <Performance report={data.report}/>;
  }
  if (section !== "bookmarks") notFound();
  const collection = await getPracticeCollection(section).catch(() => null);
  return <PracticeBookmarks collection={collection}/>;
}
