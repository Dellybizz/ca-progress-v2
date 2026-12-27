"use client";

import * as RovingFocus from "@radix-ui/react-roving-focus";
import type { ReactElement, ReactNode } from "react";

export function ActionGroup({ label, className, orientation = "horizontal", children }: {
  label: string;
  className?: string;
  orientation?: "horizontal" | "vertical";
  children: ReactNode;
}) {
  return <RovingFocus.Root asChild orientation={orientation} loop>
    <div role="group" aria-label={label} className={className}>{children}</div>
  </RovingFocus.Root>;
}

export function ActionGroupItem({ active, disabled, children }: {
  active?: boolean;
  disabled?: boolean;
  children: ReactElement;
}) {
  return <RovingFocus.Item asChild active={active} focusable={!disabled}>{children}</RovingFocus.Item>;
}
