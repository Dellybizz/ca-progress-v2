"use client";

import {
  closestCenter, DndContext, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors,
} from "@dnd-kit/core";
import {
  SortableContext, sortableKeyboardCoordinates, useSortable, rectSwappingStrategy,
} from "@dnd-kit/sortable";
import type { Active, Over } from "@dnd-kit/core";
import type { ReactNode } from "react";

function labelOf(item: Active | Over) {
  return typeof item.data.current?.label === "string" ? item.data.current.label : "item";
}

export function SortableGroup({ ids, onMove, children }: {
  ids: string[];
  onMove: (source: string, target: string) => void;
  children: ReactNode;
}) {
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return <DndContext sensors={sensors} collisionDetection={closestCenter}
    accessibility={{ announcements: {
      onDragStart: ({ active }) => labelOf(active) + " picked up.",
      onDragOver: ({ active, over }) => over && active.id !== over.id ? labelOf(active) + " over " + labelOf(over) + "." : undefined,
      onDragEnd: ({ active, over }) => over && active.id !== over.id ? labelOf(active) + " moved to " + labelOf(over) + "." : "Order unchanged.",
      onDragCancel: () => "Reorder cancelled.",
    }}}
    onDragEnd={({ active, over }) => {
      if (!over || active.id === over.id) return;
      const source = String(active.id), target = String(over.id);
      if (ids.includes(source) && ids.includes(target)) onMove(source, target);
    }}>
    <SortableContext items={ids} strategy={rectSwappingStrategy}>{children}</SortableContext>
  </DndContext>;
}

export function SortableRow({ id, label, children }: {
  id: string;
  label: string;
  children: (handle: ReactNode) => ReactNode;
}) {
  const { setNodeRef, setActivatorNodeRef, transform, transition, isDragging, attributes, listeners } = useSortable({ id, data: { label } });
  return <div ref={setNodeRef} style={{
    transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined,
    transition: transition,
    position: isDragging ? "relative" : undefined,
    zIndex: isDragging ? 1 : undefined,
  }}>
    {children(<button ref={setActivatorNodeRef} type="button" {...attributes} {...listeners}
      aria-label={label} title={label} className="ca:cursor-grab ca:touch-none"><span aria-hidden="true">⠿</span></button>)}
  </div>;
}
