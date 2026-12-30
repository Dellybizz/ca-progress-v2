"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject, type MouseEvent } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { TourActionDialog, type TourAction } from "./tour-action-dialog";
import { Icon } from "@/components/ui/icon";
import { Tabs } from "@/components/ui/tabs";
import type { ProgressChapter, ProgressReadyModel, ProgressState } from "@/lib/progress/types";
import { buildAnalytics } from "@/lib/progress/analytics-model";
import { trackableRows } from "@/lib/progress/tracked-rows.mjs";
import tracker from "@/components/progress/progress-preview.module.css";
import { StudentContextProvider } from "@/components/academic/student-context-provider";
import type { StudentContextContract } from "@/lib/academic/student-context";
import type { PlannerReadyModel, PlannerTask } from "@/lib/planner/types";
import type { StudyReadyModel, StudySessionItem } from "@/lib/study/types";
import type { ManagedFile } from "@/lib/resources/file-manager";
import type { Material } from "@/lib/resources/material-rows";
import { NotesV2Workspace } from "@/components/notes/notes-v2-workspace";
import { TourQuestions } from "./tour-questions";
import styles from "./public-showcase.module.css";

export type ShowcaseCatalog = { level: string; name: string; groups: { id: string; name: string; code?:string }[]; subjects: { id: string; title: string; groupId: string; slug?:string; chapters: { id: string; number: string; title: string; sectionKey?:string|null; units: { id: string; number: string; title: string }[] }[] }[] };
export type ShowcaseResource = Material;

const ProgressTracker = lazy(() => import("@/components/progress/progress-tracker").then(module => ({ default: module.ProgressTracker })));
const PlannerClient = lazy(() => import("@/components/planner/planner-client").then(module => ({ default: module.PlannerClient })));
const FileManager = lazy(() => import("@/components/resources/file-manager").then(module => ({ default: module.FileManager })));
const StudyTimer = lazy(() => import("@/components/study/study-timer").then(module => ({ default: module.StudyTimer })));
const TourResources = lazy(() => import("./tour-resources").then(module => ({ default: module.TourResources })));

const sampleCatalog: ShowcaseCatalog = {
  level: "intermediate",
  name: "CA Intermediate",
  groups: [{ id: "group-1", name: "Group 1", code: "group-1" }],
  subjects: [
    { id: "accounts", groupId: "group-1", title: "Advanced Accounting", chapters: [{ id: "depreciation", title: "Depreciation", number: "1", units: [] }] },
    { id: "law", groupId: "group-1", title: "Corporate and Other Laws", chapters: [{ id: "directors", title: "Management and Administration", number: "2", units: [] }] },
    { id: "tax", groupId: "group-1", title: "Taxation", chapters: [{ id: "income", title: "Income Tax", number: "3", units: [] }] },
  ],
};
const tabs = [
  { id: "planner", label: "Planner", href: "/planner" },
  { id: "progress", label: "Progress", href: "/progress" },
  { id: "practice", label: "Practice", href: "/practice" },
  { id: "tests", label: "Tests", href: "/practice/tests" },
] as const;
const stages = [
  { id: "demo", label: "Study workspace", href: "/progress", title: "From planning to exam day.", description: "Explore your syllabus, planner, practice and tests in one workspace." },
  { id: "resources", label: "Resources", href: "/resources", title: "Find the paper you need.", description: "Filter published exam material and open the full resource library." },
  { id: "notes", label: "Notes", href: "/notes", title: "Work through the numbers by hand.", description: "Explore an example notebook in the real Notes editor, then try the pen yourself." },
  { id: "files", label: "My Files", href: "/my-study-files", title: "Keep study files together.", description: "Explore example subject folders in the file manager." },
  { id: "focus", label: "Pomodoro", href: "/study", title: "Make time for focused study.", description: "Start, pause and finish a sample focus session." },
  { id: "analytics", label: "Analytics", href: "/analytics", title: "See what your study adds up to.", description: "This summary follows the chapters, practice questions and focus sessions you complete in this tour." },
] as const;

