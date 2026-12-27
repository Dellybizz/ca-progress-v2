import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/data-view";
import type { Metadata } from "next";
import Link from "next/link";
import { Phase9ActionableAnalytics } from "@/components/analytics/phase9-actionable";
import { StudyTrend } from "@/components/analytics/study-trend";
import { formatStudyDuration } from "@/components/analytics/study-duration";
import { LoginRequired } from "@/components/auth/login-required";
import { getPhase9AnalyticsModel } from "@/lib/analytics/phase9";
import { optionalUser } from "@/lib/auth/server";
import { getPlanFeatureAccessForUser } from "@/lib/billing/feature-access";
import { getCurrentPhase8Snapshot } from "@/lib/planner/phase8";
import { getProgressPageModel } from "@/lib/progress/service";
import { getStudyPageModel } from "@/lib/study/service";
import styles from "@/components/analytics/analytics-preview.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics Preview", robots: { index: false, follow: false } };

const sessionDate = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });

export default async function AnalyticsPreviewPage() {
  const progress = await getProgressPageModel();

  if (progress.mode !== "ready") {
    return <div className={styles.page}>
      <h1>Analytics</h1>
      {progress.mode === "guest"
        ? <LoginRequired next="/analytics/preview" title="Sign in to view your analytics" />
        : <Link className="ui-button ui-button--primary" href="/settings/profile">Complete academic profile</Link>}
    </div>;
  }

  const [study, planning, identity] = await Promise.all([getStudyPageModel(), getCurrentPhase8Snapshot(), optionalUser()]);
  const access = identity && await getPlanFeatureAccessForUser(identity.id, "advanced_analytics");
  const advanced = access?.allowed ? await getPhase9AnalyticsModel() : null;
  const analytics = progress.analytics;
  const activity = study.mode === "ready" ? study.analytics : null;
  const coverage = [
    { label: "First completion", value: analytics.completionPercent, detail: `${analytics.completedCount} of ${analytics.chapterCount} chapters` },
    { label: "Revision coverage", value: analytics.revisionPercent, detail: `${analytics.revision1Count} first · ${analytics.revision2Count} second` },
    { label: "Test coverage", value: analytics.testPercent, detail: `${analytics.test1Count} Test 1 · ${analytics.test2Count} Test 2` },
  ];

  return (
    <div className={styles.page}>
      <header className={styles.pageHeader}>
        <h1 className="sr-only">Analytics</h1>
        <nav aria-label="Analytics shortcuts">
          <Link href="/progress" className="ui-button ui-button--secondary">Progress</Link>
          <Link href="/analytics/forecast" className="ui-button ui-button--secondary">Forecast</Link>
        </nav>
      </header>
      <div className={styles.overview}>
        {activity ? <StudyTrend daily={activity.daily} total={activity.last7DaysSeconds} sessions={activity.sessionCountLast7Days} streak={activity.streakDays} />
          : <section className={styles.panel}><h2>Study time</h2><p>Study activity is unavailable.</p></section>}
        <section className={styles.panel} aria-labelledby="coverage-heading">
          <h2 id="coverage-heading">Syllabus coverage</h2>
          {analytics.chapterCount ? <dl className={styles.coverage}>{coverage.map((metric) => (
            <div key={metric.label}>
              <dt>{metric.label}</dt><dd>{metric.value}%</dd>
              <progress value={metric.value} max={100} aria-label={metric.label} />
              <small>{metric.detail}</small>
            </div>
          ))}</dl> : <p>No syllabus chapters available.</p>}
        </section>
      </div>
      <section className={styles.panel} aria-labelledby="subjects-heading">
        <header className={styles.sectionHeader}>
          <h2 id="subjects-heading">Subject progress</h2>
          <span>{analytics.stagesAddedLast7Days} stages added in the last 7 days</span>
        </header>
        {analytics.subjects.length ? <Table label="Subject progress" layout="scroll" scrollClassName={styles.tableScroll} className={styles.subjectTable}>
            <TableHeader><TableRow><TableHead scope="col">Subject</TableHead><TableHead scope="col">Overall</TableHead><TableHead scope="col">Completion</TableHead><TableHead scope="col">Revision</TableHead><TableHead scope="col">Tests</TableHead></TableRow></TableHeader>
            <TableBody>{analytics.subjects.map((subject) => (
              <TableRow key={subject.id}>
                <TableHead scope="row"><Link href={`/subjects/${subject.slug}/progress`}>{subject.title}</Link><small>{subject.groupName} · {subject.chapterCount} chapters</small></TableHead>
                <TableCell><strong>{subject.overallPercent}%</strong><progress value={subject.overallPercent} max={100} aria-label={`${subject.title} overall progress`} /></TableCell>
                <TableCell>{subject.completionPercent}%</TableCell><TableCell>{subject.revisionPercent}%</TableCell><TableCell>{subject.testPercent}%</TableCell>
              </TableRow>
            ))}</TableBody>
          </Table> : <p>No subject progress available.</p>}
      </section>
      <div className={styles.detailsGrid}>
        {activity && <section className={styles.panel}>
          <header className={styles.sectionHeader}><h2>Recent sessions</h2><Link className="ui-text-link" href="/activity">All activity</Link></header>
          {activity.recentSessions.length ? <ul className={styles.records}>{activity.recentSessions.slice(0, 5).map((session) => (
            <li key={session.id}><span><strong>{session.intendedTaskTitle ?? session.chapterTitle ?? session.subjectTitle ?? "General study"}</strong>
              <time dateTime={session.endedAt}>{sessionDate.format(new Date(session.endedAt))}</time></span>
              <b>{formatStudyDuration(session.durationSeconds)}</b></li>
          ))}</ul> : <p>No completed sessions yet.</p>}
        </section>}
        {planning && <section className={styles.panel}>
          <header className={styles.sectionHeader}><h2>Goal progress</h2><Link className="ui-text-link" href="/goals">View goals</Link></header>
          {planning.goals.length ? <ul className={styles.records}>{planning.goals.map((goal) => (
            <li key={goal.id}><span><strong>{goal.title}</strong><small>{goal.currentValue} / {goal.targetValue} {goal.targetUnit}</small></span><b>{goal.progressPercent}%</b></li>
          ))}</ul> : <p>No goals yet.</p>}
        </section>}
      </div>
      {advanced?.mode === "ready" ? <details className={styles.panel}>
        <summary>Advanced analysis</summary><Phase9ActionableAnalytics model={advanced} />
      </details> : access && !access.allowed ? <section className={styles.panel}>
        <header className={styles.sectionHeader}><h2>Advanced analysis</h2><Link className="ui-text-link" href="/pricing">Compare plans</Link></header>
        <p>Revision priorities, subject consistency and test insights are available on Pro.</p>
      </section> : null}
    </div>
  );
}

