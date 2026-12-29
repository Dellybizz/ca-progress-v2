"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { PdfCover } from "@/components/resources/pdf-cover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CollectionPagination, CollectionViewSwitch, FilterChoice } from "@/components/ui/collection-controls";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataList, DataListActions, DataListContent, DataListDescription, DataListItem, DataListTitle } from "@/components/ui/data-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { LayoutItem, LayoutMotionGroup, LayoutScrollRegion } from "@/components/ui/layout-motion";
import { AdaptiveGrid } from "@/components/ui/layout";
import { Menu } from "@/components/ui/popover";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";
import { StatusState } from "@/components/ui/status-state";
import { Tabs } from "@/components/ui/tabs";
import { Toast, useNotifications } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { academicResourceGroup, resourceGroups, filterMaterials, intermediateSubjectLabels, type Material, type PdfLink } from "@/lib/resources/material-rows";
import { viewerHref } from "@/lib/resources/preview-navigation";
import { defaultResourceFilters as defaultFilters, hasResourceQuery, resourceBrowseDefaults, resourceSessionKey, restoreResourceBrowse, swapResourceOrder, type ResourceFilters as Filters, type ResourceParams } from "@/lib/resources/collection-state";

import styles from "./resources-preview.module.css";

import { viewportAtLeast } from "@/lib/design/responsive";

const desktopViewport = () => window.matchMedia(viewportAtLeast("desktop"));
function subscribeDesktop(listener: () => void) {
  const media = desktopViewport();
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}

const pageSize = 18;
const categories: Record<string, string> = {
  pyq: "Previous year papers", rtp: "Revision test papers", mtp: "Mock test papers",
  study: "Study material", answers: "Suggested answers", amendments: "Amendments",
  mcq: "MCQ booklets", notes: "Revision notes", reference: "References",
};
const courses: Record<string, string> = {
  foundation: "Foundation", intermediate: "Intermediate", final: "Final",
};
const unique = (values: readonly string[]) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b));
const subjectOrder = Object.keys(intermediateSubjectLabels);
const subjectRank = (subject: string) => subjectOrder.includes(subject) ? subjectOrder.indexOf(subject) : subjectOrder.length;
const materialTitle = (material: Material) => material.attempt || material.title;
const materialDetail = (material: Material) => {
  const standardPaper = material.attempt && material.title.startsWith(material.subject) && material.title.includes(material.attempt);
  const detail = standardPaper ? material.title.slice(material.title.indexOf(material.attempt) + material.attempt.length).trim() : material.attempt && material.title !== material.attempt ? material.title : "";
  return [material.subject, detail, material.seriesLabel || (material.series ? "Series " + material.series : "")].filter(Boolean).join(" · ");
};
const documentName = (material: Material, label: string) => label + " — " + material.subject + ", " + material.title;

function DocumentThumbnail({ document, label, accessibleName, fullCardName, route }: {
  document: PdfLink | null;
  label: string;
  fullCardName?: string;
  accessibleName: string;
  route: string;
}) {
  if (!document) return <span className={styles.emptyCover} data-slot="resource-cover-placeholder" aria-hidden="true" />;

  return <Tooltip label={label}>
    <Link className={fullCardName ? styles.thumbnail + " " + styles.cardLink : styles.thumbnail}
      prefetch={false} aria-label={fullCardName ?? accessibleName}
      href={viewerHref(document.view, route, route === "/resources" ? "Resources" : "Resources preview")}>
      <span className={styles.thumbnailMedia}>
        <PdfCover source={document.coverSource} className={styles.cover} />
        <span className={styles.thumbnailLabel} aria-hidden="true">{label}</span>
      </span>
    </Link>
  </Tooltip>;
}

