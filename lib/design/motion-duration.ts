/** Read a visual duration in milliseconds for native animation or its completion fallback. */
export function motionDuration(element: HTMLElement, role: "feedback" | "base" | "emphasis") {
  const token = element.ownerDocument.defaultView?.getComputedStyle(element).getPropertyValue(`--motion-${role}`);
  const value = Number.parseFloat(token ?? "");
  return Number.isFinite(value) ? Math.max(0, value) : 0;
}
