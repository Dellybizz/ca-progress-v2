import type { Metadata } from "next";
import { PublicShowcase } from "@/components/public/public-showcase";

export const metadata: Metadata = {
  title: "Homepage V2 preview | CA Progress",
  description: "Explore a demonstration of the connected CA Progress study workspace.",
  robots: { index: false, follow: false },
};

export default function HomePreviewPage() {
  return <PublicShowcase />;
}
