// Derived from shadcn UI's registry Button and Badge (MIT).
// Stable CA class names deliberately keep Phase 1 tokens and Phase 2 layout authoritative.
import { cva, type VariantProps } from "class-variance-authority";
import { buttonClasses } from "./component-contract";
export type { ButtonVariant, ButtonSize } from "./component-contract";

export const buttonVariants = cva("ui-button", {
  variants: buttonClasses,
  defaultVariants: { variant: "primary", size: "md" },
});

export const badgeVariants = cva("ui-badge", {
  variants: {
    tone: {
      neutral: "ui-badge--neutral",
      brand: "ui-badge--brand",
      success: "ui-badge--success",
      warning: "ui-badge--warning",
      danger: "ui-badge--danger",
      info: "ui-badge--info",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;
