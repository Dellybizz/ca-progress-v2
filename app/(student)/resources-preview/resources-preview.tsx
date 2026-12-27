"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FilterSheet } from "@/components/ui/adaptive";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DataTable } from "@/components/ui/data-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { AdaptiveGrid } from "@/components/ui/layout";
import { PageHeader } from "@/components/ui/page-header";
import { Menu } from "@/components/ui/popover";
import { Select } from "@/components/ui/select";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";
import { StatusState } from "@/components/ui/status-state";
import { Tabs } from "@/components/ui/tabs";
import { Toast, useNotifications } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { filterMaterials, intermediateSubjectLabels, type Material } from "@/lib/resources/material-rows";
import { viewerHref } from "@/lib/resources/preview-navigation";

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
  return <div className="ca:flex ca:flex-wrap ca:gap-2">
    {paper && <Button asChild size="sm"><Link prefetch={false} href={viewerHref(paper.view, route, "Resources preview")}>
      <Icon name="book" size={16} /> Open PDF
    </Link></Button>}
    {material.answers.map((answer, index) => <Button asChild size="sm" variant="secondary" key={answer.view}>
      <Link prefetch={false} href={viewerHref(answer.view, route, "Resources preview")}>
        {answer.label ?? (material.answers.length > 1 ? "Answer " + (index + 1) : "Suggested answer")}
      </Link>
    </Button>)}
    {paper?.original && <Button asChild variant="ghost" size="sm"><a href={paper.original}>Original source</a></Button>}
  </div>;
}

