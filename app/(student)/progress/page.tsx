import type { Metadata } from "next";
import { ProgressPage } from "@/components/progress/progress-page";
import { getProgressPageModel } from "@/lib/progress/service";
import { isCALevel } from "@/lib/profile/validation";
import { OfflineSnapshot } from "@/components/offline/offline-snapshot";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Progress | CA Progress" };

export default async function Page({ searchParams }: { searchParams: Promise<{ level?: string | string[] }> }) {
  const { level } = await searchParams;
  const model = await getProgressPageModel(null, isCALevel(level) ? level : null);
  const browsing = model.mode === "ready" && model.levelBrowser?.readOnly;

  return <>
    {!browsing && <OfflineSnapshot kind="progress" data={model}/>}
    <ProgressPage model={model} redesign preview/>
  </>;
}
