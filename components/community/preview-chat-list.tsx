"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { subscribeToCommunityRealtime } from "@/lib/community/realtime-provider";
import type { CommunityChannel, CommunityChannelGroup, CommunityChannelModel } from "@/lib/community/types";
import { CommunityChannelList } from "./channel-list";
import { CommunityChat } from "./community-chat";
import { Icon } from "@/components/ui/icon";
import styles from "@/app/(student)/community-preview/preview.module.css";

type ChannelSummary = Pick<CommunityChannel, "latestBody" | "latestAuthor" | "latestAt" | "latestSequence" | "unreadCount" | "canWrite"> & { key: string };

type ReadyChat = Extract<CommunityChannelModel, { mode: "ready" }>;
type ChatResult = { state: "ready"; model: ReadyChat } | { state: "denied" | "error" };

export function PreviewChatList({ groups, canModerate }: { groups: CommunityChannelGroup[]; canModerate: boolean }) {
  const selected = useSearchParams().get("channel");
  const [summaries, setSummaries] = useState<ChannelSummary[] | null>(null);
  const channels = useMemo(() => groups.flatMap((group) => group.channels), [groups]);
  const [chats, setChats] = useState<Record<string, ChatResult>>({});
  const requests = useRef(new Map<string, Promise<ChatResult>>());
  const warmOrder = useMemo(() => [...channels]
    .sort((left, right) => (right.latestAt ?? "").localeCompare(left.latestAt ?? ""))
    .slice(0, 3).map((channel) => channel.slug), [channels]);

  const load = useCallback((slug: string) => {
    const pending = requests.current.get(slug);
    if (pending) return pending;
    const request = fetch(`/api/v1/community/channels/${encodeURIComponent(slug)}/preview`, { cache: "no-store" })
      .then(async (response): Promise<ChatResult> => {
        if (response.status === 401 || response.status === 403 || response.status === 404) return { state: "denied" };
        if (!response.ok) return { state: "error" };
        return { state: "ready", model: await response.json() as ReadyChat };
      })
      .catch((): ChatResult => ({ state: "error" }))
      .then((result) => {
        setChats((current) => result.state === "error" && current[slug]?.state === "ready" ? current : { ...current, [slug]: result });
        return result;
      })
      .finally(() => requests.current.delete(slug));
    requests.current.set(slug, request);
    return request;
  }, []);

  const opened = channels.some((channel) => channel.slug === selected) ? selected : null;
  const hasChat = opened ? Boolean(chats[opened]) : false;

  useEffect(() => {
    if (opened && !hasChat) void load(opened);
  }, [hasChat, load, opened]);

  useEffect(() => {
    let stopped = false;
    const timer = setTimeout(() => {
      void (async () => {
        for (const slug of warmOrder) {
          if (stopped || document.visibilityState !== "visible" || requests.current.size > 0) return;
          await load(slug);
        }
      })();
    }, 650);
    return () => { stopped = true; clearTimeout(timer); };
  }, [load, warmOrder]);

  function openChat(slug: string) {
    if (slug === selected) return;
    if (!chats[slug]) void load(slug);
    window.history.pushState(null, "", `/community-preview?channel=${encodeURIComponent(slug)}`);
  }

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

  const active = items.flatMap((group) => group.channels).find((channel) => channel.slug === selected);
  const chat = active ? chats[active.slug] : undefined;

  return (
    <div className={styles.workspace}>
      <aside className={styles.sidebar} aria-label="Chats">
        <header className="phase10-chat-sidebar-head">
          <h1>Chats</h1>
          {canModerate && <Link href="/admin/community/moderation">Moderation</Link>}
        </header>
        {items.length ? <CommunityChannelList groups={items} activeSlug={selected} inPreview onOpen={openChat}
          onWarm={(slug) => { if (!chats[slug]) void load(slug); }} /> : <p>No chats available.</p>}
      </aside>
      {active && chat?.state === "ready" ? (
        <div className={styles.conversation}>
          <CommunityChat key={active.id} model={chat.model} inPreview />
        </div>
      ) : active && chat?.state !== "denied" ? (
        <section className={`${styles.conversation} ${styles.pendingChat}`} aria-label={`${active.title} chat`}>
          <header className="phase10-chat-header">
            <div>
              <Link href="/community-preview" className="phase10-mobile-back" aria-label="Back to channels" onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                window.history.pushState(null, "", "/community-preview");
              }}>‹</Link>
              <h1>{active.title}</h1>
            </div>
          </header>
          {chat?.state === "error" ? (
            <div className={styles.emptyPane}>
              <button type="button" className="ui-button ui-button--secondary" onClick={() => void load(active.slug)}>Retry loading messages</button>
            </div>
          ) : (
            <div className={styles.chatSkeleton} role="status" aria-label="Loading messages">
              <div aria-hidden="true"><span /><span /><span /><span /></div>
            </div>
          )}
        </section>
      ) : (
        <section className={styles.emptyPane} aria-labelledby="community-preview-empty-title">
          <span className={styles.emptyIcon} aria-hidden="true"><Icon name="community" size={32} /></span>
          <h2 id="community-preview-empty-title">{selected ? "Chat unavailable" : "CA Progress Community"}</h2>
          <p>{selected ? "Choose another chat from the list." : "Select a chat to start."}</p>
        </section>
      )}
    </div>
  );
}
