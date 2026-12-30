"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Modal } from "@/components/ui/overlay";
import styles from "./public-showcase.module.css";

export type TourAction = { kind: "open" | "account"; href: string; label: string; detail?: string };

export function TourActionDialog({ action, onClose }: { action: TourAction | null; onClose: () => void }) {
  const account = action?.kind === "account";
  const destination = action?.href ?? "/dashboard";
  const next = encodeURIComponent(destination);
  const title = account ? action!.label : "Continue in CA Progress";
  return <Modal open={Boolean(action)} onClose={onClose} title={title}
    description={account ? "Sign in or create an account to do this in your own study workspace." : "You're exploring an interactive preview. Continue to the actual page when you're ready."}>
    {action && <div className={styles.actionDialog}>
      <div className={styles.actionSummary}>
        <span className={styles.actionIcon}><Icon name={account ? "bookmark" : "arrow"} /></span>
        <div><strong>{account ? "Your personal workspace" : action.label}</strong>{action.detail && <p>{action.detail}</p>}</div>
      </div>
      <div className={styles.actionChoices}>
        <Button asChild><Link prefetch={false} href={account ? "/welcome?next=" + next : destination}>{account ? "Create an account" : "Continue to site"} <Icon name="arrow" /></Link></Button>
        <Button asChild variant="secondary"><Link prefetch={false} href={account ? "/login?next=" + next : "/welcome?next=" + next}>{account ? "Sign in" : "Create an account"}</Link></Button>
        <Button variant="ghost" onClick={onClose}>Keep exploring</Button>
      </div>
      <p className={styles.actionHint}>Preview activity is separate from your account.</p>
    </div>}
  </Modal>;
}
