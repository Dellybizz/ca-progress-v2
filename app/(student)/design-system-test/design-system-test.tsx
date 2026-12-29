"use client";

import Link from "next/link";
import { matchesSearch } from "@/lib/design/search";
import { useRef, useState } from "react";
import styles from "./scroll-test.module.css";
import { AppearanceControls } from "@/components/preferences/appearance-controls";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Accordion, FilterSheet, MobileSummary, StickyActionArea } from "@/components/ui/adaptive";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardBody, CardDescription, CardFooter, CardHeader, CardSection, CardTitle } from "@/components/ui/card";
import { ChartFrame } from "@/components/ui/chart-frame";
import { DataList, DataListActions, DataListContent, DataListDescription, DataListItem, DataListMedia, DataListTitle, DataTable } from "@/components/ui/data-view";
import { EmptyState } from "@/components/ui/empty-state";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { AdaptiveGrid, ResponsiveField, ResponsiveFieldGroup } from "@/components/ui/layout";
import { Drawer, Modal } from "@/components/ui/overlay";
import { Menu } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { Select } from "@/components/ui/select";
import { SelectionGroup } from "@/components/ui/selection-group";
import type { SelectionState } from "@/lib/design/selection";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";
import { StatusState } from "@/components/ui/status-state";
import { Tabs } from "@/components/ui/tabs";
import { useViewerFullscreen } from "@/components/viewers/use-viewer-fullscreen";
import { SampleForm } from "./sample-form";
import { Tooltip } from "@/components/ui/tooltip";
import { SortableExample } from "./sortable-example";
import { SwipeExample } from "./swipe-example";
import { Toast, useNotifications } from "@/components/ui/toast";

const subjects = [
  { name: "Accounting", value: 65, status: "Reviewed" },
  { name: "Law", value: 40, status: "In progress" },
  { name: "Tax", value: 25, status: "To review" },
];
type Feedback = "ready" | "loading" | "empty" | "error" | "offline" | "stale";
type Surface = "dialog" | "drawer" | "filters";

function AppearanceExample() {
  return <>
    <Card>
      <CardHeader title="Appearance" description="These controls update your real browser preferences. Try each theme, then reload."/>
      <CardBody><AppearanceControls/></CardBody>
    </Card>
    <Card>
      <CardHeader title="Typography, icons and branding"/>
      <CardBody>
        <div className="ca:flex ca:flex-wrap ca:items-center ca:gap-4">
          <BrandLogo placement="desktopNavigation" decorative/>
          <Avatar name="Demo Student" size={34}/>
          <Icon name="book" size="large"/>
          <Badge tone="success">Reviewed</Badge>
          <Badge tone="neutral">To review</Badge>
        </div>
        <p className="text-title">Advanced Accounting</p>
        <p className="text-body">Inter and system fallbacks · ₹12,500 · 45 ≤ 65 · अध्ययन</p>
        <p className="text-label">Shared label style</p>
        <p className="text-caption">Shared caption style</p>
      </CardBody>
    </Card>
  </>;
}

