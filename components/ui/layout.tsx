import type { HTMLAttributes } from "react";

/** Mantine SimpleGrid auto-fit/auto-fill using the existing intrinsic token-driven tracks. */
export function AdaptiveGrid({ layout = "cards", flow = "fit", density = "normal", equalRows = false, className = "", ...props }: HTMLAttributes<HTMLDivElement> & { layout?: "cards" | "metrics"; flow?: "fit" | "fill"; density?: "normal" | "compact"; equalRows?: boolean }) {
  return <div {...props} data-slot="adaptive-grid" data-layout={layout} data-auto-cols={flow === "fill" ? "auto-fill" : "auto-fit"} data-density={density} data-equal-rows={equalRows || undefined} className={`ui-layout-grid ${className}`}/>;
}

/** Adapted from shadcn/ui FieldGroup and responsive Field orientation (MIT). */
export function ResponsiveFieldGroup({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} data-slot="field-group" className={`ca:@container/field-group ca:min-w-0 ${className}`}/>;
}
export function ResponsiveField({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} data-slot="field" data-orientation="responsive" className={`ui-layout-field ca:flex ca:min-w-0 ca:flex-col ca:gap-2 ca:@layout-row/field-group:flex-row ca:@layout-row/field-group:items-center ${className}`}/>;
}
