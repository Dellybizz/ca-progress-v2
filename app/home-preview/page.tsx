import type { Metadata } from "next";
import { PublicShowcase } from "@/components/public/public-showcase";

export const metadata: Metadata = {
  title: "Homepage V2 preview | CA Progress",
  description: "Try the CA Progress study workspace with practice, notes, resources and a study planner.",
  robots: { index: false, follow: false },
};

export const dynamic = "force-dynamic";

export default function HomePreviewPage() {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  return <PublicShowcase date={date} />;
}