function ControlsExample() {
  const [query, setQuery] = useState("");
  const [subject, setSubject] = useState("all");
  const [draftSubject, setDraftSubject] = useState("all");
  const [surface, setSurface] = useState<Surface | null>(null);
  const notifications = useNotifications();
  const setToast = (title: string, tone: "neutral" | "success" | "danger" = "neutral") => notifications.show({ id: title, title, tone, description: "This is a local demonstration." });
  const close = () => setSurface(null);
  const filtered = subjects.filter(row =>
    (subject === "all" || row.name === subject) && matchesSearch(query, row.name));
  const subjectOptions = <><option value="all">All subjects</option>{subjects.map(row => <option key={row.name}>{row.name}</option>)}</>;

  return <>
    <Card>
      <CardHeader title="Controls and overlays" description="Try Tab, Enter, arrow keys and Escape. Closing an overlay returns focus to its trigger."/>
      <CardBody>
        <div className="ca:grid ca:gap-3">
          <Input name="subject-search" label="Filter subjects" leading={<Icon name="search" size="small"/>} value={query} onChange={event => setQuery(event.target.value)}/>
          <Select name="subject-select" label="Subject" value={subject} onChange={event => setSubject(event.target.value)}>{subjectOptions}</Select>
          {filtered.length ? <DataList label="Filtered subjects">{filtered.map(row => <DataListItem key={row.name}>{row.name}</DataListItem>)}</DataList>
            : <EmptyState title="No matching subjects" description="Clear the filters to see all sample subjects." action={<Button variant="secondary" onClick={() => { setQuery(""); setSubject("all"); }}>Clear filters</Button>}/>}
          <div className="ca:flex ca:flex-wrap ca:gap-2">
            <Button onClick={() => setSurface("dialog")}>Open dialog</Button>
            <Button variant="secondary" onClick={() => setSurface("drawer")}>Open drawer</Button>
            <Button variant="danger" onClick={() => setToast("Danger button activated", "danger")}>Try danger button</Button>
            <Button disabled>Disabled button</Button>
            <Tooltip label="Hover or focus to see this keyboard-accessible hint."><Button variant="secondary" type="button">Tooltip example</Button></Tooltip>
            <Menu label="Sample actions" trigger={({ open, controlsId, toggle, onKeyDown }) => <Button variant="ghost" type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onKeyDown={onKeyDown} onClick={toggle}>Sample actions</Button>}
              items={[
                { id: "notify", label: "Show notification", onSelect: () => setToast("Sample notification") },
                { id: "unavailable", label: "Unavailable action", disabled: true, onSelect: () => {} },
              ]}/>
          </div>
          <Accordion title="More controls"><p>Expandable content uses the shared disclosure component.</p></Accordion>
          <StickyActionArea><Button variant="secondary" onClick={() => { setDraftSubject(subject); setSurface("filters"); }}>Open filter sheet</Button></StickyActionArea>
          {notifications.visible.map(item => <Toast key={item.id} title={item.title} description={item.description} tone={item.tone} onDismiss={() => notifications.dismiss(item.id)}/>)}
          {notifications.queuedCount > 0 && <p>{notifications.queuedCount} more notifications queued.</p>}
        </div>
      </CardBody>
    </Card>
    <Modal open={surface === "dialog"} onClose={close} title="Sample dialog">
      <div className="ca:flex ca:flex-wrap ca:gap-2">
        <Button onClick={() => { close(); setToast("Sample action confirmed", "success"); }}>Confirm sample action</Button>
        <Menu label="Dialog actions" trigger={({ open, controlsId, toggle, onKeyDown }) => <Button variant="secondary" type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={controlsId} onKeyDown={onKeyDown} onClick={toggle}>Dialog actions</Button>}
          items={[{ id: "feedback", label: "Show dialog notification", onSelect: () => setToast("Dialog action selected") }]}/>
      </div>
    </Modal>
    <Drawer open={surface === "drawer"} onClose={close} title="Sample drawer"><p>Press Escape or use the close button.</p></Drawer>
    <FilterSheet open={surface === "filters"} onClose={close} title="Sample filter sheet">
      <Select label="Filter by subject" name="sheet-subject" value={draftSubject} onChange={event => setDraftSubject(event.target.value)}>{subjectOptions}</Select>
      <Button onClick={() => { setSubject(draftSubject); close(); }}>Apply filters</Button>
    </FilterSheet>
  </>;
}

function FeedbackExample() {
  const [state, setState] = useState<Feedback>("ready");
  return <Card>
    <CardHeader title="Loading, empty and recovery states"/>
    <CardBody>
      <div className="ca:grid ca:gap-3">
        <Select label="Preview state" name="feedback" value={state} onChange={event => setState(event.target.value as Feedback)}>
          <option value="ready">Ready</option><option value="loading">Loading</option><option value="empty">Empty</option>
          <option value="error">Error</option><option value="offline">Offline</option><option value="stale">Stale</option>
        </Select>
        {state === "loading" ? <LoadingRegion className="ca:grid ca:gap-2" label="Loading sample"><Skeleton width="60%"/><Skeleton/><Skeleton width="80%"/></LoadingRegion>
          : state === "empty" ? <EmptyState announce title="No resources" description="There are no sample results in this state." action={<Button variant="secondary" onClick={() => setState("ready")}>Restore results</Button>}/>
          : state === "ready" ? <Progress label="Sample progress" value={65} showValue/>
          : <StatusState state={state} description="Restore the sample to return to the ready state." title={{ error: "Sample load error", offline: "Sample offline state", stale: "Sample update available" }[state]} action={<Button onClick={() => setState("ready")}>Restore sample</Button>}/>}
      </div>
    </CardBody>
  </Card>;
}

