import type { Metadata } from "next";
import Link from "next/link";
import { LoginRequired } from "@/components/auth/login-required";
import { NotificationCenter } from "@/components/planner/notification-center";
import { TodayPlanClient } from "@/components/planner/today-plan-client";
import { WeekSummaryShare } from "@/components/planner/week-summary-share";
import { Icon } from "@/components/ui/icon";
import { getCurrentPhase8Snapshot } from "@/lib/planner/phase8";
import { getPhase8TodayModel } from "@/lib/planner/phase8-today";
import { getTodayPlanPageModel } from "@/lib/smart-planner/service";
import styles from "../today-preview/today.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Today | CA Progress" };

export default async function TodayPlanPage() {
  const [model, planning] = await Promise.all([
    getPhase8TodayModel().catch(async (error) => {
      console.error("[today] enriched display model unavailable; using canonical plan", error);
      return getTodayPlanPageModel();
    }),
    getCurrentPhase8Snapshot().catch((error) => {
      console.error("[today] planning snapshot unavailable", error);
      return null;
    }),
  ]);

  if (model.mode === "guest") {
    return <div className={styles.page}><h1>Today</h1><LoginRequired next="/planner/today" title="Sign in to see your study plan" /></div>;
  }
  if (model.mode === "setup") {
    return <div className={styles.page}><h1>Set up your study plan</h1><p>Choose your CA level, group and attempt to get started.</p><Link className="ui-button ui-button--primary" href="/onboarding?next=%2Fplanner%2Ftoday">Continue setup</Link></div>;
  }

  const date = new Intl.DateTimeFormat("en-IN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(model.planDate + "T00:00:00Z"));
  const completedMinutes = "completedStudyMinutes" in model ? model.completedStudyMinutes : null;
  const enriched = "evidenceMode" in model;
  const firstWeek = enriched ? model.firstWeek : null;
  const goals = planning?.goals.filter((goal) => goal.status === "active").slice(0, 3) ?? [];
  const countdown = planning?.countdown;
  const examStatus = countdown?.periodStatus === "exam_period" ? "Exam period"
    : countdown?.periodStatus === "completed" ? "Exam completed"
    : countdown?.daysRemaining != null ? `${countdown.daysRemaining} days to exams`
    : "Exam date pending";

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div><time dateTime={model.planDate}>{date}</time><h1 className="sr-only">Today</h1></div>
        <div className={styles.headerActions}>
          <Link href="/planner?intent=add-task" className="ui-button ui-button--secondary"><Icon name="plus" size={17} /> Add task</Link>
          <Link href="/planner" className="ui-button ui-button--secondary">Full planner</Link>
        </div>
      </header>
      {!enriched && <div className="phase9-warning" role="status"><Icon name="sparkles" size={17}/><span>Today is running in core mode. Optional study insights are temporarily unavailable. Your study plan remains usable.</span></div>}
      <TodayPlanClient model={model} redesign={{ completedMinutes, examStatus }} />
      {(planning || firstWeek) && (
        <details className={styles.details}>
          <summary>Goals, reminders and study guidance</summary>
          {goals.length > 0 && <section className={styles.goals} aria-label="Active goals">{goals.map((goal) => (
            <div key={goal.id}><strong>{goal.title}</strong><span>{goal.currentValue} / {goal.targetValue} {goal.targetUnit}</span></div>
          ))}<Link href="/goals" className="ui-text-link">View goals</Link></section>}
          {planning && <NotificationCenter notifications={planning.notifications} preferences={planning.notificationPreferences} compact />}
          {firstWeek && <section className={styles.guidance}><h2>{firstWeek.title}</h2><p>{firstWeek.body}</p><div className={styles.headerActions}>
            {firstWeek.primaryHref && firstWeek.primaryLabel && <Link className="ui-button ui-button--primary" href={firstWeek.primaryHref}>{firstWeek.primaryLabel}</Link>}
            {firstWeek.secondaryHref && firstWeek.secondaryLabel && <Link className="ui-button ui-button--secondary" href={firstWeek.secondaryHref}>{firstWeek.secondaryLabel}</Link>}
            {firstWeek.shareText && <WeekSummaryShare text={firstWeek.shareText} />}
          </div></section>}
        </details>
      )}
    </div>
  );
}
