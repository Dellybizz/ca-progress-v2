"use client";

import { createContext, useContext, useId, type ReactNode, type Ref } from "react";
import { Button } from "./button";
import { Icon } from "./icon";
import { Tooltip } from "./tooltip";
import { LayoutIndicator, LayoutMotionGroup } from "./layout-motion";
import { MenuSelect, Select } from "./select";
import { BottomSheet } from "./overlay";
import { filterChoicePresentation, type FilterChoiceKind, type FilterChoiceOption } from "@/lib/design/filter-choice";
import styles from "./collection-controls.module.css";

const CompactFilterContext = createContext(false);

function SelectionSegment({ active, className, children }: { active: boolean; className: string; children: ReactNode }) {
  return <span className={className} data-active={active}>
    {active && <LayoutIndicator className={styles.selectedPlate} />}
    <span className={styles.segmentText}>{children}</span>
  </span>;
}

/** One complete, unclipped icon button for the approved collection filter rail. */
export function FilterRailToggle({ open, controls, onToggle, ref, label, mobileLabel = false }: {
  open: boolean; controls: string; onToggle: () => void;
  ref?: Ref<HTMLButtonElement>; label?: string; mobileLabel?: boolean;
}) {
  const tooltip = open ? "Hide filters" : "Show filters";
  return <Tooltip label={tooltip}><Button ref={ref} type="button" variant={open ? "ghost" : "secondary"}
    size="sm" className={styles.filterRailToggle} data-filter-rail-toggle="" data-mobile-label={mobileLabel || undefined} aria-controls={controls}
    aria-label={label ?? tooltip} aria-expanded={open} onClick={onToggle}>
    <Icon name="sidebar" size="control"/>
    {mobileLabel && <span className={styles.mobileFilterLabel} aria-hidden="true">{open ? "Done" : "Filters"}</span>}
  </Button></Tooltip>;
}

/** Phone/tablet filter entry: use the central modal sheet, not an expanding desktop rail.
 * The page owns selected values; closing the sheet never clears them. */
export function CollectionFilterSheet({ open, onOpenChange, children, label = "Filters", active = false }: {
  open: boolean; onOpenChange: (open: boolean) => void; children: ReactNode; label?: string; active?: boolean;
}) {
  const id = useId();
  return <>
    <Button type="button" variant={active ? "primary" : "secondary"} size="sm" className={styles.mobileFilterTrigger}
      data-filter-rail-toggle="" aria-label="Show filters" aria-haspopup="dialog" aria-expanded={open}
      aria-controls={open ? id : undefined} onClick={() => onOpenChange(true)}>
      <Icon name="filter" size="control"/>Filters
    </Button>
    <BottomSheet open={open} onClose={() => onOpenChange(false)} title={label}>
      <div id={id} className={styles.mobileFilterFields}><CompactFilterContext.Provider value>{children}</CompactFilterContext.Provider></div>
      <div className={styles.mobileFilterFooter}>
        <Button type="button" onClick={() => onOpenChange(false)}>Done</Button>
      </div>
    </BottomSheet>
  </>;
}

/** Animate dependent fields in normal flow; closed fields are immediately inert.
 * Share the selection indicator's motion-move duration and standard easing. */
export function FilterReveal({ open, children }: { open: boolean; children: ReactNode }) {
  return <div className={styles.filterReveal} data-filter-reveal="" data-open={open} inert={!open} aria-hidden={!open}>
    <div className={styles.filterRevealClip}>{children}</div>
  </div>;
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
  const compact = useContext(CompactFilterContext);
  if (presentation === "menu" || filterChoicePresentation(options.length, kind) === "menu") {
    if (compact) return <Select label={label} value={value} onChange={event=>onChange(event.target.value)}>{options.map(([key,text])=><option key={key} value={key}>{text}</option>)}</Select>;
    return <MenuSelect label={label} value={value} options={options.map(([key, text]) => [key, text] as const)} onChange={onChange} />;
  }
  if (kind === "academic") {
    const subject = label === "Subject";
    return <LayoutMotionGroup><div role="radiogroup" aria-label={label} data-slot="academic-filter" data-subject={subject || undefined} className={styles.academicGrid}>
        {compact&&<span aria-hidden="true" className={styles.mobileFilterGroupLabel}>{label}</span>}
        {options.map(([key, text, short]) => <label key={key} className={styles.academicTile}>
          <input type="radio" name={id} value={key} checked={key === value} onChange={() => onChange(key)}
            aria-label={text} className="ca:sr-only"/>
          <SelectionSegment className={styles.academicLabel} active={key === value}>{short ?? text}</SelectionSegment>
        </label>)}
      </div></LayoutMotionGroup>;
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




