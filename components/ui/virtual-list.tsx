"use client";

import { defaultRangeExtractor, useVirtualizer } from "@tanstack/react-virtual";
import { useCallback, useRef, useState, type ReactNode } from "react";
import { Button } from "./button";
import styles from "./virtual-list.module.css";

const minimumRows = 40;
const initialRect = { width: 0, height: 480 };

type VirtualListProps<T> = {
  items: readonly T[];
  itemKey: (item: T) => string;
  renderItem: (item: T) => ReactNode;
  label: string;
  className?: string;
};

export function VirtualList<T>({ items, itemKey, renderItem, label, className }: VirtualListProps<T>) {
  if (items.length < minimumRows) {
    return <ul role="list" aria-label={label} className={className}>{items.map(item =>
      <li key={itemKey(item)}>{renderItem(item)}</li>
    )}</ul>;
  }
  return <LargeList items={items} itemKey={itemKey} renderItem={renderItem} label={label} className={className}/>;
}

function LargeList<T>({ items, itemKey, renderItem, label, className }: VirtualListProps<T>) {
  const scroll = useRef<HTMLDivElement>(null);
  const [fullList, setFullList] = useState(false);
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const focusedIndex = focusedKey === null ? -1 : items.findIndex(item => itemKey(item) === focusedKey);
  const getItemKey = useCallback((index: number) => itemKey(items[index]), [itemKey, items]);
  const rangeExtractor = useCallback((range: Parameters<typeof defaultRangeExtractor>[0]) => {
    const visible = defaultRangeExtractor(range);
    if (focusedIndex < 0) return visible;
    // Keep the focused row and its Tab neighbours mounted when the viewport moves.
    const neighbours = [focusedIndex - 1, focusedIndex, focusedIndex + 1].filter(index => index >= 0 && index < range.count);
    return [...new Set([...visible, ...neighbours])].sort((a, b) => a - b);
  }, [focusedIndex]);

  // eslint-disable-next-line react-hooks/incompatible-library -- Read TanStack's mutable scroll and measurement state directly during render.
  const virtualizer = useVirtualizer({
    count: items.length,
    enabled: !fullList,
    getScrollElement: () => scroll.current,
    getItemKey,
    estimateSize: () => 64,
    overscan: 5,
    initialRect,
    rangeExtractor,
  });

  return <>
    <div className={styles.controls}>
      <span>{items.length} items</span>
      <Button size="sm" variant="secondary" onClick={() => setFullList(value => !value)}>
        {fullList ? "Return to windowed list" : "Show all items"}
      </Button>
    </div>
    <div ref={scroll} className={styles.viewport} role="region" aria-label={label + " scroll area"} tabIndex={0}
      data-virtualized={fullList ? undefined : "true"}
      onFocusCapture={event => {
        const row = (event.target as HTMLElement).closest<HTMLElement>("[data-virtual-key]");
        setFocusedKey(row?.dataset.virtualKey ?? null);
      }}
      onBlurCapture={event => { if (!event.currentTarget.contains(event.relatedTarget)) setFocusedKey(null); }}>
      <ul role="list" aria-label={label} className={[className, fullList ? null : styles.window].filter(Boolean).join(" ")}
        style={fullList ? undefined : { height: virtualizer.getTotalSize() }}>
        {fullList ? items.map(item =>
          <li key={itemKey(item)}>{renderItem(item)}</li>
        ) : virtualizer.getVirtualItems().map(row =>
          <li ref={virtualizer.measureElement} className={styles.row} key={row.key} data-index={row.index}
            data-virtual-key={String(row.key)} aria-posinset={row.index + 1} aria-setsize={items.length}
            style={{ transform: `translateY(${row.start}px)` }}>
            {renderItem(items[row.index])}
          </li>
        )}
      </ul>
    </div>
  </>;
}
