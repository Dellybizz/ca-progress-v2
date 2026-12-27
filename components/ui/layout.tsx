import type { HTMLAttributes } from "react";

/** Native intrinsic grid, with no duplicate responsive trees or JS resize listeners. */
export function AdaptiveGrid({ layout = "cards", className = "", ...props }: HTMLAttributes<HTMLDivElement> & { layout?: "cards" | "metrics" }) {
  return <div {...props} data-slot="adaptive-grid" data-layout={layout} className={`ui-layout-grid ${className}`}/>;
}

/** Adapted from shadcn/ui FieldGroup and responsive Field orientation (MIT). */
export function ResponsiveFieldGroup({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} data-slot="field-group" className={`ca:@container/field-group ca:min-w-0 ${className}`}/>;
}
export function ResponsiveField({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div {...props} data-slot="field" data-orientation="responsive" className={`ui-layout-field ca:flex ca:min-w-0 ca:flex-col ca:gap-2 ca:@layout-row/field-group:flex-row ca:@layout-row/field-group:items-center ${className}`}/>;
}
