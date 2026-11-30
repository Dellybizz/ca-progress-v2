import type { ReactNode } from "react";
import { Suspense } from "react";
import { PreviewChatList } from "@/components/community/preview-chat-list";
import CommunityPreviewLoading from "./loading";
import { getPreviewHomeModel } from "./home-model";

export default function CommunityPreviewLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CommunityPreviewLoading />}>
      <CommunityWorkspace>{children}</CommunityWorkspace>
    </Suspense>
  );
}

async function CommunityWorkspace({ children }: { children: ReactNode }) {
  const home = await getPreviewHomeModel();
  if (home.mode !== "ready") return children;
  return <PreviewChatList groups={home.groups} canModerate={home.role !== "student"} />;
}