/** The approved resource rail and its real layout transition, also used in motion testing. */
export function ResourceFilterRail({open,onToggle,fields,children,label="Resource filters"}:{
  open:boolean; onToggle:()=>void; fields:ReactNode; children:ReactNode; label?:string;
}) {
  const id=useId();
  return <div className={styles.filterLayout} data-collapsed={!open || undefined}>
    <aside className={styles.filterSidebar} aria-label={label} data-collapsed={!open || undefined}>
      <div className={styles.filterHeader}>
        {open && <h2>Filters</h2>}
        <Tooltip label={open ? "Hide filters" : "Show filters"}>
          <Button type="button" variant="ghost" size="sm" className={styles.filterToggle} aria-controls={id}
            aria-label={open ? "Hide filters" : "Show filters"} aria-expanded={open} onClick={onToggle}>
            <Icon name="sidebar" size="control"/>
          </Button>
        </Tooltip>
      </div>
      <div id={id} className={styles.filterFields} aria-hidden={!open} inert={!open}>
        <div className={styles.filterFieldBody}>{fields}</div>
      </div>
    </aside>
    <div className={styles.filteredResults}>{children}</div>
  </div>;
}

export function ResourcesPreview({ materials, initialLevel, initialParams = {}, sessionScope, route = "/resources-preview" }: {
  materials: Material[] | null; initialLevel: string; initialParams?: ResourceParams; sessionScope?: string; route?: string;
}) {
  const router = useRouter();
  const [initial] = useState(() => resourceBrowseDefaults(initialLevel, initialParams));
  const [explicitQuery] = useState(() => hasResourceQuery(initialParams));
  const [filters, setFilters] = useState(initial.filters);
  const [sidebarDesktop, setSidebarDesktop] = useState<boolean>();
  const [sidebarMobile, setSidebarMobile] = useState<boolean>();
  const desktop = useSyncExternalStore(subscribeDesktop, () => desktopViewport().matches, () => false);
  const filterOpen = desktop ? sidebarDesktop ?? true : sidebarMobile ?? false;
  const [query, setQuery] = useState(initial.query);
  const resultsScroll = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const [page, setPage] = useState(initial.page);
  const [saved, setSaved] = useState<string[]>([]);
  const [tab, setTab] = useState<"browse" | "study">("browse");
  const [ready, setReady] = useState(!sessionScope);
  const scroll = useRef(0), restoreScroll = useRef(false);
  const storageKey = sessionScope ? resourceSessionKey(sessionScope) : undefined;
  useEffect(() => {
    if (!storageKey) return;
    let cancelled = false;
    queueMicrotask(() => {
      if (cancelled) return;
      try {
        const raw = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
        const next = restoreResourceBrowse(raw, initial, explicitQuery);
        setFilters(next.filters); setQuery(next.query); setLayout(next.layout); setPage(next.page);
        setSidebarDesktop(next.sidebarDesktop); setSidebarMobile(next.sidebarMobile);
        setSaved(next.saved); setTab(next.tab); scroll.current = next.scroll;
        restoreScroll.current = true;
      } catch { /* Browser storage is optional. */ }
      setReady(true);
    });
    return () => { cancelled = true; };
  }, [storageKey, initial, explicitQuery]);
  const feedback = useNotifications();
  const all = useMemo(() => (materials ?? []).map(row => ({...row, group: academicResourceGroup(row)})), [materials]);
  const levelRows = all.filter(row => !filters.level || row.level === filters.level);
  const groupRows = levelRows.filter(row => !filters.group || row.group === filters.group);
  const subjectOptions = unique([...groupRows.map(row => row.subject),
    ...(filters.level === "intermediate" ? subjectOrder.filter(subject => !filters.group ||
      academicResourceGroup({level: "intermediate", subject, group: ""}) === filters.group) : [])])
    .sort((a, b) => filters.level === "intermediate" ? subjectRank(a) - subjectRank(b) : 0);
  const subjectRows = groupRows.filter(row => !filters.subject || row.subject === filters.subject);
  const matches = useMemo(() => filterMaterials(all, { ...filters, q: query }), [all, filters, query]);
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const rows = matches.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const byId = new Map(all.map(row => [row.id, row]));
  const shortlist = saved.flatMap(id => {
    const row = byId.get(id);
    return row ? [row] : [];
  });
  function resetScroll() {
    scroll.current = 0;
    if (resultsScroll.current) resultsScroll.current.scrollTop = 0;
  }
  useLayoutEffect(() => {
    if (ready && restoreScroll.current && resultsScroll.current && tab === "browse") {
      resultsScroll.current.scrollTop = scroll.current;
      restoreScroll.current = false;
    }
  }, [ready, tab, currentPage, layout, materials]);
  useEffect(() => {
    if (!ready || !storageKey || materials === null) return;
    try { sessionStorage.setItem(storageKey, JSON.stringify({
      filters, query, layout, page: currentPage, sidebarDesktop, sidebarMobile, saved, tab, scroll: scroll.current,
    })); } catch { /* Browser storage is optional. */ }
  }, [ready, storageKey, filters, query, layout, currentPage, sidebarDesktop, sidebarMobile, saved, tab, materials]);
  function rememberScroll() {
    scroll.current = resultsScroll.current?.scrollTop ?? 0;
    if (!storageKey || !ready) return;
    try {
      const previous = sessionStorage.getItem(storageKey);
      if (previous) sessionStorage.setItem(storageKey, JSON.stringify({ ...JSON.parse(previous), scroll: scroll.current }));
    } catch { /* Browser storage is optional. */ }
  }

  function reset() {
    resetScroll();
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
    setSaved(current => swapResourceOrder(current, source, target));
  }

  function saveButton(material: Material) {
    const selected = saved.includes(material.id);
    return <Tooltip label={selected ? "Remove from study list" : "Add to study list"}>
      <Button type="button" variant="ghost" size="sm" className={styles.bookmark} aria-pressed={selected}
        aria-label={`Study list for ${material.subject}, ${material.title}`} onClick={() => toggleSaved(material)}>
        <Icon name="bookmark" size="control" data-selection-indicator="" />
      </Button>
    </Tooltip>;
  }

  function resourceCard(material: Material, handle?: ReactNode, position?: number) {
    const single = Number(Boolean(material.paper)) + material.answers.length === 1;
    const fullCardName = single ? "Open " + material.title : undefined;
    const [answer, ...additionalAnswers] = material.answers;

    return <Card key={material.id} className={styles.card}>
      <CardHeader className={styles.cardHeader}>
        <div className={styles.thumbnails}>
          <DocumentThumbnail route={route} document={material.paper} accessibleName={documentName(material, material.answers.length || material.category === "pyq" ? "Questions" : "PDF")} label={material.answers.length || material.category === "pyq" ? "Questions" : "PDF"}
            fullCardName={fullCardName} />
          <div className={styles.answerSlot}>
            <DocumentThumbnail route={route} document={answer ?? null} label="Answers" accessibleName={documentName(material, "Answers")} fullCardName={fullCardName} />
            {additionalAnswers.length > 0 && <div className={styles.additionalAnswers}>
              <Menu label={documentName(material, "Additional answers")} items={additionalAnswers.map((extra, index) => ({
                id: extra.view, label: extra.label ?? "Answers " + (index + 2),
                onSelect: () => router.push(viewerHref(extra.view, route, route === "/resources" ? "Resources" : "Resources preview")),
              }))} trigger={({ open, toggle, controlsId, onKeyDown }) =>
                <Button size="sm" variant="secondary" aria-label={documentName(material, "Additional answers")} aria-haspopup="menu"
                  aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}>+{additionalAnswers.length}</Button>} />
            </div>}
          </div>
        </div>
        <div className={styles.cardCopy}>
          <Badge>{categories[material.category] ?? material.category}</Badge>
          <CardTitle title={material.title}>{materialTitle(material)}</CardTitle>
          <CardDescription title={materialDetail(material)}>{materialDetail(material)}</CardDescription>
        </div>
        <CardAction className={styles.cardAction}>{handle ?? saveButton(material)}{handle && <>
          <Menu label={"Move " + material.title} items={[
            { id: "up", label: "Move earlier", disabled: position === undefined || position === 0, onSelect: () => { if (position !== undefined && position > 0) move(material.id, shortlist[position - 1].id); } },
            { id: "down", label: "Move later", disabled: position === undefined || position >= shortlist.length - 1, onSelect: () => { if (position !== undefined && position < shortlist.length - 1) move(material.id, shortlist[position + 1].id); } },
          ]} trigger={({ open, toggle, controlsId, onKeyDown }) => <Button size="sm" variant="ghost" aria-label={"Move " + material.title} aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}><Icon name="chevronDown" size="small" /></Button>} />
          {saveButton(material)}</>}</CardAction>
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
    resetScroll();
    setFilters(current => changeFilter(current, key, value));
    setPage(1);
  }

  function filterOption(key: keyof Filters, label: string, values: string[], empty: string, labels: Record<string, string> = {}) {
    const academic = key === "group" || key === "subject";
    return <FilterChoice kind={academic ? "academic" : "standard"} presentation={academic ? undefined : "menu"} label={label} value={filters[key]}
      options={[[ "", key === "group" ? "Both" : empty], ...values.map((value): [string, string] => [value, labels[value] ?? value])]}
      onChange={value => applyFilter(key, value)} />;
  }

  const filterChips = [
    ["level", filters.level !== initialLevel ? courses[filters.level] ?? filters.level : ""],
    ["category", categories[filters.category] ?? ""],
    ["group", filters.group], ["subject", intermediateSubjectLabels[filters.subject] ?? filters.subject],
    ["attempt", filters.attempt],
  ] as const;
  const activeFilterCount = filterChips.filter(([, value]) => value).length;

  const layoutVersion = rows.map(row => row.id).join(",");
  const browse = materials === null
    ? <StatusState state="error" title="Resources are temporarily unavailable" description="Try loading the catalogue again."
      action={<Button type="button" onClick={() => router.refresh()}>Retry</Button>} />
    : <ResourceFilterRail open={filterOpen} onToggle={() => desktop ? setSidebarDesktop(!filterOpen) : setSidebarMobile(!filterOpen)}
      fields={<>
          <FilterChoice kind="academic" label="Level" value={filters.level} options={Object.entries(courses).map(([value, label]) => [value, label, value === "intermediate" ? "Inter" : label] as const)}
            onChange={value => applyFilter("level", value)} />
          {resourceGroups(filters.level).length > 0 && filterOption("group", "Group", resourceGroups(filters.level), "Both")}
          {filterOption("subject", "Subject", subjectOptions, "All subjects", intermediateSubjectLabels)}
          <FilterChoice presentation="menu" label="Material type" value={filters.category} options={[[ "", "All types"], ...Object.entries(categories)]}
            onChange={value => applyFilter("category", value)} />
          {filterOption("attempt", "Attempt", unique(subjectRows.map(row => row.attempt)), "All attempts")}
      </>}>
          <Input className={styles.search} aria-label="Search resources" leading={<Icon name="search" size="control" />}
            type="search" value={query} maxLength={160} placeholder="Title, subject or attempt"
            onChange={event => { resetScroll(); setQuery(event.target.value); setPage(1); }} />
      {activeFilterCount > 0 && <div className={styles.filterChips} aria-label="Applied filters">
        {filterChips.filter(([, value]) => value).map(([key, value]) =>
          <Button key={key} type="button" size="sm" variant="secondary" aria-label={"Remove filter " + value}
            onClick={() => applyFilter(key, key === "level" ? initialLevel : "")}>{value}<Icon name="close" size="small" /></Button>)}
      </div>}
      <div className={styles.resultsBar}>
        <p role="status">{matches.length} {matches.length === 1 ? "material" : "materials"}</p>
        {Object.entries(filters).some(([key, value]) => key === "level" ? value !== initialLevel : Boolean(value)) &&
          <Button type="button" variant="ghost" size="sm" onClick={reset}>Reset filters</Button>}
        <div className={styles.viewControls}>
          {route === "/resources" && <Menu label="More resources" items={[
            { id: "videos", label: "Videos", onSelect: () => router.push("/resources/videos") },
            { id: "weightage", label: "Academic weightage", onSelect: () => router.push("/resources?view=weightage") },
            { id: "classic", label: "Advanced catalogue", onSelect: () => router.push("/resources?view=classic") },
          ]} trigger={({ open, toggle, controlsId, onKeyDown }) => <Button size="sm" variant="ghost" aria-label="More resources" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}>More<Icon name="chevronDown" size="small" /></Button>} />}

          <CollectionViewSwitch layout={layout} onChange={setLayout}  />
        </div>
      </div>
      <LayoutMotionGroup><LayoutScrollRegion ref={resultsScroll} onScroll={rememberScroll} className={styles.resultsScroll} role="region" aria-label="Resource results" tabIndex={0}>
      {rows.length === 0 ? <EmptyState title={all.length ? "No matching resources" : "No resources available"} description={all.length ? "Try another search or clear your filters." : "Published academic materials will appear here."}
        action={<Button type="button" variant="secondary" onClick={reset}>Clear filters</Button>} /> : layout === "cards" ?
        <AdaptiveGrid flow="fill" density="compact" equalRows className={styles.grid}>
          {rows.map(row => <LayoutItem key={row.id} version={layoutVersion} className="ca:grid ca:min-w-0">{resourceCard(row)}</LayoutItem>)}
        </AdaptiveGrid> :
        <DataList label="Academic resources" className={styles.resourceList}>
          {rows.map(row => <DataListItem key={row.id} variant="outline" size="compact" className={styles.resourceRow}>
            <DataListContent>
              <DataListTitle>
                <span title={row.title}>{materialTitle(row)}</span>
                <Badge>{categories[row.category] ?? row.category}</Badge>
              </DataListTitle>
              <DataListDescription>{materialDetail(row)}</DataListDescription>
            </DataListContent>
            <DataListActions>
              <div className={styles.listDocumentSlot}>
              {row.paper && <Button asChild size="sm" variant="secondary">
                <Link prefetch={false} aria-label={documentName(row, row.answers.length || row.category === "pyq" ? "Questions" : "PDF")} href={viewerHref(row.paper.view, route, route === "/resources" ? "Resources" : "Resources preview")}>
                  {row.answers.length || row.category === "pyq" ? "Questions" : "PDF"}
                </Link>
              </Button>}
              </div>
              <div className={styles.listDocumentSlot}>
              {row.answers.map((answer, index) => <Button asChild size="sm" variant="secondary" key={answer.view}>
                <Link prefetch={false} aria-label={documentName(row, row.answers.length > 1 ? "Answers " + (index + 1) : "Answers")} href={viewerHref(answer.view, route, route === "/resources" ? "Resources" : "Resources preview")}>
                  {row.answers.length > 1 ? "Answers " + (index + 1) : "Answers"}
                </Link>
              </Button>)}
              </div>
              {saveButton(row)}
            </DataListActions>
          </DataListItem>)}
        </DataList>}
      <CollectionPagination page={currentPage} pageCount={pageCount} label="Resource pages"
        onChange={next => { resetScroll(); setPage(next); }} />
      </LayoutScrollRegion></LayoutMotionGroup>
    </ResourceFilterRail>;

  return <div className={styles.page} data-resource-preview-workspace>
    <h1 className="ca:sr-only">Resources</h1>
    <Tabs ariaLabel="Resources sections" value={tab} onValueChange={value => setTab(value === "study" ? "study" : "browse")} items={[
      { value: "browse", label: "Browse", content: browse },
      { value: "study", label: `Study list (${shortlist.length})`, content:
        shortlist.length ? <div className={styles.studyLayout}>
          <p>Drag to reorder, or use Space and the arrow keys on a reorder handle. This list is saved for this browser session.</p>
          <div className={styles.resultsScroll} role="region" aria-label="Saved resources" tabIndex={0}>
          <SortableGroup ids={shortlist.map(row => row.id)} onMove={move}>
            <AdaptiveGrid flow="fill" density="compact" className={styles.grid}>{shortlist.map((row, position) => <SortableRow key={row.id} id={row.id}
              label={`Reorder ${row.subject}, ${materialTitle(row)}`}>{handle => resourceCard(row, handle, position)}</SortableRow>)}</AdaptiveGrid>
          </SortableGroup>
          </div>
        </div> : <EmptyState title="Your study list is empty" description="Add resources from Browse to build a temporary study list." /> },
    ]} />
    {feedback.visible.map(({ id, ...notification }) => <Toast key={id} {...notification} onDismiss={() => feedback.dismiss(id)} />)}
  </div>;
}



