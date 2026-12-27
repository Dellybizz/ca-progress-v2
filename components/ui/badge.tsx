import type { ComponentProps } from "react";
import { Slot } from "@radix-ui/react-slot";
import { badgeVariants, type BadgeTone } from "../../lib/design/component-variants";

export { badgeVariants };
export type { BadgeTone };

export function Badge({ tone = "neutral", className, asChild = false, ...props }: ComponentProps<"span"> & { tone?: BadgeTone; asChild?: boolean }) {
  const Comp = asChild ? Slot : "span";
  return <Comp {...props} data-slot="badge" data-variant={tone} className={badgeVariants({ tone, className })} />;
}
