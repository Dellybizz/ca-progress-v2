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
import { Icon } from "@/components/ui/icon";
import { getPracticeCollection } from "@/lib/academic/practice-overview";
import styles from "@/components/practice/practice.module.css";

const entryLinks = {
  tests: [
    { href: "/tests/centre", label: "Test Centre", description: "Open your tests and mocks" },
    { href: "/tests", label: "Test archive", description: "Review your recorded attempts and files" },
  ],
};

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
    return <section className={styles.overview}><header className={styles.heading}><div><h1>{destination.label}</h1><p>{destination.description}</p></div></header>
      <div className={styles.workspaceGrid}>{entryLinks[section].map(item => <Link className={styles.tile} key={item.href} href={item.href}>
        <Icon name={destination.icon} size={20}/><strong>{item.label}</strong><small>{item.description}</small>
      </Link>)}</div>
    </section>;
  }
  if (section==="notes"||section==="history") {
    const data=await getPersonalPractice(section);
    if (!data) return <section className={styles.overview}><h1>{destination.label}</h1><Link href={`/login?next=${encodeURIComponent(practiceHref(section))}`}>Sign in to open your private workspace</Link></section>;
    const {question}=await searchParams;
    return section==="history"?<PracticeHistory sessions={data.sessions}/>:
      <PracticeNotes notes={data.notes} question={typeof question==="string"?question:undefined}/>;
  }
  if(section==="revision"||section==="mistakes"||section==="performance"){
    const data=await getPracticeReport();
    if(!data)return <section className={styles.overview}><h1>{destination.label}</h1><Link href={`/login?next=${encodeURIComponent(practiceHref(section))}`}>Sign in to see your private Practice data</Link></section>;
    if(section==="revision")return <RevisionPlan report={data.report} timezone={data.timezone}/>;
    if(section==="mistakes")return <MistakeBook report={data.report}/>;
    return <Performance report={data.report}/>;
  }
  if (section !== "bookmarks") notFound();
  const collection = await getPracticeCollection(section).catch(() => null);
  return <PracticeBookmarks collection={collection}/>;
}
