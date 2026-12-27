import type { HTMLAttributes, ReactNode } from "react";

export function Card({ className = "", interactive = false, children, ...props }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return <div data-slot="card" className={`ui-card ${interactive ? "ui-card--interactive" : ""} ${className}`} {...props}>{children}</div>;
}

export function CardHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div data-slot="card-header" className="ui-card__header"><div><h2 data-slot="card-title">{title}</h2>{description ? <p data-slot="card-description">{description}</p> : null}</div>{action ? <div data-slot="card-action">{action}</div> : null}</div>;
}

export function CardBody({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div data-slot="card-content" className={`ui-card__body ${className}`}>{children}</div>;
}