const emptyState:ProgressState={completed_at:null,revision_1_at:null,revision_2_at:null,test_1_at:null,test_2_at:null};
const sampleDate="2026-01-01T00:00:00.000Z";
function makeProgress(catalog:ShowcaseCatalog|undefined, states:Record<string,ProgressState>):ProgressReadyModel {
  const chapters:ProgressChapter[]=[],units:ProgressChapter[]=[];
  for(const subject of catalog?.subjects??[]){
    const group=catalog?.groups.find(g=>g.id===subject.groupId);
    for(const c of subject.chapters){
      const row:ProgressChapter={id:c.id,number:c.number,title:c.title,subjectId:subject.id,subjectTitle:subject.title,subjectSlug:subject.slug??subject.id,groupCode:group?.code??group?.id??"all",groupName:group?.name??"All papers",sectionKey:c.sectionKey??null,state:states[c.id]??emptyState,updatedAt:null};
      chapters.push(row);
      for(const u of c.units)units.push({...row,id:u.id,parentChapterId:c.id,number:u.number,title:u.title,state:states[u.id]??emptyState});
    }
  }
  const tracked=trackableRows(chapters,units);
  return {mode:"ready",viewerName:"Demo student",levelName:catalog?.name??"CA Intermediate",attemptKey:"demo",groupLabel:"All groups",chapters,units,analytics:buildAnalytics(tracked,[]),history:[]};
}
function makeSubjects(catalog:ShowcaseCatalog){
  return (catalog?.subjects??[]).map(s=>({id:s.id,slug:s.slug??s.id,title:s.title,chapters:s.chapters.map(c=>({id:c.id,number:c.number,title:c.title,topics:c.units.map(u=>({id:u.id,title:u.title,kind:"unit",unitNumber:u.number}))}))}));
}
function makeContext(catalog:ShowcaseCatalog):StudentContextContract{
  const level=catalog?.level==="foundation"?"foundation":catalog?.level==="final"?"final":"intermediate";
  return {contractVersion:1,mode:"guest",userId:null,displayName:"Demo student",role:"guest",entitlements:[],timezone:"Asia/Kolkata",dailyTargetMinutes:120,locale:"en-IN",selection:{level,group:level==="foundation"?"not_applicable":"both",attemptKey:"demo"},levelId:null,groupIds:[],subjectIds:catalog?.subjects.map(s=>s.id)??[],syllabusVersionIds:[],contextKey:"public-home-tour",issue:null};
}
function makePlanner(catalog:ShowcaseCatalog,day:string):PlannerReadyModel{
  const subjects=makeSubjects(catalog);
  const tasks:PlannerTask[]=subjects.slice(0,3).map((s,i)=>({id:"demo-task-"+i,title:(i===0?"Study ":i===1?"Revise ":"Practise ")+(s.chapters[0]?.title??s.title),notes:null,taskKind:i===1?"revision":"study",subjectId:s.id,chapterId:s.chapters[0]?.id??null,subjectTitle:s.title,chapterTitle:s.chapters[0]?.title??null,dueAt:day+"T12:00:00.000Z",scheduleMode:"flexible",targetDate:day,estimatedMinutes:45,status:"todo",completedAt:null}));
  return {mode:"ready",viewerName:"Demo student",timezone:"Asia/Kolkata",subjects,tasks,goals:[],countdown:{attemptKey:null,attemptLabel:null,anchorDate:null,endDate:null,daysRemaining:null,milestone:"unavailable",periodStatus:"unavailable",source:"unavailable"},notifications:[],notificationPreferences:{revisionDue:false,testTomorrow:false,goalNearCompletion:false,doubtAnswered:false,buddyActivity:false,frequency:"off",maxPerDay:1}};
}
function makeStudy(catalog:ShowcaseCatalog,sessions:StudySessionItem[]):StudyReadyModel {
  const seconds=sessions.reduce((sum,s)=>sum+s.durationSeconds,0);
  return {mode:"ready",viewerName:"Demo student",levelName:catalog?.name??"CA Intermediate",groupLabel:"All groups",attemptKey:"demo",subjects:makeSubjects(catalog),tasks:[],timer:null,pendingReflection:null,analytics:{todaySeconds:seconds,last7DaysSeconds:seconds,sessionCountLast7Days:sessions.length,streakDays:sessions.length?1:0,daily:[],recentSessions:sessions}};
}

function SectionPlaceholder() {
  return <div className={styles.placeholder} aria-hidden="true" />;
}

