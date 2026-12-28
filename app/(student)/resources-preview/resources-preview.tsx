"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PdfCover } from "@/components/resources/pdf-cover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataList, DataListActions, DataListContent, DataListDescription, DataListItem, DataListTitle } from "@/components/ui/data-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { AdaptiveGrid } from "@/components/ui/layout";
import { MenuSelect } from "@/components/ui/select";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";
import { StatusState } from "@/components/ui/status-state";
import { Tabs } from "@/components/ui/tabs";
import { Toast, useNotifications } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { filterMaterials, intermediateSubjectLabels, type Material, type PdfLink } from "@/lib/resources/material-rows";
import { viewerHref } from "@/lib/resources/preview-navigation";

import styles from "./resources-preview.module.css";

import { viewportAtLeast } from "@/lib/design/responsive";

const desktopViewport = () => window.matchMedia(viewportAtLeast("desktop"));
function subscribeDesktop(listener: () => void) {
  const media = desktopViewport();
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

const route = "/resources-preview";
const pageSize = 18;
const categories: Record<string, string> = {
  pyq: "Previous year papers", rtp: "Revision test papers", mtp: "Mock test papers",
  study: "Study material", answers: "Suggested answers", amendments: "Amendments",
  mcq: "MCQ booklets", notes: "Revision notes", reference: "References",
};
const courses: Record<string, string> = {
  "": "All courses", foundation: "Foundation", intermediate: "Intermediate", final: "Final",
};
const unique = (values: readonly string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
const subjectOrder = Object.keys(intermediateSubjectLabels);
const subjectRank = (subject: string) => subjectOrder.includes(subject) ? subjectOrder.indexOf(subject) : subjectOrder.length;
const materialTitle = (material: Material) => material.attempt || material.title;
const defaultFilters = (level: string) => ({
  level, subject: "", category: "", group: "", attempt: "",
});
type Filters = ReturnType<typeof defaultFilters>;

function FilterSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: [string, string][];
}) {
  return <MenuSelect label={label} value={value} options={options} onChange={onChange} />;
}

function DocumentThumbnail({ document, label, fullCardName }: {
  document: PdfLink | null;
  label: string;
  fullCardName?: string;
}) {
  if (!document) return <span className={styles.emptyCover} data-slot="resource-cover-placeholder" aria-hidden="true" />;

  return <Tooltip label={label}>
    <Link className={fullCardName ? styles.thumbnail + " " + styles.cardLink : styles.thumbnail}
      prefetch={false} aria-label={fullCardName ?? label}
      href={viewerHref(document.view, route, "Resources preview")}>
      <span className={styles.thumbnailMedia}>
        <PdfCover source={document.coverSource} className={styles.cover} />
        <span className={styles.thumbnailLabel} aria-hidden="true">{label}</span>
      </span>
    </Link>
  </Tooltip>;
}

