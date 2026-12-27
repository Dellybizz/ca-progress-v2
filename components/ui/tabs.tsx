"use client";

import { useState, type ReactNode } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

export type TabItem = { value: string; label: string; content: ReactNode };

export function Tabs({ items, defaultValue, ariaLabel = "Tabs" }: { items: TabItem[]; defaultValue?: string; ariaLabel?: string }) {
  const [selected, setSelected] = useState(defaultValue || items[0]?.value || "");
  const active = items.some(item => item.value === selected) ? selected : items[0]?.value || "";
  return (
    <TabsPrimitive.Root data-slot="tabs" className="ui-tabs" value={active} onValueChange={setSelected}>
      <TabsPrimitive.List data-slot="tabs-list" className="ui-tabs__list" aria-label={ariaLabel}>
        {items.map(item => <TabsPrimitive.Trigger data-slot="tabs-trigger" key={item.value} value={item.value} onClick={() => setSelected(item.value)}>{item.label}</TabsPrimitive.Trigger>)}
      </TabsPrimitive.List>
      {items.map(item => <TabsPrimitive.Content data-slot="tabs-content" key={item.value} value={item.value} forceMount hidden={active !== item.value} className="ui-tabs__panel">{item.content}</TabsPrimitive.Content>)}
    </TabsPrimitive.Root>
  );
}
