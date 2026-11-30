import type { Metadata } from "next";
import Link from "next/link";
import { LoginRequired } from "@/components/auth/login-required";
import { PreviewChatList } from "@/components/community/preview-chat-list";
import { getPhase7CommunityHomeModel } from "@/lib/community/phase7";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Community | CA Progress" };

export default async function CommunityPage({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string | string[] }>;
}) {
  const { channel } = await searchParams;
  const slug = typeof channel === "string" && channel.length <= 128 ? channel : null;
  const home = await getPhase7CommunityHomeModel();
  if (home.mode === "guest") {
    return <LoginRequired next={slug ? `/community?channel=${encodeURIComponent(slug)}` : "/community"} title="Sign in to open Community" />;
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

  return <PreviewChatList groups={home.groups} canModerate={home.role !== "student"} />;
}
