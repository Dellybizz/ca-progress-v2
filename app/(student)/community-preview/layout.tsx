import type { ReactNode } from "react";
import Link from "next/link";
import { Suspense } from "react";
import { CommunityChannelList } from "@/components/community/channel-list";
import { PreviewChatList } from "@/components/community/preview-chat-list";
import { getPreviewHomeModel } from "./home-model";
import styles from "./preview.module.css";

export default async function CommunityPreviewLayout({ children }: { children: ReactNode }) {
  const home = await getPreviewHomeModel();
  if (home.mode !== "ready") return children;

  return (
    <div className={styles.workspace}>
      <aside className={styles.sidebar} aria-label="Chats">
        <header className="phase10-chat-sidebar-head">
          <h1>Chats</h1>
          {home.role !== "student" && <Link href="/admin/community/moderation">Moderation</Link>}
        </header>
        <Suspense fallback={<CommunityChannelList groups={home.groups} inPreview />}>
          <PreviewChatList groups={home.groups} />
        </Suspense>
      </aside>
      {children}
    </div>
  );
}
