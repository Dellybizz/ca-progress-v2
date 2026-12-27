"use client";

import { useState } from "react";
import { arraySwap } from "@dnd-kit/sortable";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";

export function SortableExample() {
  const [items, setItems] = useState(["Accounting", "Law", "Tax"]);
  const move = (source: string, target: string) => setItems(current => {
    const from = current.indexOf(source), to = current.indexOf(target);
    return from < 0 || to < 0 ? current : arraySwap(current, from, to);
  });
  return <Card>
    <CardHeader title="Reorder sample topics" description="Drag a handle, hold it on touch, or press Space, an arrow key, then Space. Escape cancels. Move up and down also work without dragging."/>
    <CardBody>
      <SortableGroup ids={items} onMove={move}>
        <div role="list" aria-label="Sample topics">
          {items.map((item, index) => <SortableRow key={item} id={item} label={"Reorder " + item}>
            {handle => <div role="listitem" className="ca:flex ca:flex-wrap ca:items-center ca:gap-3 ca:p-3">{handle}<span data-topic-label>{item}</span><Button variant="secondary" size="sm" disabled={index===0} aria-label={"Move "+item+" up"} onClick={()=>move(item,items[index-1])}>Up</Button><Button variant="secondary" size="sm" disabled={index===items.length-1} aria-label={"Move "+item+" down"} onClick={()=>move(item,items[index+1])}>Down</Button></div>}
          </SortableRow>)}
        </div>
      </SortableGroup>
    </CardBody>
  </Card>;
}
