import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import type { getPracticeOverview } from "@/lib/academic/practice-overview";
import { practiceDestinations, practiceHref, questionHref } from "./destinations";
import styles from "./practice.module.css";

type OverviewModel = Awaited<ReturnType<typeof getPracticeOverview>>;
export function PracticeOverview({ model }: { model: Omit<OverviewModel,"subjects"> & { subjects: Pick<OverviewModel["subjects"][number],"id"|"title">[] } }) {
  const { context, data, subjects, attemptLabel, progress } = model;
  const accuracy = data?.accuracy == null ? "—" : `${Math.round(data.accuracy * 100)}%`;
  const metrics = [
    { label: "Questions completed", icon: "checklist", value: data?.completed ?? "—" },
    { label: "Verified MCQ accuracy", icon: "target", value: accuracy },
    { label: "Due for revision", icon: "redo", value: data?.revisionDue ?? "—" },
    { label: "Practice streak", icon: "clock", value: data?.streak != null ? `${data.streak} ${data.streak === 1 ? "day" : "days"}` : "—" },
  ] as const;
  return <div className={styles.overview}>
    <header className={styles.heading}>
      <div><h1>Practice</h1><p>{context.userId ? `Your practice overview, ${context.displayName}` : "Build confidence, one question at a time."}</p></div>
      <Link href="/settings/profile" className={styles.attempt}><Icon name="calendar" size={16}/>{attemptLabel ?? "Set target attempt"}</Link>
    </header>
    <div className={styles.statGrid} aria-label="Practice statistics">
      {metrics.map(stat => <div className={styles.stat} key={stat.label}><Icon name={stat.icon} size={17}/><strong>{stat.value}</strong><span>{stat.label}</span></div>)}
    </div>
    <section className={styles.resume} aria-labelledby="practice-resume">
      <span>Continue practising</span>
      <h2 id="practice-resume">{data?.resume?.subject ?? "Ready to practise?"}</h2>
      <p>{data?.resume ? `${data.resume.chapter} · ${data.resume.title}` :
        !context.userId ? "Sign in to see your progress and pick up where you left off." :
          data ? "Choose a subject or find a question to get started." : "Your activity is temporarily unavailable."}</p>
      {data?.resume && <><progress value={data.resume.completed} max={data.resume.total} aria-label="Session progress"/><small>{data.resume.completed} of {data.resume.total} questions completed</small></>}
      <Link href={data?.resume ? (/^[a-f0-9-]{36}$/i.test(data.resume.sessionId)
        ? `/practice/session/${data.resume.sessionId}?question=${data.resume.ordinal}`
        : questionHref(data.resume.id, data.resume.revision)) :
        context.userId ? practiceHref("question-bank") : "/login?next=%2Fpractice"}>
        {data?.resume ? "Resume practice" : context.userId ? "Browse questions" : "Sign in"} <Icon name="arrow" size={16}/>
      </Link>
    </section>
    <section aria-labelledby="practice-workspace"><h2 id="practice-workspace">Your workspace</h2>
      <div className={styles.workspaceGrid}>{practiceDestinations.slice(1).map(item => <Link key={item.slug} className={styles.tile} href={practiceHref(item.slug)}>
        <Icon name={item.icon} size={20}/><strong>{item.label}</strong><small>{item.description}</small>
      </Link>)}</div>
    </section>
    <section aria-labelledby="practice-quick"><h2 id="practice-quick">Quick practice</h2>
      <div className={styles.quickGrid}>
        <Link className={styles.tile} href="/practice/smart"><Icon name="sparkles" size={20}/>Smart Practice</Link>
        <Link className={styles.tile} href={practiceHref("bookmarks")}><Icon name="book" size={20}/>Saved questions</Link>
        <Link className={styles.tile} href={practiceHref("revision")}><Icon name="target" size={20}/>Revision due</Link>
      </div>
    </section>
    <section aria-labelledby="practice-subjects">
      <h2 id="practice-subjects">Practise by subject</h2>
      {subjects.length ? <div className={styles.rows}>{subjects.map(subject => {
        const percent = progress?.subjects.find(row => row.id === subject.id && row.chapterCount > 0)?.completionPercent;
        return <Link key={subject.id}
          href={`/practice/question-bank?${new URLSearchParams({ level: context.selection!.level, subject: subject.title })}`}>
          <Icon name="book" size={17}/><span>{subject.title}{percent != null && <progress aria-label="Syllabus chapter completion" value={percent} max={100}/>}</span>
          <span className={styles.rowAction}>{percent != null && <small title="Syllabus chapter completion">{percent}%</small>}<Icon name="chevron" size={14}/></span>
        </Link>;
      })}</div> : <div className={styles.empty}><p>Choose a verified target attempt to see your subjects here.</p><Link href="/settings/profile">Set up academic profile <Icon name="arrow" size={15}/></Link></div>}
    </section>
  </div>;
}
