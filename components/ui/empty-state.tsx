import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

export function EmptyState({ title, description, icon = "sparkles", action, compact = false, announce = false, className = "" }: { title: string; description: string; icon?: IconName; action?: ReactNode; compact?: boolean; announce?: boolean; className?: string }) {
  return (
    <div data-slot="empty" data-variant={compact ? "compact" : "default"} className={`ui-empty ${compact ? "ui-empty--compact" : ""} ${className}`}>
      <div data-slot="empty-icon" className="ui-empty__icon" aria-hidden="true"><Icon name={icon} size={20} /></div>
      <div><div data-slot="empty-header" role={announce ? "status" : undefined}><h3 data-slot="empty-title">{title}</h3><p data-slot="empty-description">{description}</p></div>{action ? <div data-slot="empty-content" className="ui-empty__action">{action}</div> : null}</div>
    </div>
  );
}
