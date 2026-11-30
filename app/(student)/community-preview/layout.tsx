import type { ReactNode } from "react";
import { Suspense } from "react";
import { PreviewChatList } from "@/components/community/preview-chat-list";
import { getPreviewHomeModel } from "./home-model";

export default async function CommunityPreviewLayout({ children }: { children: ReactNode }) {
  const home = await getPreviewHomeModel();
  if (home.mode !== "ready") return children;
  return <Suspense><PreviewChatList groups={home.groups} canModerate={home.role !== "student"} /></Suspense>;
}
