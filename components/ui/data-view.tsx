import type { ComponentProps, HTMLAttributes, Key, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";

// Shadcn Item slots and Mantine native lists, with CA Progress's list appearance.
const itemVariants = cva("ui-data-list__item", {
  variants: {
    variant: { default: "", outline: "ui-data-list__item--outline", muted: "ui-data-list__item--muted" },
    size: { default: "", compact: "ui-data-list__item--compact" },
  },
  defaultVariants: { variant: "default", size: "default" },
});

export function DataList({ label, ordered = false, className = "", ...props }: HTMLAttributes<HTMLElement> & { label: string; ordered?: boolean }) {
  const List = ordered ? "ol" : "ul";
  return <List {...props} role="list" aria-label={label} data-slot="item-group" data-ordered={ordered || undefined} className={`ui-data-list ${className}`}/>;
}
export function DataListItem({ variant = "default", size = "default", className, ...props }: ComponentProps<"li"> & VariantProps<typeof itemVariants>) {
  return <li {...props} role="listitem" data-slot="item" data-variant={variant} data-size={size} className={itemVariants({variant, size, className})}/>;
}
export function DataListMedia(props: ComponentProps<"div">) { return <div {...props} data-slot="item-media"/>; }
export function DataListContent(props: ComponentProps<"div">) { return <div {...props} data-slot="item-content"/>; }
export function DataListTitle(props: ComponentProps<"div">) { return <div {...props} data-slot="item-title"/>; }
export function DataListDescription(props: ComponentProps<"p">) { return <p {...props} data-slot="item-description"/>; }
export function DataListActions(props: ComponentProps<"div">) { return <div {...props} data-slot="item-actions"/>; }

export type TableLayout = "adaptive" | "scroll";
type TableProps = ComponentProps<"table"> & {
  label: string; layout?: TableLayout; width?: "natural" | "wide" | "dense" | "extra-wide";
  scrollClassName?: string; scrollLabel?: string; framed?: boolean; striped?: "odd" | "even"; highlightOnHover?: boolean;
  density?: "normal" | "compact"; stickyHeader?: boolean;
};

/** Shadcn native Table slots + Mantine native scroll container and data-driven row states.
 * Adaptive layout changes only CSS, never the row DOM or the mounted interactive controls.
 */
export function Table({ label, layout = "adaptive", width = "natural", scrollClassName = "", scrollLabel, framed = false, striped, highlightOnHover = false, density = "normal", stickyHeader = false, className = "", ...props }: TableProps) {
  return (
    <div data-slot="data-view" className="ui-data-view ca:@container/data-view ca:min-w-0 ca:w-full"
      data-layout={layout} data-width={width} data-framed={framed || undefined} data-striped={striped}
      data-hover={highlightOnHover || undefined} data-density={density} data-sticky={layout === "scroll" && stickyHeader || undefined}>
      <div data-slot="table-container" className={`ui-data-table-wrap ${scrollClassName}`} role={layout === "scroll" ? "region" : undefined} aria-label={layout === "scroll" ? (scrollLabel ?? label + " scroll area") : undefined} tabIndex={layout === "scroll" ? 0 : undefined}>
        <table {...props} data-slot="table" role="table" aria-label={label} className={`ui-data-table ${className}`}/>
      </div>
    </div>
  );
}
export function TableHeader(props: ComponentProps<"thead">) { return <thead {...props} data-slot="table-header" role="rowgroup"/>; }
export function TableBody(props: ComponentProps<"tbody">) { return <tbody {...props} data-slot="table-body" role="rowgroup"/>; }
export function TableFooter(props: ComponentProps<"tfoot">) { return <tfoot {...props} data-slot="table-footer" role="rowgroup"/>; }
export function TableRow(props: ComponentProps<"tr">) { return <tr {...props} data-slot="table-row" role="row"/>; }
export function TableHead({ scope = "col", ...props }: ComponentProps<"th">) { return <th {...props} data-slot="table-head" role={scope === "row" ? "rowheader" : "columnheader"} scope={scope}/>; }
export function TableCell({ label, primary, children, ...props }: ComponentProps<"td"> & { label?: string; primary?: boolean }) {
  return <td {...props} data-slot="table-cell" role="cell" data-primary={primary || undefined}>{label ? <><span data-slot="table-cell-label" aria-hidden="true">{label}</span><div data-slot="table-cell-content">{children}</div></> : children}</td>;
}
export function TableCaption(props: ComponentProps<"caption">) { return <caption {...props} data-slot="table-caption"/>; }

export type DataColumn<Row> = { key: string; label: string; render: (row: Row) => ReactNode; priority?: "primary" | "secondary" };
export function DataTable<Row>({ caption, rows, columns, rowKey, empty, ...options }: Pick<TableProps, "layout" | "width" | "framed" | "striped" | "highlightOnHover" | "density" | "stickyHeader"> & { caption: string; rows: readonly Row[]; columns: readonly DataColumn<Row>[]; rowKey: (row: Row) => Key; empty?: ReactNode }) {
  if (!rows.length) return <>{empty ?? null}</>;
  return <Table label={caption} {...options}>
    <TableCaption>{caption}</TableCaption>
    <TableHeader><TableRow>{columns.map(column => <TableHead key={column.key}>{column.label}</TableHead>)}</TableRow></TableHeader>
    <TableBody>{rows.map(row => <TableRow key={rowKey(row)}>{columns.map(column => <TableCell key={column.key} label={column.label} primary={column.priority === "primary"}>{column.render(row)}</TableCell>)}</TableRow>)}</TableBody>
  </Table>;
}
