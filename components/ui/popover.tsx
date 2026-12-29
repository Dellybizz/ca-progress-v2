"use client";
import { createContext, useContext, useCallback, useEffect, useLayoutEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from "react";
import { AnimatePresence } from "motion/react";
import { useFloatingMotion } from "@/lib/design/floating-motion";
import { DismissableLayer } from "@radix-ui/react-dismissable-layer";
import { positionFloating } from "@/lib/design/floating";

const PopoverCloseContext = createContext<() => void>(() => {});

type PopoverTriggerProps = { controlsId: string; expanded: boolean };
type PopoverProps = {
  open: boolean; onClose: () => void; label: string;
  trigger: (props: PopoverTriggerProps) => ReactNode;
  children: ReactNode;
  role?: "dialog" | "menu";
  matchTriggerWidth?: boolean;
};

export function Popover({ open, onClose, label, trigger, children, role = "dialog", matchTriggerWidth = false }: PopoverProps) {
  const triggerRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  return <div className="ui-popover-root">
    <div ref={triggerRef}>{trigger({ controlsId: panelId, expanded: open })}</div>
    <AnimatePresence initial={false}>
      {open && <PopoverPanel key={panelId} {...{ triggerRef, panelId, label, onClose, role, matchTriggerWidth }}>{children}</PopoverPanel>}
    </AnimatePresence>
  </div>;
}

function PopoverPanel({ triggerRef, panelId, label, onClose, role, matchTriggerWidth, children }:
  Pick<PopoverProps, "label" | "onClose" | "children" | "role" | "matchTriggerWidth"> & {
    triggerRef: RefObject<HTMLDivElement | null>; panelId: string;
  }) {
  const { surface, present, state } = useFloatingMotion<HTMLElement>();
  const closeAndRestoreFocus = () => {
    triggerRef.current?.querySelector<HTMLElement>("button:not(:disabled),[href],[tabindex]:not([tabindex='-1'])")?.focus({ preventScroll: true });
    onClose();
  };
  useLayoutEffect(() => {
    if (triggerRef.current && surface.current) return positionFloating(triggerRef.current, surface.current, matchTriggerWidth ? "bottom-start" : "bottom-end", matchTriggerWidth);
  }, [triggerRef, surface, matchTriggerWidth]);

  return <section ref={surface} id={panelId} className="ui-popover ui-floating-motion" data-state={state} data-trigger-width={matchTriggerWidth || undefined}
    style={{ overflow: "auto" }} role={present ? role : undefined} aria-label={label} aria-hidden={!present || undefined} inert={!present}>
    {present ? <DismissableLayer asChild
      onEscapeKeyDown={event => { event.preventDefault(); closeAndRestoreFocus(); }}
      onInteractOutside={event => {
        if (event.target instanceof Node && (triggerRef.current?.contains(event.target) || surface.current?.contains(event.target))) event.preventDefault();
      }} onDismiss={onClose}>
      <div className="ca:contents"><PopoverCloseContext.Provider value={closeAndRestoreFocus}>{children}</PopoverCloseContext.Provider></div>
    </DismissableLayer> : children}
  </section>;
}

export type MenuItem = { id: string; label: string; disabled?: boolean; checked?: boolean; onSelect: () => void };
export function Menu({ label, trigger, items, matchTriggerWidth }: { label: string; trigger: (props: { open: boolean; toggle: () => void; controlsId: string; onKeyDown: (event: ReactKeyboardEvent<HTMLElement>) => void }) => ReactNode; items: readonly MenuItem[]; matchTriggerWidth?: boolean }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const initial = useRef<"first" | "last">("first");
  const enabledItems = useCallback(() => Array.from(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled),[role="menuitemradio"]:not(:disabled)') ?? []), []);
  useEffect(() => {
    if (!open) return;
    const controls = enabledItems();
    (controls.find(control => control.getAttribute("aria-checked") === "true") ?? (initial.current === "last" ? controls.at(-1) : controls[0]))?.focus();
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
  return <Popover open={open} onClose={close} label={label} role="menu" matchTriggerWidth={matchTriggerWidth} trigger={({ controlsId }) => trigger({ open, controlsId, toggle: () => { initial.current = "first"; setOpen(value => !value); },
    onKeyDown: event => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      if (open) { (event.key === "ArrowUp" ? enabledItems().at(-1) : enabledItems()[0])?.focus(); return; }
      initial.current = event.key === "ArrowUp" ? "last" : "first";
      setOpen(true);
    } })}>
    <MenuContent menuRef={menuRef} items={items} onKeyDown={onKeyDown}/>
  </Popover>;
}

function MenuContent({ menuRef, items, onKeyDown }: {
  menuRef: RefObject<HTMLDivElement | null>;
  items: readonly MenuItem[];
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void;
}) {
  const closeAndRestoreFocus = useContext(PopoverCloseContext);
  return <div className="ui-menu" ref={menuRef} onKeyDown={event => {
    if (event.key === "Tab" && event.shiftKey) { event.preventDefault(); closeAndRestoreFocus(); return; }
    onKeyDown(event);
  }}>
    {items.map(item => <button type="button" role={item.checked === undefined ? "menuitem" : "menuitemradio"} aria-checked={item.checked} tabIndex={-1} key={item.id} disabled={item.disabled} onClick={() => { closeAndRestoreFocus(); item.onSelect(); }}>{item.label}</button>)}
  </div>;
}
