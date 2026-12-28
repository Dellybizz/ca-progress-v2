"use client";

import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { createPortal } from "react-dom";
import { DismissableLayer } from "@radix-ui/react-dismissable-layer";
import { positionFloating } from "@/lib/design/floating";
import { isHoverPointer, isKeyboardVisibleFocus, usePointerInput } from "@/lib/design/pointer-input";
import styles from "./tooltip.module.css";

export function Tooltip({ label, children }: { label: string; children: ReactElement<{ "aria-describedby"?: string }> }) {
  usePointerInput();
  const tooltipId = useId();
  const reference = useRef<HTMLSpanElement>(null);
  const content = useRef<HTMLSpanElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(leave.current), []);
  const startHover = () => { clearTimeout(leave.current); setDismissed(false); setHovered(true); };
  const endHover = () => { clearTimeout(leave.current); leave.current = setTimeout(() => setHovered(false), 120); };
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = !dismissed && (hovered || focused);
  useLayoutEffect(() => {
    if (open && reference.current && content.current) return positionFloating(reference.current, content.current, "top");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const anchor = reference.current;
    const view = anchor?.ownerDocument.defaultView;
    if (!anchor || !view) return;
    const dismissOnScroll = (event: Event) => {
      const target = event.target;
      if (target !== view && (!(target instanceof Node) || !target.contains(anchor))) return;
      clearTimeout(leave.current);
      setHovered(false);
      setDismissed(true);
    };
    view.addEventListener("scroll", dismissOnScroll, { capture: true, passive: true });
    return () => view.removeEventListener("scroll", dismissOnScroll, true);
  }, [open]);

  const describedBy = [children.props["aria-describedby"], open ? tooltipId : undefined].filter(Boolean).join(" ") || undefined;
  return <span ref={reference} className={styles.reference}
    onPointerDown={event => { if (event.pointerType === "touch") { clearTimeout(leave.current); setHovered(false); setFocused(false); setDismissed(true); } }}
    onPointerEnter={event => { if (isHoverPointer(event)) startHover(); }}
    onPointerLeave={event => { if (event.pointerType !== "touch") endHover(); }}
    onFocus={event => { if (isKeyboardVisibleFocus(event.target)) { setDismissed(false); setFocused(true); } }} onBlur={() => setFocused(false)}>
    {cloneElement(children, { "aria-describedby": describedBy })}
    {open && createPortal(<DismissableLayer asChild
      onEscapeKeyDown={event => { event.preventDefault(); setDismissed(true); }}
      onPointerDownOutside={event => event.preventDefault()}
      onFocusOutside={event => event.preventDefault()}><span id={tooltipId} ref={content} role="tooltip" className={styles.tooltip}
      onPointerEnter={event => { if (isHoverPointer(event)) startHover(); }} onPointerLeave={endHover}>{label}</span></DismissableLayer>, document.fullscreenElement ?? document.body)}
  </span>;
}