export function ResourcesPreview({ materials, initialLevel }: { materials: Material[] | null; initialLevel: string }) {
  const router = useRouter();
  const [filters, setFilters] = useState(() => defaultFilters(initialLevel));
  const [draft, setDraft] = useState(filters);
  const [filterOpen, setFilterOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("newest");
  const [layout, setLayout] = useState<"cards" | "table">("cards");
  const [page, setPage] = useState(1);
  const [saved, setSaved] = useState<string[]>([]);
  const feedback = useNotifications();
  const all = materials ?? [];
  const levelRows = all.filter(row => !draft.level || row.level === draft.level);
  const groupRows = levelRows.filter(row => !draft.group || row.group === draft.group);
  const subjects = unique(groupRows.map(row => row.subject)).sort((a, b) => subjectRank(a) - subjectRank(b));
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
      <Button type="button" variant="ghost" size="sm" aria-pressed={selected}
        aria-label={`Study list for ${material.subject}, ${material.title}`} onClick={() => toggleSaved(material)}>
        <Icon name={selected ? "check" : "plus"} size={16} />
      </Button>
    </Tooltip>;
  }

  function resourceCard(material: Material, handle?: ReactNode) {
    return <Card key={material.id} className="ca:h-full">
      <CardHeader>
        <div>
          <div className="ca:flex ca:flex-wrap ca:items-center ca:gap-2">
            <Icon name="book" size={17} />
            <Badge>{categories[material.category] ?? material.category}</Badge>
          </div>
          <CardTitle as="h3">{materialTitle(material)}</CardTitle>
          <CardDescription>{material.subject}</CardDescription>
        </div>
        <CardAction>{handle ?? saveButton(material)}</CardAction>
      </CardHeader>
      {material.attempt && material.title !== material.attempt && <CardContent>{material.title}</CardContent>}
      <CardFooter className="ca:flex-wrap ca:gap-2">
        <ResourceLinks material={material} />
        {handle && saveButton(material)}
      </CardFooter>
    </Card>;
  }

  function filterOption(key: keyof Filters, label: string, values: string[], empty: string, labels: Record<string, string> = {}) {
    return <FilterSelect label={label} value={draft[key]} options={[["", empty], ...values.map((value): [string, string] => [value, labels[value] ?? value])]}
      onChange={value => setDraft(current => {
        const next = { ...current, [key]: value };
        if (key === "level" || key === "group") next.subject = "";
        if (key === "level") next.group = "";
        if (["level", "group", "subject"].includes(key)) {
          next.attempt = ""; next.series = ""; next.chapter = ""; next.topic = "";
        }
        return next;
      })} />;
  }

  const browse = materials === null
    ? <StatusState state="error" title="Resources are temporarily unavailable" description="Try loading the catalogue again."
      action={<Button type="button" onClick={() => router.refresh()}>Retry</Button>} />
    : <div className="ca:grid ca:gap-4">
      <Card>
        <CardContent className="ca:grid ca:gap-3 ca:pt-4">
          <Input label="Search resources" leading={<Icon name="search" size={16} />} type="search" value={query} maxLength={160}
            placeholder="Search by title, subject or exam attempt" onChange={event => { setQuery(event.target.value); setPage(1); }} />
          <div className="ca:flex ca:flex-wrap ca:items-end ca:gap-2">
            <Button type="button" variant="secondary" onClick={() => { setDraft(filters); setFilterOpen(true); }}>Filters</Button>
            <FilterSelect label="Sort by" value={sort} options={Object.entries(sorts)}
              onChange={value => { setSort(value); setPage(1); }} />
            <Menu label="Results layout" trigger={({ open, toggle, controlsId, onKeyDown }) =>
              <Button type="button" variant="secondary" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId}
                onKeyDown={onKeyDown} onClick={toggle}>{layout === "cards" ? "Card view" : "Table view"}</Button>}
              items={[
                { id: "cards", label: "Card view", onSelect: () => setLayout("cards") },
                { id: "table", label: "Table view", onSelect: () => setLayout("table") },
              ]} />
          </div>
          <div className="ca:flex ca:flex-wrap ca:items-center ca:gap-2">
            <Badge>{courses[filters.level] ?? filters.level}</Badge>
            {filters.subject && <Badge>{intermediateSubjectLabels[filters.subject] ?? filters.subject}</Badge>}
            {filters.category && <Badge>{categories[filters.category]}</Badge>}
            {Object.entries(filters).some(([key, value]) => key === "level" ? value !== initialLevel : Boolean(value)) &&
              <Button type="button" variant="ghost" size="sm" onClick={reset}>Reset filters</Button>}
          </div>
        </CardContent>
      </Card>
      <p role="status">{matches.length} {matches.length === 1 ? "material" : "materials"}</p>
      {rows.length === 0 ? <EmptyState title="No matching resources" description="Try another search or clear your filters."
        action={<Button type="button" variant="secondary" onClick={reset}>Clear filters</Button>} /> : layout === "cards" ?
        <AdaptiveGrid equalRows>{rows.map(row => resourceCard(row))}</AdaptiveGrid> :
        <DataTable caption="Academic resources" rows={rows} rowKey={row => row.id} framed highlightOnHover columns={[
          { key: "material", label: "Material", priority: "primary", render: row => <><strong>{materialTitle(row)}</strong><div>{row.subject}</div></> },
          { key: "type", label: "Type", render: row => <Badge>{categories[row.category] ?? row.category}</Badge> },
          { key: "links", label: "Documents", render: row => <ResourceLinks material={row} /> },
          { key: "study-list", label: "Study list", render: saveButton },
        ]} />}
      {pageCount > 1 && <nav aria-label="Resource pages" className="ca:flex ca:flex-wrap ca:items-center ca:gap-2">
        <Button type="button" variant="secondary" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        <span role="status">Page {page} of {pageCount}</span>
        <Button type="button" variant="secondary" disabled={page === pageCount} onClick={() => setPage(page + 1)}>Next</Button>
      </nav>}
    </div>;

  return <main className="ca:grid ca:gap-4">
    <PageHeader eyebrow="Academic library" title="Resources" preview description="Browse question papers, suggested answers and other study materials."
      actions={<><Button asChild variant="ghost"><Link href="/resources/videos">Videos</Link></Button><Button asChild variant="ghost"><Link href="/resources?view=weightage">Academic weightage</Link></Button><Button asChild variant="secondary"><Link href="/resources">Current Resources</Link></Button></>} />
    <Tabs ariaLabel="Resources sections" items={[
      { value: "browse", label: "Browse", content: browse },
      { value: "study", label: `Study list (${shortlist.length})`, content:
        shortlist.length ? <div className="ca:grid ca:gap-3">
          <p>Drag to reorder, or use Space and the arrow keys on a reorder handle. This list is temporary.</p>
          <SortableGroup ids={shortlist.map(row => row.id)} onMove={move}>
            <div className="ca:grid ca:gap-3">{shortlist.map(row => <SortableRow key={row.id} id={row.id}
              label={`Reorder ${row.subject}, ${materialTitle(row)}`}>{handle => resourceCard(row, handle)}</SortableRow>)}</div>
          </SortableGroup>
        </div> : <EmptyState title="Your study list is empty" description="Add resources from Browse to build a temporary study list." /> },
    ]} />
    <FilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} title="Filter resources">
      <form className="ca:grid ca:gap-3" onSubmit={event => {
        event.preventDefault(); setFilters(draft); setPage(1); setFilterOpen(false);
      }}>
        {filterOption("level", "Course", Object.keys(courses).filter(Boolean), "All courses", courses)}
        {filterOption("category", "Material type", Object.keys(categories), "All types", categories)}
        {filterOption("group", "Group", unique(levelRows.map(row => row.group)), "All groups")}
        {filterOption("subject", "Subject", subjects, "All subjects", intermediateSubjectLabels)}
        {filterOption("attempt", "Attempt", unique(subjectRows.map(row => row.attempt)), "All attempts")}
        {filterOption("series", "Series", unique(subjectRows.flatMap(row => row.series ? [String(row.series)] : [])), "All series")}
        {filterOption("chapter", "Chapter", unique(subjectRows.flatMap(row => row.chapters)), "All chapters")}
        {filterOption("topic", "Topic", unique(subjectRows.flatMap(row => row.topics)), "All topics")}
        <div className="ca:flex ca:flex-wrap ca:gap-2">
          <Button type="submit">Apply filters</Button>
          <Button type="button" variant="secondary" onClick={() => setDraft(defaultFilters(initialLevel))}>Clear</Button>
        </div>
      </form>
    </FilterSheet>
    {feedback.visible.map(({ id, ...notification }) => <Toast key={id} {...notification} onDismiss={() => feedback.dismiss(id)} />)}
  </main>;
}
