import type { ComponentProps, ReactNode } from "react";

/** Shadcn Card slots, with the existing CA Progress token and heading contract. */
export function Card({ className = "", interactive = false, ...props }: ComponentProps<"div"> & { interactive?: boolean }) {
  return <div {...props} data-slot="card" className={`ui-card ${interactive ? "ui-card--interactive" : ""} ${className}`}/>;
}

export function CardTitle({ as: Heading = "h2", className = "", ...props }: ComponentProps<"h2"> & { as?: "h2" | "h3" | "h4" }) {
  return <Heading {...props} data-slot="card-title" className={`ui-card__title ${className}`}/>;
}

export function CardDescription({ className = "", ...props }: ComponentProps<"p">) {
  return <p {...props} data-slot="card-description" className={`ui-card__description ${className}`}/>;
}

export function CardAction({ className = "", ...props }: ComponentProps<"div">) {
  return <div {...props} data-slot="card-action" className={`ui-card__action ${className}`}/>;
}

export function CardHeader({ title, description, action, children, className = "", ...props }: Omit<ComponentProps<"div">, "title"> & { title?: ReactNode; description?: ReactNode; action?: ReactNode }) {
  return <div {...props} data-slot="card-header" className={`ui-card__header ${className}`}>{children ?? <><div>{title != null ? <CardTitle>{title}</CardTitle> : null}{description ? <CardDescription>{description}</CardDescription> : null}</div>{action ? <CardAction>{action}</CardAction> : null}</>}</div>;
}

export function CardContent({ className = "", ...props }: ComponentProps<"div">) {
  return <div {...props} data-slot="card-content" className={`ui-card__body ${className}`}/>;
}

/** Backward-compatible public name; not a second implementation. */
export const CardBody = CardContent;

export function CardFooter({ className = "", ...props }: ComponentProps<"div">) {
  return <div {...props} data-slot="card-footer" className={`ui-card__footer ${className}`}/>;
}

/** Mantine Card.Section's edge-to-edge media/content pattern. */
export function CardSection({ className = "", ...props }: ComponentProps<"div">) {
  return <div {...props} data-slot="card-section" className={`ui-card__section ${className}`}/>;
}
