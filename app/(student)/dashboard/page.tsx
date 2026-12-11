import type { Metadata } from "next";
import { DashboardDesignStyles } from "@/components/dashboard/dashboard-design-styles";
import { StudentDashboard } from "@/components/dashboard/student-dashboard";
import { getDashboardPageModel } from "@/lib/dashboard/service";
import { OfflineSnapshot } from "@/components/offline/offline-snapshot";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Home" };

export default async function DashboardPage() {
  const model = await getDashboardPageModel();
  return <><OfflineSnapshot kind="dashboard" data={model}/><div className="dashboard-preview"><DashboardDesignStyles/><StudentDashboard model={model} /></div></>;
}
