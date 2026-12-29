"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import * as TabsPrimitive from "@radix-ui/react-tabs";

import { LayoutIndicator, LayoutMotionGroup, LayoutScrollRegion } from "./layout-motion";
import { useInteractionMotion } from "../../lib/design/interaction-motion";

function TabTrigger(props: Omit<ComponentProps<typeof TabsPrimitive.Trigger>, "ref">) {
  const interactionRef = useInteractionMotion<HTMLButtonElement>();
  return <TabsPrimitive.Trigger {...props} ref={interactionRef} data-slot="tabs-trigger" />;
}

export type TabItem = { value: string; label: string; content: ReactNode };

export function Tabs({ items, defaultValue, value, onValueChange, ariaLabel = "Tabs" }: { items: TabItem[]; defaultValue?: string; value?: string; onValueChange?: (value: string) => void; ariaLabel?: string }) {
  const [selected, setSelected] = useState(defaultValue || items[0]?.value || "");
  const current = value ?? selected;
  const active = items.some(item => item.value === current) ? current : items[0]?.value || "";
  const change = (next: string) => {
    if (value === undefined) setSelected(next);
    onValueChange?.(next);
  };
  return (
    <TabsPrimitive.Root data-slot="tabs" className="ui-tabs" value={active} onValueChange={change}>
      <LayoutMotionGroup>
        <TabsPrimitive.List asChild data-slot="tabs-list" className="ui-tabs__list" aria-label={ariaLabel}>
          <LayoutScrollRegion>
            {items.map(item => <TabTrigger key={item.value} value={item.value} onClick={() => { if (value === undefined) setSelected(item.value); }}>
              {item.label}
              {active === item.value && <LayoutIndicator className="ui-tabs__indicator" />}
            </TabTrigger>)}
          </LayoutScrollRegion>
        </TabsPrimitive.List>
      </LayoutMotionGroup>
      {items.map(item => <TabsPrimitive.Content data-slot="tabs-content" key={item.value} value={item.value} forceMount hidden={active !== item.value} className="ui-tabs__panel">{item.content}</TabsPrimitive.Content>)}
    </TabsPrimitive.Root>
  );
}
