"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PdfCover } from "@/components/resources/pdf-cover";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CollectionFilterSheet, CollectionPagination, CollectionViewSwitch, FilterChoice, FilterRailToggle } from "@/components/ui/collection-controls";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DataList, DataListActions, DataListContent, DataListDescription, DataListItem, DataListTitle } from "@/components/ui/data-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { LayoutItem, LayoutMotionGroup, LayoutScrollRegion } from "@/components/ui/layout-motion";
import { AdaptiveGrid } from "@/components/ui/layout";
import { Menu } from "@/components/ui/popover";
import { Modal } from "@/components/ui/overlay";
import { SortableGroup, SortableRow } from "@/components/ui/sortable";
import { StatusState } from "@/components/ui/status-state";
import { Tabs } from "@/components/ui/tabs";
import { Toast, useNotifications } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { academicResourceGroup, resourceGroups, filterMaterials, intermediateSubjectLabels, type Material, type PdfLink } from "@/lib/resources/material-rows";
import { viewerHref } from "@/lib/resources/preview-navigation";
import { defaultResourceFilters as defaultFilters, hasResourceQuery, resourceBrowseDefaults, resourceSessionKey, restoreResourceBrowse, swapResourceOrder, type ResourceFilters as Filters, type ResourceParams } from "@/lib/resources/collection-state";

import styles from "./resources-preview.module.css";

import { filterRailOpen, useFilterRailDesktop } from "@/lib/design/filter-rail-viewport";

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