function ScrollFullscreenExample() {
  const preview = useRef<HTMLDivElement>(null);
  const { fullscreen, expanded, toggleFullscreen } = useViewerFullscreen(preview);
  const active = fullscreen || expanded;
  return <Card>
    <CardHeader title="Scroll and fullscreen" description="Scroll inside the sample until it reaches an edge. Then enter fullscreen and press Escape to return."/>
    <CardBody>
      <div ref={preview} className="ca-viewer-shell" data-viewer-expanded={expanded}>
        <div className="ca:p-3">
          <Button variant="secondary" aria-pressed={active} onClick={() => void toggleFullscreen()}>
            {active ? "Exit sample fullscreen" : "Enter sample fullscreen"}
          </Button>
          <p role="status">{fullscreen ? "Browser fullscreen" : expanded ? "In-page fullscreen" : "Normal view"}</p>
          <div role="region" aria-label="Sample scroll area" tabIndex={0}
            className={styles.scrollArea}>
            <ol>{Array.from({ length: 20 }, (_, index) => <li key={index}>Sample row {index + 1}</li>)}</ol>
          </div>
        </div>
      </div>
    </CardBody>
  </Card>;
}

function SelectionExample() {
  const [selection, setSelection] = useState<SelectionState>({keys: [], anchor: null, rangeBase: []});
  return <Card><CardHeader title="Selection and keyboard navigation" description="Use arrows to move focus, Space to select, Shift+arrow to extend, Ctrl or Command+A to select all, and Escape to clear."/><CardBody><SelectionGroup label="Sample chapter selection" items={[{id:"one",label:"Accounting standards"},{id:"two",label:"Financial statements"},{id:"three",label:"Unavailable chapter",disabled:true},{id:"four",label:"Consolidation"}]} selection={selection} onSelectionChange={setSelection}/></CardBody></Card>;
}

function CollectionsExample() {
  const [narrow, setNarrow] = useState(false);
  return <div className="ca:grid ca:gap-3">
    <AdaptiveGrid flow="fill" equalRows density="compact">
      {subjects.map(row => <Card key={row.name}><CardHeader><div><CardTitle>{row.name}</CardTitle><CardDescription>{row.status}</CardDescription></div><CardAction><Badge>{row.value}%</Badge></CardAction></CardHeader><CardSection className="ca:bg-ui-bg-subtle ca:p-3"><Progress label={row.name} value={row.value}/></CardSection><CardFooter>Sample subject</CardFooter></Card>)}
    </AdaptiveGrid>
    <Card><CardHeader title="Structured list"/><CardBody><DataList label="Sample study items">{subjects.map(row => <DataListItem key={row.name} variant="outline" size="compact"><DataListMedia><Icon name="book"/></DataListMedia><DataListContent><DataListTitle>{row.name}</DataListTitle><DataListDescription>{row.status}</DataListDescription></DataListContent><DataListActions><Badge>{row.value}%</Badge></DataListActions></DataListItem>)}</DataList></CardBody></Card>
    <Card><CardHeader title="Responsive table" description="Type a draft and constrain the table. Your input should stay exactly as entered." action={<Button variant="secondary" aria-pressed={narrow} onClick={() => setNarrow(value => !value)}>Constrain table</Button>}/>
      <CardBody><div className={narrow ? "ca:desktop:w-1/2" : undefined}><DataTable caption="Editable sample subjects" rows={subjects} rowKey={row => row.name} framed highlightOnHover columns={[
        {key:"name",label:"Subject",render:row=>row.name,priority:"primary"},
        {key:"status",label:"Status",render:row=><Badge>{row.status}</Badge>},
        {key:"draft",label:"Draft",render:row=><Input name={row.name+"-draft"} label={row.name+" draft"}/>},
      ]}/></div></CardBody>
    </Card>
    <Card><CardHeader title="Scrollable matrix" description="Tab into the region to scroll horizontally on narrow screens."/><CardBody>
      <DataTable caption="Sample progress matrix" layout="scroll" width="wide" density="compact" framed stickyHeader striped="odd" highlightOnHover rows={subjects} rowKey={row=>row.name} columns={[
        {key:"name",label:"Subject",render:row=>row.name},
        {key:"status",label:"Review state",render:row=>row.status},
        {key:"value",label:"Completion",render:row=>row.value+"%"},
      ]}/>
    </CardBody></Card>
  </div>;
}

