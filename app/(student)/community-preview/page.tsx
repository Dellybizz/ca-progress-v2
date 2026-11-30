import { redirect } from "next/navigation";

export default async function CommunityPreviewRedirect({
  searchParams,
}: {
  searchParams: Promise<{ channel?: string | string[] }>;
}) {
  const { channel } = await searchParams;
  redirect(typeof channel === "string" && channel.length <= 128
    ? `/community?channel=${encodeURIComponent(channel)}`
    : "/community");
}
