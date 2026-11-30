import type { Metadata } from "next";
import Link from "next/link";
import { LoginRequired } from "@/components/auth/login-required";
import { OfflineSnapshot } from "@/components/offline/offline-snapshot";
import { PlannerClient } from "@/components/planner/planner-client";
import { getPhase8TodayModel } from "@/lib/planner/phase8-today";
import { getTodayPlanPageModel } from "@/lib/smart-planner/service";
import { getPlannerPageModel } from "@/lib/planner/service";
import styles from "@/components/planner/planner-preview.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Planner Preview", robots: { index: false, follow: false } };

export default async function PlannerPreviewPage() {
  const [model, today] = await Promise.all([
    getPlannerPageModel(),
    getPhase8TodayModel().catch(() => getTodayPlanPageModel()).catch(() => null),
  ]);
  const studyPlan = today?.mode === "ready" ? { date: today.planDate, items: today.items } : null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className="sr-only">Planner</h1>
        <nav aria-label="Planner shortcuts">
          <Link className="ui-button ui-button--secondary" href="/planner/today-preview">Today</Link>
          <Link className="ui-button ui-button--secondary" href="/calendar">Calendar</Link>
        </nav>
      </header>
      {model.mode === "ready" ? (
        <>
          <OfflineSnapshot kind="planner" data={model} />
          <PlannerClient model={model} redesign studyPlan={studyPlan} />
        </>
      ) : model.mode === "guest" ? (
        <LoginRequired next="/planner/preview" title="Sign in to see your planner" />
      ) : (
        <Link className="ui-button ui-button--primary" href="/settings/profile">Complete planner setup</Link>
      )}
    </div>
  );
}
