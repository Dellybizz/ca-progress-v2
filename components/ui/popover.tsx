"use client";
import { useCallback, useEffect, useLayoutEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";

import { positionFloating } from "@/lib/design/floating";

type PopoverTriggerProps = { controlsId: string; expanded: boolean };
export function Popover({ open, onClose, label, trigger, children }: { open: boolean; onClose: () => void; label: string; trigger: (props: PopoverTriggerProps) => ReactNode; children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const panel = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (open && triggerRef.current && panel.current) return positionFloating(triggerRef.current, panel.current, "bottom-end");
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const triggerNode = triggerRef.current;
    const onPointer = (event: PointerEvent) => { if (!rootRef.current?.contains(event.target as Node)) onClose(); };
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); onClose(); } };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
      triggerNode?.querySelector<HTMLElement>("button,[href],[tabindex]")?.focus();
    };
  }, [open, onClose]);
  return <div className="ui-popover-root" ref={rootRef}>
    <div ref={triggerRef}>{trigger({ controlsId: panelId, expanded: open })}</div>
    {open ? <section ref={panel} id={panelId} className="ui-popover" style={{ opacity: 0, overflow: "auto" }} role="dialog" aria-label={label}>{children}</section> : null}
  </div>;
}

export type MenuItem = { id: string; label: string; disabled?: boolean; onSelect: () => void };
export function Menu({ label, trigger, items }: { label: string; trigger: (props: { open: boolean; toggle: () => void; controlsId: string; onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void }) => ReactNode; items: readonly MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const initial = useRef<"first" | "last">("first");
  const enabledItems = useCallback(() => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? []), []);
  useEffect(() => {
    if (!open) return;
    const controls = enabledItems();
    (initial.current === "last" ? controls.at(-1) : controls[0])?.focus();
  }, [enabledItems, open]);
  const close = useCallback(() => setOpen(false), []);
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const controls = enabledItems();
    const current = controls.indexOf(document.activeElement as HTMLButtonElement);
    const next = event.key === "ArrowDown" ? (current + 1) % controls.length : event.key === "ArrowUp" ? (current - 1 + controls.length) % controls.length : event.key === "Home" ? 0 : event.key === "End" ? controls.length - 1 : -1;
    if (next >= 0 && controls.length) { event.preventDefault(); controls[next].focus(); return; }
    if (event.key.length !== 1 || event.ctrlKey || event.altKey || event.metaKey) return;
    const ordered = [...controls.slice(current + 1), ...controls.slice(0, current + 1)];
    const match = ordered.find(button => button.textContent?.trim().toLowerCase().startsWith(event.key.toLowerCase()));
    if (match) { event.preventDefault(); match.focus(); }
  };
  return <Popover open={open} onClose={close} label={label} trigger={({ controlsId }) => trigger({ open, controlsId, toggle: () => { initial.current = "first"; setOpen(value => !value); },
    onKeyDown: event => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      if (open) { (event.key === "ArrowUp" ? enabledItems().at(-1) : enabledItems()[0])?.focus(); return; }
      initial.current = event.key === "ArrowUp" ? "last" : "first";
      setOpen(true);
    } })}>
    <div className="ui-menu" role="menu" aria-label={label} ref={menuRef} onKeyDown={onKeyDown}>
      {items.map(item => <button type="button" role="menuitem" tabIndex={-1} key={item.id} disabled={item.disabled} onClick={() => { item.onSelect(); close(); }}>{item.label}</button>)}
    </div>
  </Popover>;
}
