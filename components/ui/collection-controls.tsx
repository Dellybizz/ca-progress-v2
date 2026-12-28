"use client";

import { Button } from "./button";
import styles from "./collection-controls.module.css";

/** Compact, two-mode collection control. Retain native switch activation and visible labels. */
export function CollectionViewSwitch({ layout, onChange, className }: {
  layout: "cards" | "list"; onChange: (layout: "cards" | "list") => void; className?: string;
}) {
  return <Button type="button" role="switch" aria-checked={layout === "list"} aria-label="List view"
    size="sm" variant="secondary" className={[styles.viewSwitch, className].filter(Boolean).join(" ")} onClick={() => onChange(layout === "cards" ? "list" : "cards")}>
    <span data-active={layout === "cards"}>Cards</span>
    <span data-active={layout === "list"}>List</span>
  </Button>;
}

export function CollectionPagination({ page, pageCount, onChange, className, label = "Collection pages" }: {
  page: number; pageCount: number; onChange: (page: number) => void; className?: string; label?: string;
}) {
  if (pageCount <= 1) return null;
  return <nav aria-label={label} className={[styles.pagination, className].filter(Boolean).join(" ")}>
    <Button type="button" size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
    <span role="status">Page {page} of {pageCount}</span>
    <Button type="button" size="sm" variant="secondary" disabled={page >= pageCount} onClick={() => onChange(page + 1)}>Next</Button>
  </nav>;
}
