import { isViewerRoute } from "@/lib/resources/preview-navigation";
import { isFullSizeWorkspace } from "./workspace-presentation";
import { nextDockIndicator, type DockIndicator } from "./dock-motion";

/** The owner-approved study collections switch without decorative navigation motion. */
export function usesImmediateNavigation(pathname: string) {
  return /^\/(?:resources(?:-preview)?|progress(?:-preview)?|planner)(?:\/|$)/.test(pathname);
}

export type DockPresentation = DockIndicator & {path:string;instant:boolean};

export function nextDockPresentation(previous: DockPresentation, requested: number, path: string): DockPresentation {
  const instant = usesImmediateNavigation(previous.path) || usesImmediateNavigation(path);
  const next = nextDockIndicator(previous, requested);
  return {...next, path, instant, slide:next.slide&&!instant};
}

export function pageMotionAllowed(pathname: string, search: Pick<URLSearchParams, "get">) {
  return !isFullSizeWorkspace(pathname, search.get("attempt"))
    && !isViewerRoute(pathname)
    && !usesImmediateNavigation(pathname)
    && !/^\/(?:notes-2|resource-preview|viewers|login|logout|auth|onboarding|account\/setup)(?:\/|$)/.test(pathname);
}

export function pageMotionArea(pathname: string) {
  return pathname === "/admin" || pathname.startsWith("/admin/") ? "admin" : "student";
}
