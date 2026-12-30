import type { Metadata } from "next";
import Link from "next/link";
import { AnalyticsWorkspace } from "@/components/analytics/analytics-workspace";
import { LoginRequired } from "@/components/auth/login-required";
import { Card, CardBody } from "@/components/ui/card";
import { Icon } from "@/components/ui/icon";
import { PageHeader } from "@/components/ui/page-header";
import { getPhase9AnalyticsModel } from "@/lib/analytics/phase9";
import { optionalUser } from "@/lib/auth/server";
import { getPlanFeatureAccessForUser } from "@/lib/billing/feature-access";
import { getCurrentPhase8Snapshot } from "@/lib/planner/phase8";
import { getProgressPageModel } from "@/lib/progress/service";
import { getStudyPageModel } from "@/lib/study/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analytics | CA Progress" };

export default async function AnalyticsPage() {
  const identity = await optionalUser();
  const [model, study, planning, phase9, advancedAnalytics] = await Promise.all([
    getProgressPageModel(),
    getStudyPageModel(),
    getCurrentPhase8Snapshot(),
    getPhase9AnalyticsModel(),
    identity ? getPlanFeatureAccessForUser(identity.id, "advanced_analytics") : Promise.resolve(null),
  ]);

  if (model.mode === "guest") return <div className="progress-page">
    <PageHeader preview={false} eyebrow="Analytics" title="Study and progress analytics." description="Browse the analytics layout as a guest. Personal insights are available only after sign-in and only when your own recorded evidence supports them." actions={<div className="phase6-header-links"><Link href="/study">Focus</Link><Link href="/progress">Progress</Link></div>}/>
    <Card><CardBody><div className="phase6-empty"><Icon name="chart"/><strong>Analytics preview</strong><p>Guest mode does not create personal analytics or forecasts.</p></div></CardBody></Card>
    <LoginRequired next="/analytics" title="Sign in to view private analytics"/>
  </div>;

  if (model.mode === "setup") return <div className="progress-page">
    <PageHeader preview={false} eyebrow="Analytics" title="Complete your academic profile first." description="Analytics are scoped to your applicable chapters, verified attempt and completed student activity."/>
    <Link className="ui-button ui-button--primary" href="/settings/profile">Review profile</Link>
  </div>;

  return <AnalyticsWorkspace model={model} study={study} planning={planning} phase9={phase9} advancedAllowed={Boolean(advancedAnalytics?.allowed)}/>;
}
