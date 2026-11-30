import type { Metadata } from "next";
import { CommunityHome } from "@/components/community/community-home";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Community | CA Progress" };

export default function CommunityPage() {
  return <CommunityHome />;
}
