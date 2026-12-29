import { isViewerRoute } from "@/lib/resources/preview-navigation";
import { isFullSizeWorkspace } from "./workspace-presentation";

/** The owner-approved study collections switch without decorative navigation motion. */
export function usesImmediateNavigation(pathname: string) {
  return /^\/(?:resources(?:-preview)?|progress(?:-preview)?|planner)(?:\/|$)/.test(pathname);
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
