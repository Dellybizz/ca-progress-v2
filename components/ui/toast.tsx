"use client";

import { useState } from "react";
import { Icon } from "./icon";
import { Alert } from "./status-state";

export type Notification = { id: string; title: string; description?: string; tone?: "neutral" | "success" | "danger" };
type ToastProps = Omit<Notification, "id"> & { onDismiss?: () => void };

export function Toast({ title, description, tone = "neutral", onDismiss }: ToastProps) {
  return <div className={`ui-toast ui-toast--${tone}`} data-slot="toast">
    <div className="ui-toast__icon"><Icon name={tone === "danger" ? "alert" : tone === "success" ? "check" : "sparkles"} size={17}/></div>
    <Alert tone={tone}><strong data-slot="alert-title">{title}</strong>{description ? <p data-slot="alert-description">{description}</p> : null}</Alert>
    {onDismiss ? <button type="button" className="ui-icon-button" aria-label="Dismiss notification" onClick={onDismiss}><Icon name="close" size={16}/></button> : null}
  </div>;
}

/** Local feedback queue. Notifications keep their place when updated by ID. */
export function useNotifications() {
  const [queue, setQueue] = useState<Notification[]>([]);
  return {
    visible: queue.slice(0, 3),
    queuedCount: Math.max(0, queue.length - 3),
    show(notification: Notification) {
      setQueue(current => current.some(item => item.id === notification.id)
        ? current.map(item => item.id === notification.id ? notification : item)
        : [...current, notification]);
    },
    dismiss(id: string) { setQueue(current => current.filter(item => item.id !== id)); },
  };
}
