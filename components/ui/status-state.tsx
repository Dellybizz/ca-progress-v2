import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icon";

export function Alert({ tone = "neutral", role, ...props }: ComponentProps<"div"> & { tone?: "neutral" | "success" | "danger" }) {
  return <div {...props} data-slot="alert" data-tone={tone} role={role ?? (tone === "danger" ? "alert" : "status")}/>;
}

const stateMeta = { error: { icon: "alert" as IconName, label: "Error" }, offline: { icon: "cloud-off" as IconName, label: "Offline" }, stale: { icon: "clock" as IconName, label: "Update available" } };
export function StatusState({ state, title, description, action }: { state: keyof typeof stateMeta; title: string; description: string; action?: ReactNode }) {
  const meta = stateMeta[state];
  return <Alert className={"ui-status-state ui-status-state--" + state} tone={state === "error" ? "danger" : "neutral"} aria-label={meta.label}>
    <div className="ui-status-state__icon"><Icon name={meta.icon} /></div>
    <div><strong data-slot="alert-title">{title}</strong><p data-slot="alert-description">{description}</p>{action ? <div data-slot="alert-action" className="ui-status-state__action ca:mt-s10">{action}</div> : null}</div>
  </Alert>;
}
