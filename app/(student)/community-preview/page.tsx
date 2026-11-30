import type { Metadata } from "next";
import Link from "next/link";
import { LoginRequired } from "@/components/auth/login-required";
import { CommunityChannelList } from "@/components/community/channel-list";
import { CommunityChat } from "@/components/community/community-chat";
import { Icon } from "@/components/ui/icon";
import { getPhase7CommunityChannelModel, getPhase7CommunityHomeModel } from "@/lib/community/phase7";
import styles from "./preview.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Community Preview",
  robots: { index: false, follow: false },
};

export default async function CommunityPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string | string[] }>;
}) {
  const { channel } = await searchParams;
  const slug = typeof channel === "string" && channel.length <= 128 ? channel : null;
  const conversation = slug ? await getPhase7CommunityChannelModel(slug) : null;

  if (conversation?.mode === "ready") {
    return (
      <div className={styles.preview}>
        <CommunityChat key={conversation.channel.id} model={conversation} inPreview />
      </div>
    );
  }

  const home = await getPhase7CommunityHomeModel();
  if (home.mode === "guest") {
    return <LoginRequired next={slug ? `/community-preview?channel=${encodeURIComponent(slug)}` : "/community-preview"} title="Sign in to open Community" />;
  }
  if (home.mode === "setup") {
    return (
      <section className="phase10-denied">
        <h1>Complete your academic profile</h1>
        <p>Your level and group determine which chats you can access.</p>
        <Link href="/settings/profile" className="ui-button ui-button--primary">Review profile</Link>
      </section>
    );
  }

  return (
    <div className={`${styles.preview} ${styles.unselected}`}>
      <div className="phase10-split-chat">
        <aside className="phase10-chat-sidebar" aria-label="Chats">
          <header className="phase10-chat-sidebar-head">
            <h1>Chats</h1>
            {home.role !== "student" && <Link href="/admin/community/moderation">Moderation</Link>}
          </header>
          {home.groups.length > 0 ? <CommunityChannelList groups={home.groups} inPreview /> : <p className={styles.noChannels}>No chats available.</p>}
        </aside>
        <section className={styles.emptyPane} aria-labelledby="community-preview-empty-title">
          <span className={styles.emptyIcon} aria-hidden="true"><Icon name="community" size={32} /></span>
          <h2 id="community-preview-empty-title">{slug ? "Chat unavailable" : "CA Progress Community"}</h2>
          <p>{slug ? "Choose another chat from the list." : "Select a chat to start."}</p>
        </section>
      </div>
    </div>
  );
}
