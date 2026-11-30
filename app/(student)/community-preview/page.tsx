import type { Metadata } from "next";
import Link from "next/link";
import { LoginRequired } from "@/components/auth/login-required";
import { getPreviewHomeModel } from "./home-model";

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
  const home = await getPreviewHomeModel();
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

  return null;
}
