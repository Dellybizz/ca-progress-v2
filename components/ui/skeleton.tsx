import type { ReactNode } from "react";

/** One accessible loading region around the real layout's decorative placeholders. */
export function LoadingRegion({ label, children, className, staticMotion = false }: {
  label: string;
  children: ReactNode;
  className?: string;
  staticMotion?: boolean;
}) {
  return <>
    <span className="ca:sr-only" role="status" aria-atomic="true">{label}</span>
    <div className={className} data-slot="loading-state" data-static-loading={staticMotion||undefined} aria-busy="true">{children}</div>
  </>;
}

export function Skeleton({ width = "100%", height = "var(--size-16)", radius, className = "" }: {
  width?: string | number;
  height?: string | number;
  radius?: number;
  className?: string;
}) {
  return <span data-slot="skeleton" className={`ui-skeleton ${className}`} style={{ width, height, borderRadius: radius ?? "var(--radius-lg)" }} aria-hidden="true" />;
}
