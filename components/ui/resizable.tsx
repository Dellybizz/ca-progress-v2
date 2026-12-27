"use client";

import * as Primitive from "react-resizable-panels";
import styles from "./resizable.module.css";

export function ResizablePanelGroup({ className, ...props }: Primitive.GroupProps) {
  return <Primitive.Group data-slot="resizable-panel-group" className={[styles.group, className].filter(Boolean).join(" ")} {...props}/>;
}

export function ResizablePanel(props: Primitive.PanelProps) {
  return <Primitive.Panel data-slot="resizable-panel" {...props}/>;
}

export function ResizableHandle({ className, ...props }: Primitive.SeparatorProps) {
  return <Primitive.Separator data-slot="resizable-handle" className={[styles.handle, className].filter(Boolean).join(" ")} {...props}/>;
}
