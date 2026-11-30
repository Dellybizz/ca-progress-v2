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
      <style>{`.dashboard-preview .dashboard-a1 :is(.dashboard-a1-focus,.dashboard-a1-exam,.dashboard-a1-continue,.dashboard-a1-leaderboard,.dashboard-a1-update,.dashboard-a1-actions) {
  border: 1px solid var(--color-border, #e2e5f0);
  border-radius: 16px;
  padding: 18px;
}
.dashboard-preview .dashboard-a1 :is(.dashboard-a1-continue,.dashboard-a1-leaderboard,.dashboard-a1-update,.dashboard-a1-actions) {
  background: var(--color-surface, #fff);
}
.dashboard-preview .dashboard-a1 .dashboard-a1-focus {
  grid-template-columns: minmax(0, 1fr);
  background: color-mix(in srgb, var(--color-brand, #5141ba) 9%, var(--color-surface, #fff));
}
.dashboard-preview .dashboard-a1 .dashboard-a1-focus__index { display: none; }
.dashboard-preview .dashboard-a1 .dashboard-a1-focus__content { min-width: 0; padding: 6px; }
.dashboard-preview .dashboard-a1 .dashboard-a1-exam { background: #252342; }
.dashboard-preview .dashboard-a1 .dashboard-a1-pulse {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  border: 0;
  background: none;
}
.dashboard-preview .dashboard-a1 .dashboard-a1-pulse > a {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  padding: 12px 14px;
  border: 1px solid var(--color-border, #e2e5f0);
  border-top: 3px solid var(--metric-color);
  border-radius: 13px;
  background: color-mix(in srgb, var(--metric-color) 8%, var(--color-surface, #fff));
}
.dashboard-preview .dashboard-a1-pulse > a:nth-child(1) {
  --metric-color: #6652c8;
  --metric-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%20fill%3D'none'%20stroke%3D'black'%20stroke-width%3D'1.7'%3E%3Ccircle%20cx%3D'12'%20cy%3D'13'%20r%3D'8'%2F%3E%3Cpath%20d%3D'M12%209v5l3%202M9%202h6'%2F%3E%3C%2Fsvg%3E");
}
.dashboard-preview .dashboard-a1-pulse > a:nth-child(2) {
  --metric-color: #16816e;
  --metric-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%20fill%3D'none'%20stroke%3D'black'%20stroke-width%3D'1.7'%3E%3Cpath%20d%3D'M4%2020V10M10%2020V4M16%2020v-7M22%2020H2'%2F%3E%3C%2Fsvg%3E");
}
.dashboard-preview .dashboard-a1-pulse > a:nth-child(3) {
  --metric-color: #ac631d;
  --metric-icon: url("data:image/svg+xml,%3Csvg%20xmlns%3D'http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg'%20viewBox%3D'0%200%2024%2024'%20fill%3D'none'%20stroke%3D'black'%20stroke-width%3D'1.7'%3E%3Cpath%20d%3D'M12%202c1%205%206%206%206%2012a6%206%200%201%201-12%200c0-3%202-5%204-7%200%203%201%204%202%204%202-2%202-5%200-9Z'%2F%3E%3C%2Fsvg%3E");
}
.dashboard-preview .dashboard-a1-pulse > a::before {
  content: "";
  width: 24px;
  height: 24px;
  background: var(--metric-color);
  mask: var(--metric-icon) center / 20px 20px no-repeat;
}
.dashboard-preview .dashboard-a1 .dashboard-a1-pulse small { font-size: 12px; font-weight: 700; }
.dashboard-preview .dashboard-a1 .dashboard-a1-pulse strong { margin: 0; font-size: 25px; }
.dashboard-preview .dashboard-a1 .dashboard-a1-pulse span { font-size: 11px; }
.dashboard-preview .dashboard-a1 .dashboard-leaderboard-state {
  padding: 8px 0;
  font-size: 13px;
  color: var(--color-text-soft, #59637c);
}
@media (max-width: 480px) {
  .dashboard-preview .dashboard-a1 .dashboard-a1-pulse { grid-template-columns: 1fr; }
  .dashboard-preview .dashboard-a1 .dashboard-a1-pulse > a {
    display: grid;
    grid-template-columns: 28px 1fr auto;
    align-items: center;
    column-gap: 9px;
  }
  .dashboard-preview .dashboard-a1-pulse > a::before { grid-row: span 2; }
  .dashboard-preview .dashboard-a1 .dashboard-a1-pulse strong { grid-column: 3; grid-row: 1 / span 2; }
  .dashboard-preview .dashboard-a1 .dashboard-a1-pulse span { grid-column: 2; }
}`}</style>
      <StudentDashboard model={model} />
    </div>
  );
}
