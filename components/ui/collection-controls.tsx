"use client";

import { useId, type ReactNode } from "react";
import { Icon } from "./icon";
import { Button } from "./button";
import { LayoutIndicator, LayoutMotionGroup } from "./layout-motion";
import { MenuSelect } from "./select";
import { filterChoicePresentation, type FilterChoiceKind, type FilterChoiceOption } from "@/lib/design/filter-choice";
import styles from "./collection-controls.module.css";

function SelectionSegment({ active, className, children }: { active: boolean; className: string; children: ReactNode }) {
  return <span className={className} data-active={active}>
    {active && <LayoutIndicator className={styles.selectedPlate} />}
    <span className={styles.segmentText}>{children}</span>
  </span>;
}

/** Compact, two-mode collection control. Retain native switch activation and visible labels. */
export function CollectionViewSwitch({ layout, onChange, className }: {
  layout: "cards" | "list"; onChange: (layout: "cards" | "list") => void; className?: string;
}) {
  return <LayoutMotionGroup><Button type="button" role="switch" aria-checked={layout === "list"} aria-label="List view"
    size="sm" variant="secondary" className={[styles.viewSwitch, className].filter(Boolean).join(" ")} onClick={() => onChange(layout === "cards" ? "list" : "cards")}>
    <SelectionSegment className={styles.segment} active={layout === "cards"}>Cards</SelectionSegment>
    <SelectionSegment className={styles.segment} active={layout === "list"}>List</SelectionSegment>
  </Button></LayoutMotionGroup>;
}

/** A filter is a single choice, not a binary switch. Native radios provide
 * arrow-key selection, Tab entry, and one checked value without custom handlers. */
export function FilterChoice({ label, value, options, onChange, kind = "standard", presentation }: {
  label: string;
  value: string;
  options: readonly FilterChoiceOption[];
  onChange: (value: string) => void;
  kind?: FilterChoiceKind;
  presentation?: "menu";
}) {
  const id = useId();
  if (presentation === "menu" || filterChoicePresentation(options.length, kind) === "menu") {
    return <MenuSelect label={label} value={value} options={options.map(([key, text]) => [key, text] as const)} onChange={onChange} />;
  }
  if (kind === "academic") {
    const subject = label === "Subject";
    return <details open className={styles.academicSection}>
      <summary className={styles.academicHeading} id={id + "-label"}>
        <Icon name={subject ? "book" : "layers"} size="control"/><strong>{label}</strong><Icon name="chevronDown" size="small"/>
      </summary>
      <LayoutMotionGroup><div role="radiogroup" aria-labelledby={id + "-label"} data-slot="academic-filter" data-subject={subject || undefined} className={styles.academicGrid}>
        {options.map(([key, text, short]) => <label key={key} className={styles.academicTile}>
          <input type="radio" name={id} value={key} checked={key === value} onChange={() => onChange(key)}
            aria-label={text} className="ca:sr-only"/>
          <SelectionSegment className={styles.academicLabel} active={key === value}>{short ?? text}</SelectionSegment>
        </label>)}
      </div></LayoutMotionGroup>
    </details>;
  }
  return <div data-slot="field" className="ui-field">
    <span id={id + "-label"} data-slot="field-label" className="ui-field__label">{label}</span>
    <LayoutMotionGroup><div role="radiogroup" aria-labelledby={id + "-label"} data-slot="filter-choice" data-multiline={options.length > 3 || undefined} className={styles.filterChoice}>
      {options.map(([key, text, short]) => <label key={key} className={styles.filterOption}>
        <input type="radio" name={id} value={key} checked={key === value} onChange={() => onChange(key)}
          aria-label={text} className="ca:sr-only" />
        <SelectionSegment className={styles.segment} active={key === value}>{short ?? text}</SelectionSegment>
      </label>)}
    </div></LayoutMotionGroup>
  </div>;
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


