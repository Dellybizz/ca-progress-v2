"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { PdfCover } from "@/components/resources/pdf-cover";
import { FilterSheet } from "@/components/ui/adaptive";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataList, DataListActions, DataListContent, DataListDescription, DataListItem, DataListTitle } from "@/components/ui/data-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { AdaptiveGrid } from "@/components/ui/layout";
import { Menu } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";
import { StatusState } from "@/components/ui/status-state";
import { Tabs } from "@/components/ui/tabs";
import { Toast, useNotifications } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { filterMaterials, intermediateSubjectLabels, type Material, type PdfLink } from "@/lib/resources/material-rows";
import { viewerHref } from "@/lib/resources/preview-navigation";

import styles from "./resources-preview.module.css";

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
const sorts: Record<string, string> = { newest: "Newest first", oldest: "Oldest first", title: "Title A-Z" };
const unique = (values: readonly string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
const subjectOrder = Object.keys(intermediateSubjectLabels);
const subjectRank = (subject: string) => subjectOrder.includes(subject) ? subjectOrder.indexOf(subject) : subjectOrder.length;
const materialTitle = (material: Material) => material.attempt || material.title;
const defaultFilters = (level: string) => ({
  level, subject: "", category: "", group: "", attempt: "", series: "", chapter: "", topic: "",
});
type Filters = ReturnType<typeof defaultFilters>;

function FilterSelect({ label, value, onChange, options }: {
  label: string; value: string; onChange: (value: string) => void; options: [string, string][];
}) {
  return <Select label={label} value={value} onChange={event => onChange(event.target.value)}>
    {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
  </Select>;
}

function ResourceLinks({ material }: { material: Material }) {
  const paper = material.paper;
  return <div className={styles.links}>
    {paper && <Button asChild size="sm"><Link prefetch={false} href={viewerHref(paper.view, route, "Resources preview")}>
      {material.answers.length ? "Questions" : "Open"}
    </Link></Button>}
    {material.answers.map((answer, index) => <Button asChild size="sm" variant="secondary" key={answer.view}>
      <Link title={answer.label} prefetch={false} href={viewerHref(answer.view, route, "Resources preview")}>
        {material.answers.length > 1 ? "Answers " + (index + 1) : "Answers"}
      </Link>
    </Button>)}
  </div>;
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
      <PdfCover source={document.coverSource} className={styles.cover} />
    </Link>
  </Tooltip>;
}

export function ResourcesPreview({ materials, initialLevel }: { materials: Material[] | null; initialLevel: string }) {
  const router = useRouter();
  const [filters, setFilters] = useState(() => defaultFilters(initialLevel));
  const [draft, setDraft] = useState(filters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState<string[]>([]);
  const feedback = useNotifications();
  const all = materials ?? [];
  const levelRows = all.filter(row => !draft.level || row.level === draft.level);
  const groupRows = levelRows.filter(row => !draft.group || row.group === draft.group);
  const subjectOptions = unique(groupRows.map(row => row.subject)).sort((a, b) => subjectRank(a) - subjectRank(b));
  const subjectRows = groupRows.filter(row => !draft.subject || row.subject === draft.subject);
  const matches = filterMaterials(all, { ...filters, q: query, sort });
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
      next.series = "";
      next.chapter = "";
      next.topic = "";
    }
    return next;
  }

  function applyQuickFilter(key: keyof Filters, value: string) {
    setFilters(current => changeFilter(current, key, value));
    setPage(1);
  }

  function filterOption(key: keyof Filters, label: string, values: string[], empty: string, labels: Record<string, string> = {}) {
    return <FilterSelect label={label} value={draft[key]} options={[["", empty], ...values.map((value): [string, string] => [value, labels[value] ?? value])]}
      onChange={value => setDraft(current => changeFilter(current, key, value))} />;
  }

  const advancedChips = [
    ["group", filters.group], ["subject", intermediateSubjectLabels[filters.subject] ?? filters.subject],
    ["attempt", filters.attempt], ["series", filters.series && "Series " + filters.series],
    ["chapter", filters.chapter], ["topic", filters.topic],
  ] as const;
  const advancedCount = advancedChips.filter(([, value]) => value).length;

  const browse = materials === null
    ? <StatusState state="error" title="Resources are temporarily unavailable" description="Try loading the catalogue again."
      action={<Button type="button" onClick={() => router.refresh()}>Retry</Button>} />
    : <div className={styles.browse}>
      <div className={styles.toolbar}>
        <Input label="Search resources" leading={<Icon name="search" size={16} />} type="search" value={query} maxLength={160}
          placeholder="Title, subject or attempt" onChange={event => { setQuery(event.target.value); setPage(1); }} />
        <FilterSelect label="Course" value={filters.level} options={Object.entries(courses)}
          onChange={value => applyQuickFilter("level", value)} />
        <FilterSelect label="Material type" value={filters.category} options={[["", "All types"], ...Object.entries(categories)]}
          onChange={value => applyQuickFilter("category", value)} />
        <Button type="button" variant="secondary" size="sm" onClick={() => { setDraft(filters); setFilterOpen(true); }}>
          More filters{advancedCount > 0 && " (" + advancedCount + ")"}
        </Button>
      </div>
      {advancedCount > 0 && <div className={styles.links} aria-label="Applied filters">
        {advancedChips.filter(([, value]) => value).map(([key, value]) =>
          <Button key={key} type="button" size="sm" variant="secondary" aria-label={"Remove filter " + value}
            onClick={() => applyQuickFilter(key, "")}>{value}<Icon name="close" size={12} /></Button>)}
      </div>}
      <div className={styles.resultsBar}>
        <p role="status">{matches.length} {matches.length === 1 ? "material" : "materials"}</p>
        {Object.entries(filters).some(([key, value]) => key === "level" ? value !== initialLevel : Boolean(value)) &&
          <Button type="button" variant="ghost" size="sm" onClick={reset}>Reset filters</Button>}
        <div className={styles.viewControls}>
          <FilterSelect label="Sort by" value={sort} options={Object.entries(sorts)}
            onChange={value => { setSort(value); setPage(1); }} />
          <Menu label="Results layout" trigger={({ open, toggle, controlsId, onKeyDown }) =>
            <Button type="button" size="sm" variant="secondary" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId}
              onKeyDown={onKeyDown} onClick={toggle}>{layout === "cards" ? "Card view" : "List view"}</Button>}
            items={[
              { id: "cards", label: "Card view", onSelect: () => setLayout("cards") },
              { id: "list", label: "List view", onSelect: () => setLayout("list") },
            ]} />
        </div>
      </div>
      {rows.length === 0 ? <EmptyState title="No matching resources" description="Try another search or clear your filters."
        action={<Button type="button" variant="secondary" onClick={reset}>Clear filters</Button>} /> : layout === "cards" ?
        <AdaptiveGrid flow="fill" density="compact" equalRows className={styles.grid}>{rows.map(row => resourceCard(row))}</AdaptiveGrid> :
        <DataList label="Academic resources" className={styles.resourceList}>
          {rows.map(row => <DataListItem key={row.id} size="compact" className={styles.resourceRow}>
            <DataListContent>
              <DataListTitle>{materialTitle(row)}</DataListTitle>
              <DataListDescription>{row.subject} · {categories[row.category] ?? row.category}</DataListDescription>
            </DataListContent>
            <DataListActions>
              <ResourceLinks material={row} />
              {saveButton(row)}
            </DataListActions>
          </DataListItem>)}
        </DataList>}
      {pageCount > 1 && <nav aria-label="Resource pages" className="ca:flex ca:flex-wrap ca:items-center ca:gap-2">
        <Button type="button" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span role="status">Page {page} of {pageCount}</span>
        <Button type="button" variant="secondary" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</Button>
      </nav>}
    </div>;

  return <main className={styles.page}>
    <h1 className={styles.heading}>Resources</h1>
    <Tabs ariaLabel="Resources sections" items={[
      { value: "browse", label: "Browse", content: browse },
      { value: "study", label: `Study list (${shortlist.length})`, content:
        shortlist.length ? <div className="ca:grid ca:gap-3">
          <p>Drag to reorder, or use Space and the arrow keys on a reorder handle. This list is temporary.</p>
          <SortableGroup ids={shortlist.map(row => row.id)} onMove={move}>
            <AdaptiveGrid flow="fill" density="compact" className={styles.grid}>{shortlist.map(row => <SortableRow key={row.id} id={row.id}
              label={`Reorder ${row.subject}, ${materialTitle(row)}`}>{handle => resourceCard(row, handle)}</SortableRow>)}</AdaptiveGrid>
          </SortableGroup>
        </div> : <EmptyState title="Your study list is empty" description="Add resources from Browse to build a temporary study list." /> },
    ]} />
    <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter resources">
      <form className="ca:grid ca:gap-3" onSubmit={event => {
        event.preventDefault(); setFilters(draft); setPage(1); setFilterOpen(false);
      }}>
        {filterOption("group", "Group", unique(levelRows.map(row => row.group)), "All groups")}
        {filterOption("subject", "Subject", subjectOptions, "All subjects", intermediateSubjectLabels)}
        {filterOption("attempt", "Attempt", unique(subjectRows.map(row => row.attempt)), "All attempts")}
        {filterOption("series", "Series", unique(subjectRows.flatMap(row => row.series ? [String(row.series)] : [])), "All series")}
        {filterOption("chapter", "Chapter", unique(subjectRows.flatMap(row => row.chapters)), "All chapters")}
        {filterOption("topic", "Topic", unique(subjectRows.flatMap(row => row.topics)), "All topics")}
        <div className="ca:flex ca:flex-wrap ca:gap-2">
          <Button type="submit">Apply filters</Button>
          <Button type="button" variant="secondary" onClick={() => setDraft({ ...draft, group: "", subject: "", attempt: "", series: "", chapter: "", topic: "" })}>Clear</Button>
        </div>
      </form>
    </FilterSheet>
    {feedback.visible.map(({ id, ...notification }) => <Toast key={id} {...notification} onDismiss={() => feedback.dismiss(id)} />)}
  </main>;
}
