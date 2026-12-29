"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";

export function AdaptiveShellRuntime() {
  const [connection, setConnection] = useState<"online" | "offline" | "restored">("online");
  useEffect(() => {
    const root = document.documentElement;
    let restoreTimer = 0;
    const viewport = window.visualViewport;
    const display = window.matchMedia("(display-mode: standalone)");
    let frame: number | null = null;
    let previousHeight: number | undefined;
    let previousInset: number | undefined;
    let previousKeyboard: string | undefined;
    const setDisplay = () => { root.dataset.appDisplay = display.matches ? "standalone" : "browser"; };
    const setViewport = () => {
      frame = null;
      const windowHeight = window.innerHeight;
      const height = viewport?.height ?? windowHeight;
      const keyboardInset = Math.max(0, windowHeight - height - (viewport?.offsetTop ?? 0));
      const roundHeight = Math.round(height);
      const roundInset = Math.round(keyboardInset);
      const keyboard = keyboardInset > 120 ? "open" : "closed";
      if (roundHeight !== previousHeight) root.style.setProperty("--app-viewport-height", `${roundHeight}px`);
      if (roundInset !== previousInset) root.style.setProperty("--keyboard-inset", `${roundInset}px`);
      if (keyboard !== previousKeyboard) root.dataset.keyboard = keyboard;
      previousHeight = roundHeight;
      previousInset = roundInset;
      previousKeyboard = keyboard;
    };
    const scheduleViewport = () => {
      if (frame === null) frame = window.requestAnimationFrame(setViewport);
    };
    const offline = () => { root.dataset.connection = "offline"; setConnection("offline"); };
    const online = () => { root.dataset.connection = "online"; setConnection("restored"); window.clearTimeout(restoreTimer); restoreTimer = window.setTimeout(() => setConnection("online"), 2400); };
    if (!navigator.onLine) offline(); else root.dataset.connection = "online";
    setViewport();
    setDisplay();
    display.addEventListener("change", setDisplay);
    viewport?.addEventListener("resize", scheduleViewport);
    viewport?.addEventListener("scroll", scheduleViewport);
    window.addEventListener("resize", scheduleViewport);
    window.addEventListener("orientationchange", scheduleViewport);
    window.addEventListener("offline", offline);
    window.addEventListener("online", online);
    return () => {
      window.clearTimeout(restoreTimer);
      if (frame !== null) window.cancelAnimationFrame(frame);
      display.removeEventListener("change", setDisplay);
      viewport?.removeEventListener("resize", scheduleViewport);
      viewport?.removeEventListener("scroll", scheduleViewport);
      window.removeEventListener("resize", scheduleViewport);
      window.removeEventListener("orientationchange", scheduleViewport);
      window.removeEventListener("offline", offline);
      window.removeEventListener("online", online);
    };
  }, []);
  if (connection === "online") return null;
  return <div className={`shell-connection shell-connection--${connection}`} role="status" aria-live="polite"><Icon name={connection === "offline" ? "cloud-off" : "check"} size={15}/><span>{connection === "offline" ? "Offline — saved changes will sync when connected" : "Back online — synchronizing changes"}</span></div>;
}
