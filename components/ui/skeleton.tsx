import type { ReactNode } from "react";

/** One accessible loading region around the real layout's decorative placeholders. */
export function LoadingRegion({ label, children, className, as: Element = "div" }: {
  label: string;
  children: ReactNode;
  className?: string;
  as?: "div" | "main";
}) {
  if (Element === "main") {
    return <main className={className} data-slot="loading-state" aria-busy="true" aria-label={label}>
      <span className="ca:sr-only" role="status">{label}</span>{children}
    </main>;
  }
  return <div className={className} data-slot="loading-state" role="status" aria-busy="true" aria-label={label}>{children}</div>;
}

export function Skeleton({ width = "100%", height = "var(--size-16)", radius, className = "" }: {
  width?: string | number;
  height?: string | number;
  radius?: number;
  className?: string;
}) {
  return <span data-slot="skeleton" className={`ui-skeleton ${className}`} style={{ width, height, borderRadius: radius ?? "var(--radius-lg)" }} aria-hidden="true" />;
}
