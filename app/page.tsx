import type { Metadata } from "next";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { PUBLIC_RESOURCES_PATH, PUBLIC_SITE_ORIGIN } from "@/config/public-site";
import styles from "./public-home.module.css";

const title = "CA Exam Study Planner, Practice & Resources | CA Progress";
const description = "Plan your CA studies, track syllabus progress, and browse ICAI past papers, revision test papers and mock test papers by course, subject and attempt.";
export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: PUBLIC_SITE_ORIGIN + "/" },
  robots: { index: true, follow: true },
  openGraph: { type: "website", siteName: "CA Progress", title, description, url: PUBLIC_SITE_ORIGIN + "/" },
  twitter: { card: "summary", title, description },
};

export default function HomePage() {
  return <div className={styles.site}>
    <header className={styles.header}>
      <Link href="/" className={styles.brand}><BrandLogo placement="publicNavigation" decorative/><span>CA Progress</span></Link>
      <nav aria-label="Account and plans" className={styles.actions}>
        <Button asChild variant="ghost"><Link href="/pricing">Pricing</Link></Button>
        <Button asChild><Link href="/login?next=%2Fdashboard">Sign in</Link></Button>
      </nav>
    </header>
    <main className={styles.main}>
      <section className={styles.hero}>
        <h1>Plan, practise and revise for CA exams</h1>
        <p>Plan your studies, track chapter progress, practise questions and browse ICAI exam papers for CA Foundation, Intermediate and Final.</p>
        <div className={styles.actions}>
          <Button asChild><Link href="/dashboard">Open workspace</Link></Button>
          <Button asChild variant="secondary"><Link href={PUBLIC_RESOURCES_PATH}>Browse ICAI papers</Link></Button>
        </div>
      </section>
      <section aria-labelledby="study-tools">
        <h2 id="study-tools">Study tools</h2>
        <div className={styles.grid}>
          <Card><CardHeader title="Syllabus tracker"/><CardBody><p>Track chapters, revisions and test milestones.</p><Link href="/progress">View progress</Link></CardBody></Card>
          <Card><CardHeader title="Practice questions"/><CardBody><p>Work through chapter-wise and subject-level questions.</p><Link href="/practice">Open Practice</Link></CardBody></Card>
          <Card><CardHeader title="Tests"/><CardBody><p>Use timed tests and review your attempts.</p><Link href="/tests">Open Tests</Link></CardBody></Card>
          <Card><CardHeader title="ICAI exam resources"/><CardBody><p>Find past papers, available suggested answers, RTPs and MTPs by subject and attempt.</p><Link href={PUBLIC_RESOURCES_PATH}>Browse CA exam papers</Link></CardBody></Card>
        </div>
      </section>
    </main>
    <footer className={styles.footer}><span>CA Progress</span><Link href="/pricing">Plans and pricing</Link><Link href="/login">Sign in</Link></footer>
  </div>;
}
