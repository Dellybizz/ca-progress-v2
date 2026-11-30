"use client";

type CommunityRealtimeSubscription = {
  channelId: string;
  channelSlug?: string;
  userId?: string;
  userLabel?: string;
  passive?: boolean;
  onDataChanged: () => void;
  onPinnedChanged: () => void;
  onPresenceChanged?: (payload: unknown) => void;
  onTypingChanged?: (payload: unknown) => void;
  onConnectionChanged?: (state: CommunityConnectionState) => void;
  onEvent?: (event: import("./realtime-events").CommunityRealtimeEvent) => void;
};

export type CommunityConnectionState = "connecting" | "connected" | "fallback" | "offline";

type CommunityRealtimeHandle = (() => void) & {
  send: (event: Record<string, unknown>) => void;
};

const DATA_REFRESH_MS = 2500;
const PIN_REFRESH_MS = 10000;
const MAX_RECONNECT_MS = 10000;

function realtimeUrl(channelSlug: string) {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/api/community/channels/${encodeURIComponent(channelSlug)}/realtime`;
}

/**
 * The Durable Object coordinates ephemeral channel state only. D1 remains the
 * authority for messages, moderation, reactions, read state and access rules.
 * Polling is retained only as a bounded fallback when a socket cannot connect.
 */
export function subscribeToCommunityRealtime(input: CommunityRealtimeSubscription): CommunityRealtimeHandle {
  const noop = (() => undefined) as CommunityRealtimeHandle;
  noop.send = () => undefined;
  if (!input.channelId || !input.channelSlug || typeof window === "undefined" || typeof WebSocket === "undefined") return noop;
  const SocketCtor = globalThis.WebSocket;

  const presenceId = input.userId || `guest:${crypto.randomUUID()}`;
  let socket: WebSocket | null = null;
  let closed = false;
  let reconnectTimer: number | null = null;
  let reconnectMs = 500;
  let fallbackDataTimer: number | null = null;
  let fallbackPinTimer: number | null = null;

  const refreshData = () => {
    if (document.visibilityState === "visible") input.onDataChanged();
  };
  const refreshPins = () => {
    if (document.visibilityState === "visible") input.onPinnedChanged();
  };
  const startFallback = () => {
    input.onConnectionChanged?.(navigator.onLine ? "fallback" : "offline");
    if (input.passive) return;
    if (fallbackDataTimer === null) fallbackDataTimer = window.setInterval(refreshData, DATA_REFRESH_MS);
    if (fallbackPinTimer === null) fallbackPinTimer = window.setInterval(refreshPins, PIN_REFRESH_MS);
  };
  const stopFallback = () => {
    if (fallbackDataTimer !== null) window.clearInterval(fallbackDataTimer);
    if (fallbackPinTimer !== null) window.clearInterval(fallbackPinTimer);
    fallbackDataTimer = null;
    fallbackPinTimer = null;
  };
  const onVisibility = () => {
    if (document.visibilityState !== "visible") return;
    input.onDataChanged();
    input.onPinnedChanged();
  };
  const connect = () => {
    if (closed) return;
    if (!navigator.onLine) { startFallback(); return; }
    input.onConnectionChanged?.("connecting");
    try { socket = new SocketCtor(realtimeUrl(input.channelSlug!)); } catch { startFallback(); return; }
    socket.addEventListener("open", () => {
      reconnectMs = 500;
      stopFallback();
      input.onConnectionChanged?.("connected");
      if (!input.passive) socket?.send(JSON.stringify({ type: "presence", userId: presenceId, state: "online", label: input.userLabel }));
    });
    socket.addEventListener("message", async (event) => {
      if (typeof event.data !== "string") return;
      try {
        const payload = JSON.parse(event.data) as { type?: string; reason?: string };
        const typed = (await import("./realtime-events")).parseCommunityRealtimeEvent(payload);
        if (typed) input.onEvent?.(typed);
        if (payload.type === "refresh") {
          if (payload.reason === "pin" || payload.reason === "moderation") input.onPinnedChanged();
          input.onDataChanged();
        } else if (payload.type === "ready") {
          if (!input.passive) socket?.send(JSON.stringify({ type: "presence", userId: presenceId, state: "online", label: input.userLabel }));
        } else if (payload.type === "presence" || payload.type === "presence.changed") input.onPresenceChanged?.(payload);
        else if (payload.type === "typing" || payload.type === "typing.changed") input.onTypingChanged?.(payload);
      } catch { /* malformed ephemeral events are ignored */ }
    });
    socket.addEventListener("close", () => {
      socket = null;
      if (closed) return;
      startFallback();
      reconnectTimer = window.setTimeout(connect, reconnectMs);
      reconnectMs = Math.min(MAX_RECONNECT_MS, reconnectMs * 2);
    });
    socket.addEventListener("error", () => socket?.close());
  };
  connect();
  document.addEventListener("visibilitychange", onVisibility);
  const onOnline = () => { if (!socket && !closed) connect(); };
  const onOffline = () => { input.onConnectionChanged?.("offline"); socket?.close(); };
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);

  const handle = (() => {
    closed = true;
    if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
    stopFallback();
    document.removeEventListener("visibilitychange", onVisibility);
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    if (!input.passive && socket?.readyState === 1) socket.send(JSON.stringify({ type: "presence", userId: presenceId, state: "offline" }));
    socket?.close();
    socket = null;
  }) as CommunityRealtimeHandle;
  handle.send = (event) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
  };
  return handle;
}