function LayoutExample() {
  const [narrow, setNarrow] = useState(false);
  const [sampleText, setSampleText] = useState("");
  return <>
    <Card>
      <CardHeader title="Adaptive layouts" description="Cards reflow as the available width changes. The field keeps its value in every layout." action={<Button variant="secondary" aria-pressed={narrow} onClick={() => setNarrow(value => !value)}>Constrain layout</Button>}/>
      <CardBody>
        <div className={narrow ? "ca:desktop:w-1/2" : "ca:w-full"}>
          <AdaptiveGrid layout="metrics">{subjects.map(row => <Card key={row.name}><CardBody><strong>{row.name}</strong><Progress label={row.name} value={row.value} showValue/></CardBody></Card>)}</AdaptiveGrid>
          <ResponsiveFieldGroup className="ca:mt-3"><ResponsiveField><span>Sample field</span><Input name="responsive-sample" label="Chapter" value={sampleText} onChange={event => setSampleText(event.target.value)}/></ResponsiveField></ResponsiveFieldGroup>
        </div>
      </CardBody>
    </Card>
    <Card>
      <CardHeader title="Viewport and container behavior" description="Resize your window and switch the table’s available space. The shared table changes to cards when its container is narrow."/>
      <CardBody>
        <div className="ca:grid ca:gap-3">
          <div className="ca:flex ca:flex-wrap ca:gap-2">
            <span className="ca:tablet:hidden"><Badge>Phone</Badge></span>
            <span className="ca:hidden ca:tablet:inline"><Badge>Tablet breakpoint</Badge></span>
            <span className="ca:hidden ca:desktop:inline"><Badge>Desktop breakpoint</Badge></span>
            <span className="ca:hidden ca:wide:inline"><Badge>Wide breakpoint</Badge></span>
          </div>
          <MobileSummary title="Study summary" detail="Three sample subjects"/>
          <div><Button variant="secondary" aria-pressed={narrow} onClick={() => setNarrow(value => !value)}>Constrain table</Button></div>
          <div className={narrow ? "ca:desktop:w-1/2" : undefined}>
            <DataTable caption="Sample subject status" rows={subjects} rowKey={row => row.name} columns={[
              { key: "name", label: "Subject", render: row => row.name, priority: "primary" },
              { key: "status", label: "Status", render: row => <Badge>{row.status}</Badge> },
            ]}/>
          </div>
        </div>
      </CardBody>
    </Card>
    <Card>
      <CardHeader title="Resizable panels" description="Drag or focus the divider and use arrow keys. Double-click it to reset."/>
      <CardBody>
        <ResizablePanelGroup orientation="horizontal">
          <ResizablePanel defaultSize="40%" minSize="25%" maxSize="65%"><div className="ca:bg-ui-bg-subtle ca:p-3"><h3 className="text-label">Sample sidebar</h3><p>Resize this panel.</p></div></ResizablePanel>
          <ResizableHandle aria-label="Resize sample panels"/>
          <ResizablePanel minSize="35%"><div className="ca:p-3"><h3 className="text-label">Sample content</h3><p>This panel fills the remaining space.</p></div></ResizablePanel>
        </ResizablePanelGroup>
      </CardBody>
    </Card>
    <Card>
      <CardBody><ChartFrame title="Sample study progress" summary="Accounting 65%, Law 40%, Tax 25%">
        {subjects.map(row => <Progress key={row.name} label={row.name} value={row.value} showValue/>)}
      </ChartFrame></CardBody>
    </Card>
  </>;
}

export function DesignSystemTest() {
  return <section aria-labelledby="design-system-test-title" className="ca:grid ca:gap-4">
    <header className="ca:grid ca:gap-2">
      <h1 id="design-system-test-title" className="text-heading">Design system test</h1>
      <p>Test shared CA Progress controls with sample data. Use the site navigation and keyboard skip link to check the application shell.</p>
      <Link href="/animation-test">Open animation test</Link>
    </header>
    <Tabs ariaLabel="Design system tests" items={[
      { value: "appearance", label: "Appearance", content: <div className="ca:grid ca:gap-3"><AppearanceExample/></div> },
      { value: "controls", label: "Controls", content: <div className="ca:grid ca:gap-3"><ControlsExample/><SampleForm/></div> },
      { value: "states", label: "States", content: <FeedbackExample/> },
      { value: "collections", label: "Collections", content: <div className="ca:grid ca:gap-3"><SelectionExample/><CollectionsExample/></div> },
      { value: "layouts", label: "Layouts", content: <div className="ca:grid ca:gap-3"><LayoutExample/><ScrollFullscreenExample/><SortableExample/><SwipeExample/></div> },
    ]}/>
  </section>;
}


