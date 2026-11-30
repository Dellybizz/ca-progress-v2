"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { subscribeToCommunityRealtime } from "@/lib/community/realtime-provider";
import type { CommunityChannel, CommunityChannelGroup } from "@/lib/community/types";
import { CommunityChannelList } from "./channel-list";

type ChannelSummary = Pick<CommunityChannel, "latestBody" | "latestAuthor" | "latestAt" | "latestSequence" | "unreadCount" | "canWrite"> & { key: string };

export function PreviewChatList({ groups }: { groups: CommunityChannelGroup[] }) {
  const selected = useSearchParams().get("channel");
  const [summaries, setSummaries] = useState<ChannelSummary[] | null>(null);
  const channels = useMemo(() => groups.flatMap((group) => group.channels), [groups]);
  const warmChats = useMemo(() => [...channels]
    .sort((left, right) => (right.latestAt ?? "").localeCompare(left.latestAt ?? ""))
    .slice(0, 2).map((channel) => channel.slug), [channels]);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    let requested = false;

    async function refresh() {
      if (controller.signal.aborted || document.visibilityState !== "visible") return;
      if (pending) { requested = true; return; }
      pending = true;
      try {
        const response = await fetch("/api/v1/community/channels", { cache: "no-store", signal: controller.signal });
        if (response.ok) {
          const data = await response.json() as { channels: ChannelSummary[] };
          if (!controller.signal.aborted && Array.isArray(data.channels)) setSummaries(data.channels);
        }
      } catch {
        // Retain the last visible list until the connection recovers.
      } finally {
        pending = false;
        if (requested) { requested = false; schedule(); }
      }
    }

    function schedule() {
      if (controller.signal.aborted || timer) return;
      timer = setTimeout(() => { timer = undefined; void refresh(); }, 160);
    }

    const subscriptions = channels.map((channel) => subscribeToCommunityRealtime({
      channelId: channel.id,
      channelSlug: channel.slug,
      passive: true,
      onDataChanged: schedule,
      onPinnedChanged: schedule,
      onConnectionChanged: (state) => { if (state === "connected") schedule(); },
    }));
    const interval = setInterval(schedule, 12000);
    window.addEventListener("community-preview:refresh", schedule);
    document.addEventListener("visibilitychange", schedule);

    return () => {
      controller.abort();
      clearTimeout(timer);
      clearInterval(interval);
      window.removeEventListener("community-preview:refresh", schedule);
      document.removeEventListener("visibilitychange", schedule);
      subscriptions.forEach((unsubscribe) => unsubscribe());
    };
  }, [channels]);

  const items = useMemo(() => {
    if (!summaries) return groups;
    const bySlug = new Map(summaries.map((summary) => [summary.key, summary]));
    return groups.map((group) => ({
      ...group,
      channels: group.channels.flatMap((channel) => {
        const summary = bySlug.get(channel.slug);
        if (!summary) return [];
        const { key: _key, ...fields } = summary;
        void _key;
        return [{ ...channel, ...fields }];
      }),
    })).filter((group) => group.channels.length);
  }, [groups, summaries]);

  return items.length ? <CommunityChannelList groups={items} activeSlug={selected} inPreview preloaded={warmChats} /> : <p>No chats available.</p>;
}
