import Link from "next/link";
import { notFound } from "next/navigation";
import { QuestionBank } from "@/components/practice/question-bank";
import { practiceDestinations, practiceHref, questionHref } from "@/components/practice/destinations";
import { Icon } from "@/components/ui/icon";
import { getPracticeCollection } from "@/lib/academic/practice-overview";
import styles from "@/components/practice/practice.module.css";

const entryLinks = {
  smart: [
    { href: "/resources/practice?view=pyq", label: "Exam intelligence", description: "Explore question frequency and patterns" },
    { href: "/practice/revision", label: "Review due questions", description: "Open your personal revision list" },
  ],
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
  if (section === "tests" || section === "smart") {
    return <section className={styles.overview}><header className={styles.heading}><div><h1>{destination.label}</h1><p>{destination.description}</p></div></header>
      <div className={styles.workspaceGrid}>{entryLinks[section].map(item => <Link className={styles.tile} key={item.href} href={item.href}>
        <Icon name={destination.icon} size={20}/><strong>{item.label}</strong><small>{item.description}</small>
      </Link>)}</div>
    </section>;
  }
  if (section !== "notes" && section !== "revision" && section !== "bookmarks" && section !== "history") notFound();
  const { question } = await searchParams;
  const questionId = section === "notes" && typeof question === "string" && /^[a-f0-9-]{36}$/i.test(question)
    ? question : null;
  const collection = await getPracticeCollection(section, questionId).catch(() => null);
  return <section className={styles.overview}><header className={styles.heading}><div><h1>{destination.label}</h1><p>{destination.description}</p></div>
    {section === "notes" && questionId && <Link className={styles.attempt} href="/practice/notes">All practice notes</Link>}
    {section === "notes" && collection && !collection.guest && <Link className={styles.attempt} href="/notes"><Icon name="notes" size={17}/> Open Notes</Link>}
  </header>
    {!collection ? <div className={styles.empty}><p role="status">This list is temporarily unavailable.</p><Link href={practiceHref(section)}>Try again</Link></div>
      : collection.guest ? <div className={styles.empty}><p>Sign in to see your private practice activity.</p><Link href={`/login?next=${encodeURIComponent(practiceHref(section))}`}>Sign in</Link></div>
      : collection.notes.length || collection.questions.length ? <div className={styles.rows}>
        {collection.notes.map(note => <Link key={note.id} href={`/notes/${encodeURIComponent(note.id)}`}><Icon name="notes" size={17}/><span>{note.title}{note.questionTitle && <small>{note.questionTitle}</small>}</span><Icon name="chevron" size={14}/></Link>)}
        {collection.questions.map(question => <Link key={`${question.id}:${question.revision}`} href={questionHref(question.id, question.revision)}><Icon name={destination.icon} size={17}/><span>{question.title}<small>{question.subject} · {question.chapter}</small></span><Icon name="chevron" size={14}/></Link>)}
      </div> : <div className={styles.empty}><p>{section === "notes" ? "No question-linked notes yet." : section === "bookmarks" ? "No saved questions yet." : section === "revision" ? "No questions due for revision." : "No practice attempts yet."}</p>
        <Link href={section === "notes" ? "/notes" : practiceHref("question-bank")}>{section === "notes" ? "Open Notes" : "Browse questions"} <Icon name="arrow" size={15}/></Link></div>}
  </section>;
}
