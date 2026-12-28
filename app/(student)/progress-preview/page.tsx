import type { Metadata } from "next";
import { ProgressPage } from "@/components/progress/progress-page";
import { getProgressPageModel } from "@/lib/progress/service";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Progress preview | CA Progress",
  robots: { index: false, follow: false },
};

// Design candidate: same academic and progress model, no changes to the
// default route or its offline snapshot. Keep candidate styling opt-in.
export default async function ProgressPreviewPage() {
  const model = await getProgressPageModel();
  return <ProgressPage model={model} redesign preview next="/progress-preview"/>;
}