function DocumentThumbnail({ document, label, accessibleName, fullCardName, route, onPreview }: {
  document: PdfLink | null;
  label: string;
  fullCardName?: string;
  accessibleName: string;
  route: string;
  onPreview?: (label: string) => void;
}) {
  if (!document) return <span className={styles.emptyCover} data-slot="resource-cover-placeholder" aria-hidden="true" />;

  if (onPreview) return <button type="button" className={styles.thumbnail + " " + styles.demoDocument} aria-label={fullCardName ?? accessibleName} onClick={() => onPreview(fullCardName ?? accessibleName)}><span className={styles.thumbnailMedia}><span className={styles.demoCover}><Icon name="file-pdf" size="large" /><small>CA Progress</small></span><span className={styles.thumbnailLabel}>{label}</span></span></button>;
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
export function ResourceFilterRail({open,onToggle,fields,children,search,active=false,label="Resource filters"}:{
  open:boolean; onToggle:()=>void; fields:ReactNode; children:ReactNode; search?:ReactNode; active?:boolean; label?:string;
}) {
  const id=useId();
  const desktop = useFilterRailDesktop();
  return <div className={styles.filterLayout} data-collapsed={!open || undefined} data-compact-filters={!desktop||undefined}>
    {desktop&&<aside className={styles.filterSidebar} aria-label={label} data-collapsed={!open || undefined}>
      <div className={styles.filterHeader}>
        {open && <h2>Filters</h2>}
        <FilterRailToggle open={open} controls={id} onToggle={onToggle} mobileLabel/>
      </div>
      <div id={id} className={styles.filterFields} aria-hidden={!open} inert={!open}>
        <div className={styles.filterFieldBody}>{fields}</div>
      </div>
    </aside>}
    <div className={styles.filteredResults}>
      {(search||!desktop)&&<div className={styles.searchRow}>{search}{!desktop&&<CollectionFilterSheet open={open} onOpenChange={next=>{if(next!==open)onToggle();}} label={label} active={active}>{fields}</CollectionFilterSheet>}</div>}
      {children}
    </div>
  </div>;
}

export function ResourcesPreview({ materials, initialLevel, initialParams = {}, sessionScope, route = "/resources-preview", demo = false, onDemoAction }: {
  materials: Material[] | null; initialLevel: string; initialParams?: ResourceParams; sessionScope?: string; route?: string; demo?: boolean; onDemoAction?: (kind: "open" | "account", label: string) => void;
}) {
  const router = useRouter();
  const [initial] = useState(() => resourceBrowseDefaults(initialLevel, initialParams));
  const [explicitQuery] = useState(() => hasResourceQuery(initialParams));
  const [filters, setFilters] = useState(initial.filters);
  const [sidebarDesktop, setSidebarDesktop] = useState<boolean>();
  const [sidebarMobile, setSidebarMobile] = useState<boolean>();
  const desktop = useFilterRailDesktop();
  const filterOpen = filterRailOpen(desktop, sidebarDesktop, sidebarMobile);
  const [query, setQuery] = useState(initial.query);
  const resultsScroll = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<"cards" | "list">("cards");
  const [page, setPage] = useState(initial.page);
  const [saved, setSaved] = useState<string[]>([]);
  const [tab, setTab] = useState<"browse" | "study">("browse");
  const [ready, setReady] = useState(!sessionScope);
  const scroll = useRef(0), restoreScroll = useRef(false);
  const storageKey = !demo && sessionScope ? resourceSessionKey(sessionScope) : undefined;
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
  const [previewDocumentLabel, setPreviewDocument] = useState<string | null>(null);
  function previewDocument(label: string | null) {
    if (label !== null && demo && onDemoAction) { onDemoAction("open", label); return; }
    setPreviewDocument(label);
  }
  const all = useMemo(() => (materials ?? []).map(row => ({...row, group: academicResourceGroup(row)})), [materials]);
  const { level, group, subject } = filters;
  const { groupRows, subjectOptions } = useMemo(() => {
    const groupRows = all.filter(row => (!level || row.level === level) && (!group || row.group === group));
    const subjectOptions = unique([...groupRows.map(row => row.subject),
      ...(level === "intermediate" ? subjectOrder.filter(name => !group ||
        academicResourceGroup({level: "intermediate", subject: name, group: ""}) === group) : [])])
      .sort((a, b) => level === "intermediate" ? subjectRank(a) - subjectRank(b) : 0);
    return { groupRows, subjectOptions };
  }, [all, level, group]);
  const attempts = useMemo(() => unique(groupRows.filter(row => !subject || row.subject === subject).map(row => row.attempt)), [groupRows, subject]);
  const matches = useMemo(() => filterMaterials(all, { ...filters, q: query }), [all, filters, query]);
  const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const rows = useMemo(() => matches.slice((currentPage - 1) * pageSize, currentPage * pageSize), [matches, currentPage]);
  const byId = useMemo(() => new Map(all.map(row => [row.id, row])), [all]);
  const shortlist = useMemo(() => saved.flatMap(id => {
    const row = byId.get(id);
    return row ? [row] : [];
  }), [saved, byId]);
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
  const persistScroll = useCallback(() => {
    if (!storageKey || !ready) return;
    try {
      const previous = sessionStorage.getItem(storageKey);
      if (!previous) return;
      const state = JSON.parse(previous);
      if (state.scroll !== scroll.current) sessionStorage.setItem(storageKey, JSON.stringify({ ...state, scroll: scroll.current }));
    } catch { /* Browser storage is optional. */ }
  }, [storageKey, ready]);
  useEffect(() => {
    if (!storageKey || !ready) return;
    const flushWhenHidden = () => { if (document.visibilityState === "hidden") persistScroll(); };
    window.addEventListener("pagehide", persistScroll);
    document.addEventListener("visibilitychange", flushWhenHidden);
    return () => {
      persistScroll();
      window.removeEventListener("pagehide", persistScroll);
      document.removeEventListener("visibilitychange", flushWhenHidden);
    };
  }, [storageKey, ready, persistScroll]);

  function reset() {
    resetScroll();
    setFilters(defaultFilters(initialLevel));
    setQuery("");
    setPage(1);
  }

  function toggleSaved(material: Material) {
    if (demo && onDemoAction) { onDemoAction("account", material.title); return; }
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
        <div className={styles.cardCopy}>
          <Badge>{categories[material.category] ?? material.category}</Badge>
          <CardTitle title={material.title}>{materialTitle(material)}</CardTitle>
          <CardDescription title={materialDetail(material)}>{materialDetail(material)}</CardDescription>
        </div>
        <div className={styles.thumbnails}>
          <DocumentThumbnail route={route} onPreview={demo ? previewDocument : undefined} document={material.paper} accessibleName={documentName(material, material.answers.length || material.category === "pyq" ? "Questions" : "PDF")} label={material.answers.length || material.category === "pyq" ? "Questions" : "PDF"}
            fullCardName={fullCardName} />
          <div className={styles.answerSlot}>
            <DocumentThumbnail route={route} onPreview={demo ? previewDocument : undefined} document={answer ?? null} label="Answers" accessibleName={documentName(material, "Answers")} fullCardName={fullCardName} />
            {additionalAnswers.length > 0 && <div className={styles.additionalAnswers}>
              <Menu label={documentName(material, "Additional answers")} items={additionalAnswers.map((extra, index) => ({
                id: extra.view, label: extra.label ?? "Answers " + (index + 2),
                onSelect: () => demo ? previewDocument(extra.label ?? "Additional answer") : router.push(viewerHref(extra.view, route, route === "/resources" ? "Resources" : "Resources preview")),
              }))} trigger={({ open, toggle, controlsId, onKeyDown }) =>
                <Button size="sm" variant="secondary" aria-label={documentName(material, "Additional answers")} aria-haspopup="menu"
                  aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}>+{additionalAnswers.length}</Button>} />
            </div>}
          </div>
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

  const layoutVersion = rows.map(row => row.id).join(",");
  const browse = materials === null
    ? <StatusState state="error" title="Resources are temporarily unavailable" description="Try loading the catalogue again."
      action={demo ? undefined : <Button type="button" onClick={() => router.refresh()}>Retry</Button>} />
    : <ResourceFilterRail open={filterOpen} onToggle={() => desktop ? setSidebarDesktop(!filterOpen) : setSidebarMobile(!filterOpen)}
      fields={<>
          <FilterChoice kind="academic" label="Level" value={filters.level} options={Object.entries(courses).map(([value, label]) => [value, label, value === "foundation" ? "Fnd" : value === "intermediate" ? "Inter" : label] as const)}
            onChange={value => applyFilter("level", value)} />
          {resourceGroups(filters.level).length > 0 && filterOption("group", "Group", resourceGroups(filters.level), "Both")}
          {filterOption("subject", "Subject", subjectOptions, "All subjects", intermediateSubjectLabels)}
          <FilterChoice presentation="menu" label="Material type" value={filters.category} options={[[ "", "All types"], ...Object.entries(categories)]}
            onChange={value => applyFilter("category", value)} />
          {filterOption("attempt", "Attempt", attempts, "All attempts")}
      </>} active={Object.entries(filters).some(([key,value])=>key==="level"?value!==initialLevel:Boolean(value))} search={<Input className={styles.search} aria-label="Search resources" leading={<Icon name="search" size="control" />}
            type="search" value={query} maxLength={160} placeholder="Title, subject or attempt"
            onChange={event => { resetScroll(); setQuery(event.target.value); setPage(1); }} />}>

      <div className={styles.resultsBar}>
        <p role="status">{matches.length} {matches.length === 1 ? "material" : "materials"}</p>
        {Object.entries(filters).some(([key, value]) => key === "level" ? value !== initialLevel : Boolean(value)) &&
          <Button type="button" variant="ghost" size="sm" onClick={reset}>Reset filters</Button>}
        <div className={styles.viewControls}>
          {!demo && route === "/resources" && <Menu label="More resources" items={[
            { id: "videos", label: "Videos", onSelect: () => router.push("/resources/videos") },
            { id: "weightage", label: "Academic weightage", onSelect: () => router.push("/resources?view=weightage") },
            { id: "classic", label: "Advanced catalogue", onSelect: () => router.push("/resources?view=classic") },
          ]} trigger={({ open, toggle, controlsId, onKeyDown }) => <Button size="sm" variant="ghost" aria-label="More resources" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onClick={toggle} onKeyDown={onKeyDown}>More<Icon name="chevronDown" size="small" /></Button>} />}

          <CollectionViewSwitch layout={layout} onChange={setLayout}  />
        </div>
      </div>
      <LayoutMotionGroup><LayoutScrollRegion ref={resultsScroll} onScroll={event => { scroll.current = event.currentTarget.scrollTop; }} className={styles.resultsScroll} role="region" aria-label="Resource results" tabIndex={0}>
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
              {row.paper && (demo ? <Button size="sm" variant="secondary" aria-label={documentName(row, row.answers.length || row.category === "pyq" ? "Questions" : "PDF")} onClick={() => previewDocument(documentName(row, "Questions"))}>{row.answers.length || row.category === "pyq" ? "Questions" : "PDF"}</Button> : <Button asChild size="sm" variant="secondary">
                <Link prefetch={false} aria-label={documentName(row, row.answers.length || row.category === "pyq" ? "Questions" : "PDF")} href={viewerHref(row.paper.view, route, route === "/resources" ? "Resources" : "Resources preview")}>
                  {row.answers.length || row.category === "pyq" ? "Questions" : "PDF"}
                </Link>
              </Button>)}
              </div>
              <div className={styles.listDocumentSlot}>
              {row.answers.map((answer, index) => demo ? <Button size="sm" variant="secondary" key={answer.view} aria-label={documentName(row, row.answers.length > 1 ? "Answers " + (index + 1) : "Answers")} onClick={() => previewDocument(documentName(row, "Answers"))}>{row.answers.length > 1 ? "Answers " + (index + 1) : "Answers"}</Button> : <Button asChild size="sm" variant="secondary" key={answer.view}>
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

  return <div className={styles.page} data-resource-preview-workspace={!demo || undefined} data-resource-demo={demo || undefined}>
    {demo ? <h3 className="ca:sr-only">Resource library demo</h3> : <h1 className="ca:sr-only">Resources</h1>}
    <Tabs ariaLabel="Resources sections" value={tab} onValueChange={value => setTab(value === "study" ? "study" : "browse")} items={[
      { value: "browse", label: "Browse", content: browse },
      { value: "study", label: `Study list (${shortlist.length})`, content:
        shortlist.length ? <div className={styles.studyLayout}>
          <p>Drag to reorder, or use Space and the arrow keys on a reorder handle. {demo ? "This list is temporary." : "This list is saved for this browser session."}</p>
          <div className={styles.resultsScroll} role="region" aria-label="Saved resources" tabIndex={0}>
          <SortableGroup ids={shortlist.map(row => row.id)} onMove={move}>
            <AdaptiveGrid flow="fill" density="compact" className={styles.grid}>{shortlist.map((row, position) => <SortableRow key={row.id} id={row.id}
              label={`Reorder ${row.subject}, ${materialTitle(row)}`}>{handle => resourceCard(row, handle, position)}</SortableRow>)}</AdaptiveGrid>
          </SortableGroup>
          </div>
        </div> : <EmptyState title="Your study list is empty" description="Add resources from Browse to build a temporary study list." /> },
    ]} />
    {demo && !onDemoAction && <Modal open={previewDocumentLabel !== null} onClose={() => previewDocument(null)} title="Open Resources?"
      description="Continue to the Resources page to open this document.">
      <div className="ca:flex ca:flex-wrap ca:gap-3">
        <Button variant="secondary" onClick={() => previewDocument(null)}>No</Button>
        <Button asChild><Link href="/resources" prefetch={false}>Yes</Link></Button>
      </div>
    </Modal>}
    {feedback.visible.map(({ id, ...notification }) => <Toast key={id} {...notification} onDismiss={() => feedback.dismiss(id)} />)}
  </div>;
}





