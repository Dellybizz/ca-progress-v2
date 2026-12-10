import { DashboardDesignStyles } from "@/components/dashboard/dashboard-design-styles";
import { StudentDashboard } from "@/components/dashboard/student-dashboard";
import { getDashboardPageModel } from "@/lib/dashboard/service";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Dashboard Preview",
  robots: { index: false, follow: false },
};

export default async function DashboardPreviewPage() {
  const model = await getDashboardPageModel();
  return (
    <div className="dashboard-preview">
      <DashboardDesignStyles/>
      <StudentDashboard model={model} />
    </div>
  );
}
