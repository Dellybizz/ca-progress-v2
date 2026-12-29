"use client";

import { useSyncExternalStore } from "react";
import { viewportAtLeast } from "./responsive";

const desktopViewport = () => window.matchMedia(viewportAtLeast("desktop"));
function subscribeDesktop(listener: () => void) {
  const media = desktopViewport();
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
const desktopSnapshot = () => desktopViewport().matches;
// Hydrate the collapsed rail first, then let its shared grid transition open it.
const serverSnapshot = () => false;

export function useFilterRailDesktop() {
  return useSyncExternalStore(subscribeDesktop, desktopSnapshot, serverSnapshot);
}

export function filterRailOpen(desktop: boolean, desktopOverride?: boolean, mobileOverride?: boolean) {
  return desktop ? desktopOverride ?? true : mobileOverride ?? false;
}