function WindowBar({ href, label }: { href: string; label: string }) {
  return <div className={styles.windowBar}><span className={styles.brand}><BrandLogo decorative placement="publicNavigation" />CA Progress</span><Button asChild variant="secondary"><Link href={href} prefetch={false}>Open {label} <Icon name="arrow" /></Link></Button></div>;
}
function Scene({ stage, children, requested, windowPage = stage }: { stage: typeof stages[number]; children: () => ReactNode; requested: boolean; windowPage?: { href: string; label: string } }) {
  const section = useRef<HTMLElement>(null);
  const [nearViewport, setReady] = useState(false);
  const ready = nearViewport || requested;

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const activate = () => setReady(true);
    const near = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      activate();
      near.disconnect();
    }, { rootMargin: "10% 0px" });
    const onHashChange = () => {
      if (window.location.hash === "#" + stage.id) activate();
    };
    near.observe(element);
    window.addEventListener("hashchange", onHashChange);
    onHashChange();
    return () => {
      near.disconnect();
      window.removeEventListener("hashchange", onHashChange);
    };
  }, [stage.id]);

  return <section ref={section} id={stage.id} data-tour-stage data-tour-ready={ready} className={styles.scene} aria-labelledby={stage.id + "-title"}>
    <div className={styles.sceneHeading}>
      <span className={styles.sectionLabel}>{stage.label}</span>
      <h2 id={stage.id + "-title"}>{stage.title}</h2>
      <p>{stage.description}</p>
    </div>
    <div className={styles.productWindow}><WindowBar {...windowPage} /><Suspense fallback={<SectionPlaceholder />}>{ready ? children() : <SectionPlaceholder />}</Suspense></div>
  </section>;
}

function FilesSurface({ catalog, onAction }: { catalog: ShowcaseCatalog; onAction: (action: TourAction) => void }) {
  const subjects = useMemo(() => makeSubjects(catalog), [catalog]);
  const [context, setContext] = useState({ subjectId: "", chapterId: "" });
  const files: ManagedFile[] = subjects.map((subject, index) => ({
    id: "sample-file-" + index, key: "sample-file-" + index, name: "Revision notes",
    filename: "Revision notes", kind: "note", extension: "NOTE", size: null,
    excerpt: "Example study notes", modified: "2026-01-01T00:00:00Z",
    subjectIds: [subject.id], subject: subject.title, chapterId: null, chapter: null,
    owner: "Demo student", status: "Sample", important: false, href: "/my-study-files", canManage: false,
  }));
  return <FileManager preview files={files} title="My Files" initialLayout="grid" subjects={subjects}
    academicContext={context} onContextChange={setContext} onDemoOpen={file => onAction({ kind: "account", href: "/my-study-files", label: "Open your files", detail: file.name })} />;
}

function useScrollStory(root: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useEffect(() => {
    const node = root.current;
    if (!node || !enabled) return;

    const sections = [...node.querySelectorAll<HTMLElement>("[data-tour-stage]")];
    const links = [...node.querySelectorAll<HTMLAnchorElement>("[data-tour-link]")];
    const rail = links[0]?.parentElement;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let current = "";

    const paint = () => {
      frame = 0;
      const height = window.innerHeight;
      const reduced = motion.matches || document.documentElement.dataset.reduceMotion === "true";
      const bounds = sections.map(section => ({ section, rect: section.getBoundingClientRect() }));
      const readingLine = height * 0.55;
      const active = bounds.find(({ rect }) => rect.top <= readingLine && rect.bottom > readingLine)?.section.id ?? "";

      for (const { section, rect } of bounds) {
        const arrival = Math.max(0, Math.min(1, (height * 0.96 - rect.top) / (height * 0.52)));
        section.style.setProperty("--tour-enter", String(reduced ? 1 : arrival));
        section.dataset.current = String(section.id === active);
      }

      if (current !== active) {
        current = active;
        const selected = links.find(link => link.dataset.tourLink === active);
        if (rail && selected) {
          const row = rail.getBoundingClientRect();
          const item = selected.getBoundingClientRect();
          const offset = item.left < row.left ? item.left - row.left : Math.max(0, item.right - row.right);
          if (offset) rail.scrollBy({ left: offset, behavior: reduced ? "instant" : "smooth" });
        }
        for (const link of links) {
          if (link.dataset.tourLink === active) link.setAttribute("aria-current", "location");
          else link.removeAttribute("aria-current");
        }
      }

    };

    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };

    const resize = new ResizeObserver(schedule);
    sections.forEach(section => resize.observe(section));
    const preferences = new MutationObserver(schedule);
    preferences.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    motion.addEventListener("change", schedule);
    schedule();

    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize.disconnect();
      preferences.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      motion.removeEventListener("change", schedule);
    };
  }, [root, enabled]);
}

