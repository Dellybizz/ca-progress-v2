"use client";

import { useState } from "react";
import { arraySwap } from "@dnd-kit/sortable";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";

export function SortableExample() {
  const [items, setItems] = useState(["Accounting", "Law", "Tax"]);
  return <Card>
    <CardHeader title="Reorder sample topics" description="Drag a handle, hold it on touch, or press Space, an arrow key, then Space. Escape cancels."/>
    <CardBody>
      <SortableGroup ids={items} onMove={(source, target) => setItems(current => arraySwap(current, current.indexOf(source), current.indexOf(target)))}>
        <div role="list" aria-label="Sample topics">
          {items.map(item => <SortableRow key={item} id={item} label={"Reorder " + item}>
            {handle => <div role="listitem" className="ca:flex ca:items-center ca:gap-3 ca:p-3">{handle}<span>{item}</span></div>}
          </SortableRow>)}
        </div>
      </SortableGroup>
    </CardBody>
  </Card>;
}
