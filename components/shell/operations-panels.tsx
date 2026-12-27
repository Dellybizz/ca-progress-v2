"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { useDefaultLayout } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { viewportAtLeast } from "@/lib/design/responsive";

const panels = ["operations-sidebar", "operations-content"];
const desktopQuery = viewportAtLeast("desktop");
function subscribe(callback: () => void) {
  const media = window.matchMedia(desktopQuery);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const isDesktop = () => window.matchMedia(desktopQuery).matches;
const serverSnapshot = () => false;
const storage = {
  getItem(key: string) { try { return window.localStorage.getItem(key); } catch { return null; } },
  setItem(key: string, value: string) { try { window.localStorage.setItem(key, value); } catch {} },
};
const visibleOverflow = { overflow: "visible" } as const;

export function OperationsPanels({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const desktop = useSyncExternalStore(subscribe, isDesktop, serverSnapshot);
  const { defaultLayout, onLayoutChanged } = useDefaultLayout({
    id: "ca-progress:operations-layout",
    panelIds: panels,
    storage,
    onlySaveAfterUserInteractions: true,
  });
  return <ResizablePanelGroup
    className="operations-panels"
    orientation="horizontal"
    disabled={!desktop}
    defaultLayout={defaultLayout}
    onLayoutChanged={onLayoutChanged}
    style={visibleOverflow}
  >
    <ResizablePanel id={panels[0]} data-operations-sidebar defaultSize="248px" minSize="220px" maxSize="360px"
      groupResizeBehavior="preserve-pixel-size" style={visibleOverflow}>
      {sidebar}
    </ResizablePanel>
    <ResizableHandle data-operations-separator disabled={!desktop} aria-label="Resize operations sidebar"/>
    <ResizablePanel id={panels[1]} minSize="480px" style={visibleOverflow}>{children}</ResizablePanel>
  </ResizablePanelGroup>;
}