export function PublicShowcase({ catalogs, resources, autoTour = true, date = "2026-01-01" }: {
  catalogs?: ShowcaseCatalog[]; resources?: ShowcaseResource[]; autoTour?: boolean; date?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const available = catalogs?.length ? catalogs : [sampleCatalog];
  const [level, setLevel] = useState(available.find(c => c.level === "intermediate")?.level ?? available[0].level);
  const catalog = available.find(c => c.level === level) ?? available[0];
  const [active, setActive] = useState<string>("progress");
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set(["progress"]));
  const selectTab = useCallback((next: string) => {
    setActive(next);
    setVisitedTabs(previous => previous.has(next) ? previous : new Set([...previous, next]));
  }, []);
  const [states, setStates] = useState<Record<string, ProgressState>>(() => {
    const model = makeProgress(catalog, {});
    return Object.fromEntries(trackableRows(model.chapters, model.units ?? []).slice(0, 2).map(row => [row.id, { ...emptyState, completed_at: sampleDate }]));
  });
  const progress = useMemo(() => makeProgress(catalog, states), [catalog, states]);
  const chosen = tabs.find(tab => tab.id === active) ?? tabs[1];
  const [results, setResults] = useState<Record<number, boolean>>({});
  const [sessions, setSessions] = useState<StudySessionItem[]>([]);
  const [action, setAction] = useState<TourAction | null>(null);
  const [requestedStages, setRequestedStages] = useState<Set<typeof stages[number]["id"]>>(() => new Set());
  const requestStage = (id: typeof stages[number]["id"]) => setRequestedStages(previous => previous.has(id) ? previous : new Set([...previous, id]));
  const student = useMemo(() => makeContext(catalog), [catalog]);
  const planner = useMemo(() => makePlanner(catalog, date), [catalog, date]);
  const study = useMemo(() => makeStudy(catalog, sessions), [catalog, sessions]);
  useScrollStory(root, autoTour);

  const recordPractice = useCallback((question: number, correct: boolean) => {
    setResults(previous => ({ ...previous, [question]: correct }));
  }, []);

  const completeFocus = useCallback((seconds: number) => {
    const now = new Date().toISOString();
    setSessions(previous => [{
      id: "sample-focus-" + previous.length, subjectId: null, chapterId: null, subjectTitle: null, chapterTitle: null,
      taskId: null, planItemId: null, intendedTaskTitle: "Sample focus session", pauseCount: 0, pausedSeconds: 0,
      completionState: "completed", understandingScore: null, focusRating: null, reflectionSavedAt: null,
      startedAt: new Date(Date.now() - seconds * 1000).toISOString(), endedAt: now, durationSeconds: seconds,
      mode: "pomodoro", timezone: "Asia/Kolkata",
    }, ...previous]);
  }, []);

  const onSave = useCallback((rows: ProgressChapter[]) => {
    setStates(previous => ({ ...previous, ...Object.fromEntries(rows.map(row => [row.id, row.state])) }));
    setAction({ kind: "account", href: "/progress", label: "Save your progress" });
  }, []);

  const features: Record<typeof stages[number]["id"], () => ReactNode> = {
    demo: () => <Tabs ariaLabel="Explore CA Progress features" value={active} onValueChange={selectTab} items={tabs.map(tab => ({
      value: tab.id, label: tab.label, content: <div className={styles.demoPanel} role="region" aria-label={tab.label + " demo content"} tabIndex={0}>
        {visitedTabs.has(tab.id) && <Suspense fallback={<SectionPlaceholder />}>
        {tab.id === "progress" ? <div className={styles.trackerDemo}>
          <label className={styles.levelControl}>Level <select value={level} onChange={event => setLevel(event.target.value)}>{available.map(c => <option key={c.level} value={c.level}>{c.level === "intermediate" ? "Intermediate" : c.level === "foundation" ? "Foundation" : "Final"}</option>)}</select></label>
          {!catalogs?.length && <p role="status">Showing an example syllabus while the published catalogue is unavailable.</p>}
          <div className={tracker.page} data-progress-preview><ProgressTracker key={level} model={progress} redesign preview demo={{ onSave }} /></div>
        </div> : tab.id === "planner" ? <PlannerClient model={planner} redesign demo onDemoSave={() => setAction({ kind: "account", href: "/planner", label: "Save your study plan" })} /> : tab.id === "practice" ? <TourQuestions onAnswer={recordPractice} /> : <TourQuestions test />}
        </Suspense>}
      </div>
    }))} />,
    resources: () => <TourResources initial={resources} onAction={setAction} />,
    notes: () => <div className={styles.notesWindow}><NotesV2Workspace source="/notes-2/app/?publicDemo=1" demo /></div>,
    files: () => <FilesSurface catalog={catalog} onAction={setAction} />,
    focus: () => <StudyTimer model={study} demo={{ auto: false, onComplete: completeFocus }} />,
    analytics: () => <dl className={styles.metrics}>
      <div><dt>Chapters completed</dt><dd>{Object.values(states).filter(state => state.completed_at).length}</dd></div>
      <div><dt>Practice answers correct</dt><dd>{Object.values(results).filter(Boolean).length} / {Object.keys(results).length}</dd></div>
      <div><dt>Focus time</dt><dd>{sessions.reduce((total, session) => total + session.durationSeconds, 0)}s</dd></div>
    </dl>,
  };

  function confirmNavigation(event: MouseEvent<HTMLDivElement>) {
    const link = (event.target instanceof Element ? event.target.closest("a[href]") : null) as HTMLAnchorElement | null;
    if (!link || event.defaultPrevented || link.hasAttribute("download")) return;
    const raw = link.getAttribute("href") ?? "";
    if (!raw || raw.startsWith("#")) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin || ["/home-preview", "/login", "/welcome"].includes(destination.pathname)) return;
    event.preventDefault();
    event.stopPropagation();
    const label = (link.getAttribute("aria-label") ?? link.textContent ?? "Continue to CA Progress").trim();
    setAction({ kind: "open", href: destination.pathname + destination.search + destination.hash, label });
  }

  return <StudentContextProvider value={student} demo>
    <div ref={root} className={styles.site} onClickCapture={confirmNavigation} onAuxClickCapture={confirmNavigation}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/home-preview" className={styles.brand}><BrandLogo decorative placement="publicNavigation" />CA Progress</Link>
          <nav aria-label="Public navigation" className={styles.nav}>
            <Link href="/pricing" prefetch={false}>Pricing</Link>
            <Button asChild variant="secondary"><Link href="/login?next=%2Fdashboard" prefetch={false}>Sign in</Link></Button>
          </nav>
        </div>
        <nav aria-label="Explore features" className={styles.tourRail}>
          {stages.map(stage => <a key={stage.id} href={"#" + stage.id} data-tour-link={stage.id} onClick={() => requestStage(stage.id)}>{stage.label}</a>)}
        </nav>
      </header>
      <main className={styles.main}>
        <section id="hero" className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <h1 id="hero-title">Your entire CA journey.<br /><span>One connected workspace.</span></h1>
            <p>Plan your studies, practise questions and see how your revision is coming along.</p>
            <div className={styles.controls}>
              <Button asChild><a href="#demo" onClick={() => { selectTab("practice"); requestStage("demo"); }}>Try a question</a></Button>
              <Button asChild variant="secondary"><Link href="/dashboard" prefetch={false}>Open workspace</Link></Button>
            </div>
          </div>
        </section>
        {stages.map(stage => <Scene key={stage.id} stage={stage} requested={requestedStages.has(stage.id)} windowPage={stage.id === "demo" ? chosen : stage}>{features[stage.id]}</Scene>)}
        <section className={styles.finalSection}>
          <h2>Ready to build your study routine?</h2>
          <Button asChild><Link href="/dashboard" prefetch={false}>Open workspace</Link></Button>
        </section>
      </main>
      <footer className={styles.footer}><span>CA Progress</span><Link href="/" prefetch={false}>Home</Link><Link href="/pricing" prefetch={false}>Pricing</Link></footer>
    </div>
    <TourActionDialog action={action} onClose={() => setAction(null)} />
  </StudentContextProvider>;
}
