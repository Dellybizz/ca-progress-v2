"use client";

import { useState, type KeyboardEvent } from "react";
import { collectionFocusIndex, collectionTabStop, extendSelectionFrom, toggleSelection, type SelectionState } from "@/lib/design/selection";
import { Button } from "./button";

export type SelectionItem = { id: string; label: string; disabled?: boolean };

/** A multi-select group of native buttons; selection and focus are separate. */
export function SelectionGroup({ label, items, selection, onSelectionChange }: {
  label: string;
  items: readonly SelectionItem[];
  selection: SelectionState;
  onSelectionChange: (next: SelectionState) => void;
}) {
  const [focused, setFocused] = useState<string | null>(null);
  const keys = items.filter(item => !item.disabled).map(item => item.id);
  const selected = selection.keys.filter(key => keys.includes(key));
  const tabStop = collectionTabStop(keys, focused, selected);
  const toggle = (key: string, range = false) => onSelectionChange(toggleSelection(selection, key, keys, range));
  function keyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.altKey || !event.currentTarget.contains(event.target as Node)) return;
    const target = event.target as HTMLElement;
    const key = target.dataset.selectionKey;
    if (!key || !keys.includes(key)) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
      event.preventDefault(); onSelectionChange({ keys: [...keys], anchor: key, rangeBase: keys.filter(id => id !== key) }); return;
    }
    if (event.key === "Escape" && selected.length) {
      event.preventDefault(); onSelectionChange({ keys: [], anchor: null, rangeBase: [] }); return;
    }
    const index = collectionFocusIndex({ key: event.key, index: keys.indexOf(key), length: keys.length, direction: getComputedStyle(target).direction === "rtl" ? "rtl" : "ltr" });
    if (index === null) return;
    const nextKey = keys[index];
    const next = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-selection-key]")).find(node => node.dataset.selectionKey === nextKey);
    if (!next) return;
    event.preventDefault();
    next.focus();
    if (event.shiftKey) {
      onSelectionChange(extendSelectionFrom(selection, key, nextKey, keys));
    }
  }
  return <div className="ca:grid ca:gap-2" role="group" data-slot="selection-group" aria-label={label} onKeyDown={keyboard}>
    {items.map(item => <Button key={item.id} type="button" data-selection-key={item.id} variant={selected.includes(item.id) ? "primary" : "secondary"} disabled={item.disabled} aria-pressed={selected.includes(item.id)} tabIndex={tabStop === item.id ? 0 : -1} onFocus={() => setFocused(item.id)} onClick={event => toggle(item.id, event.shiftKey)}>{item.label}</Button>)}
    <p role="status">{selected.length} selected</p>
  </div>;
}