export function ResourcesPreview({ materials, initialLevel }: { materials: Material[] | null; initialLevel: string }) {
  const router = useRouter();
  const [filters, setFilters] = useState(() => defaultFilters(initialLevel));
  const [sidebarPreference, setSidebarPreference] = useState<boolean>();
  const desktop = useSyncExternalStore(subscribeDesktop, () => desktopViewport().matches, () => false);
  const filterOpen = sidebarPreference ?? desktop;
  const [query, setQuery] = useState("");
  const resultsScroll = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState<string[]>([]);
  const feedback = useNotifications();
  const all = materials ?? [];
  const levelRows = all.filter(row => !filters.level || row.level === filters.level);
  const groupRows = levelRows.filter(row => !filters.group || row.group === filters.group);
  const subjectOptions = unique(groupRows.map(row => row.subject)).sort((a, b) => subjectRank(a) - subjectRank(b));
  const subjectRows = groupRows.filter(row => !filters.subject || row.subject === filters.subject);
  const matches = filterMaterials(all, { ...filters, q: query });
  useEffect(() => {
    if (resultsScroll.current) resultsScroll.current.scrollTop = 0;
  }, [filters, page, query]);
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const rows = matches.slice((page - 1) * pageSize, page * pageSize);
  const byId = new Map(all.map(row => [row.id, row]));
  const shortlist = saved.flatMap(id => {
    const row = byId.get(id);
    return row ? [row] : [];
  });

  function reset() {
    setFilters(defaultFilters(initialLevel));
    setQuery("");
    setPage(1);
  }

  function toggleSaved(material: Material) {
    const remove = saved.includes(material.id);
    setSaved(current => remove ? current.filter(id => id !== material.id) : [...current, material.id]);
    feedback.show({ id: "study-list", title: remove ? "Removed from study list" : "Added to study list", tone: "success" });
  }

  function move(source: string, target: string) {
    setSaved(current => {
      const from = current.indexOf(source);
      const to = current.indexOf(target);
      if (from < 0 || to < 0 || from === to) return current;
      const next = [...current];
      next.splice(from, 1);
      next.splice(to, 0, source);
      return next;
    });
  }

  function saveButton(material: Material) {
    const selected = saved.includes(material.id);
    return <Tooltip label={selected ? "Remove from study list" : "Add to study list"}>
      <Button type="button" variant="ghost" size="sm" className={styles.bookmark} aria-pressed={selected}
        aria-label={`Study list for ${material.subject}, ${material.title}`} onClick={() => toggleSaved(material)}>
        <Icon name="bookmark" size="control" />
      </Button>
    </Tooltip>;
  }

  function resourceCard(material: Material, handle?: ReactNode) {
    const single = Number(Boolean(material.paper)) + material.answers.length === 1;
    const fullCardName = single ? "Open " + material.title : undefined;
    const [answer, ...additionalAnswers] = material.answers;

    return <Card key={material.id} className={styles.card}>
      <CardHeader className={styles.cardHeader}>
        <div className={styles.thumbnails}>
          <DocumentThumbnail document={material.paper} label={material.answers.length || material.category === "pyq" ? "Questions" : "PDF"}
            fullCardName={fullCardName} />
          <div className={styles.answerSlot}>
            <DocumentThumbnail document={answer ?? null} label="Answers" fullCardName={fullCardName} />
            {additionalAnswers.length > 0 && <div className={styles.additionalAnswers} aria-label="Additional answers">
              {additionalAnswers.map((extra, index) => <Link key={extra.view} prefetch={false}
                href={viewerHref(extra.view, route, "Resources preview")}>{extra.label ?? "Answers " + (index + 2)}</Link>)}
            </div>}
          </div>
        </div>
        <div className={styles.cardCopy}>
          <Badge>{categories[material.category] ?? material.category}</Badge>
          <CardTitle title={material.title}>{materialTitle(material)}</CardTitle>
          <CardDescription>{material.subject}</CardDescription>
        </div>
        <CardAction className={styles.cardAction}>{handle ?? saveButton(material)}{handle && saveButton(material)}</CardAction>
      </CardHeader>
    </Card>;
  }

  function changeFilter(previous: Filters, key: keyof Filters, value: string): Filters {
    const next = { ...previous, [key]: value };
    if (key === "level" || key === "group") next.subject = "";
    if (key === "level") next.group = "";
    if (key === "level" || key === "group" || key === "subject") {
      next.attempt = "";
    }
    return next;
  }

  function applyFilter(key: keyof Filters, value: string) {
    setFilters(current => changeFilter(current, key, value));
    setPage(1);
  }

  function filterOption(key: keyof Filters, label: string, values: string[], empty: string, labels: Record<string, string> = {}) {
    return <FilterSelect label={label} value={filters[key]} options={[["", empty], ...values.map((value): [string, string] => [value, labels[value] ?? value])]}
      onChange={value => applyFilter(key, value)} />;
  }

  const filterChips = [
    ["level", filters.level !== initialLevel ? courses[filters.level] ?? filters.level : ""],
    ["category", categories[filters.category] ?? ""],
    ["group", filters.group], ["subject", intermediateSubjectLabels[filters.subject] ?? filters.subject],
    ["attempt", filters.attempt],
  ] as const;
  const activeFilterCount = filterChips.filter(([, value]) => value).length;

  const browse = materials === null
    ? <StatusState state="error" title="Resources are temporarily unavailable" description="Try loading the catalogue again."
      action={<Button type="button" onClick={() => router.refresh()}>Retry</Button>} />
    : <div className={styles.filterLayout} data-collapsed={!filterOpen || undefined}>
        <aside className={styles.filterSidebar} aria-label="Resource filters" data-collapsed={!filterOpen || undefined}>
          <div className={styles.filterHeader}>
            {filterOpen && <h2>Filters</h2>}
            <Tooltip label={filterOpen ? "Hide filters" : "Show filters"}>
              <Button type="button" variant="ghost" size="sm" className={styles.filterToggle} aria-controls="resources-filter-fields"
                aria-label={filterOpen ? "Hide filters" : "Show filters"} aria-expanded={filterOpen}
                onClick={() => setSidebarPreference(!filterOpen)}>
                <Icon name="sidebar" size="control" />
              </Button>
            </Tooltip>
          </div>
          <div id="resources-filter-fields" className={styles.filterFields} aria-hidden={!filterOpen} inert={!filterOpen}>
          <div className={styles.filterFieldBody}>
          <FilterSelect label="Course" value={filters.level} options={Object.entries(courses)}
            onChange={value => applyFilter("level", value)} />
          <FilterSelect label="Material type" value={filters.category} options={[["", "All types"], ...Object.entries(categories)]}
            onChange={value => applyFilter("category", value)} />
          {filterOption("group", "Group", unique(levelRows.map(row => row.group)), "All groups")}
          {filterOption("subject", "Subject", subjectOptions, "All subjects", intermediateSubjectLabels)}
          {filterOption("attempt", "Attempt", unique(subjectRows.map(row => row.attempt)), "All attempts")}
          </div>
          </div>
        </aside>
        <div className={styles.filteredResults}>
          <Input className={styles.search} aria-label="Search resources" leading={<Icon name="search" size={16} />}
            type="search" value={query} maxLength={160} placeholder="Title, subject or attempt"
            onChange={event => { setQuery(event.target.value); setPage(1); }} />
      {activeFilterCount > 0 && <div className={styles.filterChips} aria-label="Applied filters">
        {filterChips.filter(([, value]) => value).map(([key, value]) =>
          <Button key={key} type="button" size="sm" variant="secondary" aria-label={"Remove filter " + value}
            onClick={() => applyFilter(key, key === "level" ? initialLevel : "")}>{value}<Icon name="close" size={12} /></Button>)}
      </div>}
      <div className={styles.resultsBar}>
        <p role="status">{matches.length} {matches.length === 1 ? "material" : "materials"}</p>
        {Object.entries(filters).some(([key, value]) => key === "level" ? value !== initialLevel : Boolean(value)) &&
          <Button type="button" variant="ghost" size="sm" onClick={reset}>Reset filters</Button>}
        <div className={styles.viewControls}>
          <Button type="button" role="switch" aria-checked={layout === "list"} aria-label="List view"
            size="sm" variant="secondary" className={styles.viewSwitch}
            onClick={() => setLayout(current => current === "cards" ? "list" : "cards")}>
            <span data-active={layout === "cards"}>Cards</span>
            <span data-active={layout === "list"}>List</span>
          </Button>
        </div>
      </div>
      <div ref={resultsScroll} className={styles.resultsScroll} role="region" aria-label="Resource results" tabIndex={0}>
      {rows.length === 0 ? <EmptyState title="No matching resources" description="Try another search or clear your filters."
        action={<Button type="button" variant="secondary" onClick={reset}>Clear filters</Button>} /> : layout === "cards" ?
        <AdaptiveGrid flow="fill" density="compact" equalRows className={styles.grid}>{rows.map(row => resourceCard(row))}</AdaptiveGrid> :
        <DataList label="Academic resources" className={styles.resourceList}>
          {rows.map(row => <DataListItem key={row.id} variant="outline" size="compact" className={styles.resourceRow}>
            <DataListContent>
              <DataListTitle>
                <span>{materialTitle(row)}</span>
                <Badge>{categories[row.category] ?? row.category}</Badge>
              </DataListTitle>
              <DataListDescription>{row.subject}</DataListDescription>
            </DataListContent>
            <DataListActions>
              <div className={styles.listDocumentSlot}>
              {row.paper && <Button asChild size="sm" variant="secondary">
                <Link prefetch={false} href={viewerHref(row.paper.view, route, "Resources preview")}>
                  {row.answers.length || row.category === "pyq" ? "Questions" : "PDF"}
                </Link>
              </Button>}
              </div>
              <div className={styles.listDocumentSlot}>
              {row.answers.map((answer, index) => <Button asChild size="sm" variant="secondary" key={answer.view}>
                <Link prefetch={false} href={viewerHref(answer.view, route, "Resources preview")}>
                  {row.answers.length > 1 ? "Answers " + (index + 1) : "Answers"}
                </Link>
              </Button>)}
              </div>
              {saveButton(row)}
            </DataListActions>
          </DataListItem>)}
        </DataList>}
      {pageCount > 1 && <nav aria-label="Resource pages" className={styles.pagination}>
        <Button type="button" size="sm" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span role="status">Page {page} of {pageCount}</span>
        <Button type="button" size="sm" variant="secondary" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</Button>
      </nav>}
        </div>
        </div>
    </div>;

  return <main className={styles.page} data-resource-preview-workspace>
    <h1 className="ca:sr-only">Resources</h1>
    <Tabs ariaLabel="Resources sections" items={[
      { value: "browse", label: "Browse", content: browse },
      { value: "study", label: `Study list (${shortlist.length})`, content:
        shortlist.length ? <div className={styles.studyLayout}>
          <p>Drag to reorder, or use Space and the arrow keys on a reorder handle. This list is temporary.</p>
          <div className={styles.resultsScroll} role="region" aria-label="Saved resources" tabIndex={0}>
          <SortableGroup ids={shortlist.map(row => row.id)} onMove={move}>
            <AdaptiveGrid flow="fill" density="compact" className={styles.grid}>{shortlist.map(row => <SortableRow key={row.id} id={row.id}
              label={`Reorder ${row.subject}, ${materialTitle(row)}`}>{handle => resourceCard(row, handle)}</SortableRow>)}</AdaptiveGrid>
          </SortableGroup>
          </div>
        </div> : <EmptyState title="Your study list is empty" description="Add resources from Browse to build a temporary study list." /> },
    ]} />
    {feedback.visible.map(({ id, ...notification }) => <Toast key={id} {...notification} onDismiss={() => feedback.dismiss(id)} />)}
  </main>;
}
