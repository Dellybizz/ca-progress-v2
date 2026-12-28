"use client";

import type { ComponentProps } from "react";
import { useInteractionMotion } from "../../lib/design/interaction-motion";
import { useComposedRefs } from "@radix-ui/react-compose-refs";
import { Slot } from "@radix-ui/react-slot";
import { buttonVariants, type ButtonVariant, type ButtonSize } from "../../lib/design/component-variants";

export { buttonVariants };
export type { ButtonVariant, ButtonSize };

export function Button({ variant = "primary", size = "md", isLoading = false, loadingLabel = "Working…", className, disabled, children, ref, asChild = false, onClickCapture, "aria-busy": ariaBusy, ...props }: ComponentProps<"button"> & { variant?: ButtonVariant; size?: ButtonSize; isLoading?: boolean; loadingLabel?: string; asChild?: boolean }) {
  const interactionRef = useInteractionMotion<HTMLButtonElement>();
  const buttonRef = useComposedRefs(ref, interactionRef);
  const blocked = Boolean(disabled || isLoading);
  const classes = buttonVariants({ variant, size, className });
  if (asChild) {
    return <Slot {...props} ref={buttonRef} data-slot="button" data-variant={variant} data-size={size} className={classes} aria-busy={isLoading || ariaBusy} aria-disabled={blocked || props["aria-disabled"]} tabIndex={blocked ? -1 : props.tabIndex} onClickCapture={(event) => {
      if (blocked) { event.preventDefault(); event.stopPropagation(); return; }
      onClickCapture?.(event as Parameters<NonNullable<typeof onClickCapture>>[0]);
    }}>{children}</Slot>;
  }
  return (
    <button {...props} ref={buttonRef} data-slot="button" data-variant={variant} data-size={size} className={classes} disabled={blocked} aria-busy={isLoading || ariaBusy} onClickCapture={onClickCapture}>
      {isLoading ? <span className="ui-button__spinner" aria-hidden="true" /> : null}
      <span>{isLoading ? loadingLabel : children}</span>
    </button>
  );
}
