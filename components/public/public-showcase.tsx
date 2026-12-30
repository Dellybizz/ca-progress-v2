"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type MouseEvent } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { TourActionDialog, type TourAction } from "./tour-action-dialog";
import { Icon } from "@/components/ui/icon";
import { motion, type MotionStyle } from "motion/react";
import { useJourneyCamera, useJourneyMovement, type JourneyCamera } from "./journey-camera";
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
const GuestWorkspace = lazy(() => import("@/components/dashboard/student-dashboard").then(module => ({ default: module.GuestDashboard })));
const JourneyDocument = lazy(() => import("./journey-document").then(module => ({ default: module.JourneyDocument })));

const stages = [
  { id: "demo", label: "Progress", href: "/progress", title: "Know where you stand.", description: "Open a subject, unfold its chapters and mark a sample milestone." },
  { id: "planner", label: "Planner", href: "/planner", title: "Turn your syllabus into a plan.", description: "See how study, revision and practice fit into your week." },
  { id: "resources", label: "Resources", href: "/resources", title: "Find what you need to study.", description: "Browse past papers by course, subject and attempt." },
  { id: "document", label: "PDF viewer", href: "/resources", title: "Explore your study material.", description: "Open an example paper and turn through it in the same PDF viewer." },
  { id: "notes", label: "Notes", href: "/notes", title: "Make knowledge your own.", description: "Watch the working take shape in Notes 2.0, then try the pen." },
  { id: "practice", label: "Practice", href: "/practice", title: "Practise with purpose.", description: "Answer a question, review the working and try the next one." },
  { id: "tests", label: "Tests", href: "/practice/tests", title: "Prepare for exam day.", description: "Make your way through a timed sample and review your score." },
  { id: "files", label: "My Files", href: "/my-study-files", title: "Everything in its place.", description: "Keep your worksheets, papers and revision notes together." },
  { id: "focus", label: "Pomodoro", href: "/study", title: "Make time for focused study.", description: "Start, pause and finish a sample focus session." },
  { id: "analytics", label: "Analytics", href: "/analytics", title: "See how far you’ve come.", description: "Follow the progress, practice and focus time from this tour." },
] as const;

type Stage = typeof stages[number];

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
  const tasks:PlannerTask[]=subjects.slice(0,3).map((s,i)=>{
    const date = new Date(Date.parse(day + "T12:00:00Z") + i * 86_400_000).toISOString();
    const targetDate = date.slice(0, 10);
    return {id:"demo-task-"+i,title:(i===0?"Study ":i===1?"Revise ":"Practise ")+(s.chapters[0]?.title??s.title),notes:null,taskKind:i===1?"revision":"study",subjectId:s.id,chapterId:s.chapters[0]?.id??null,subjectTitle:s.title,chapterTitle:s.chapters[0]?.title??null,dueAt:date,scheduleMode:"flexible",targetDate,estimatedMinutes:45,status:"todo",completedAt:null};
  });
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
  return <div className={styles.windowBar}>
    <span className={styles.brand}><BrandLogo decorative placement="publicNavigation" />CA Progress</span>
    <Button asChild size="sm" variant="secondary"><Link href={href} prefetch={false} data-tour-direct>Open {label} <Icon name="arrow" /></Link></Button>
  </div>;
}

function Scene({ stage, index, children, camera, requested }: {
  stage: Stage; index: number; children: () => ReactNode; camera: JourneyCamera; requested: boolean;
}) {
  const section = useRef<HTMLElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [seen, setSeen] = useState(false);
  const temporary = stage.id === "document" || stage.id === "notes";
  const ready = nearViewport || (seen ? !temporary : requested);
  const movement = useJourneyMovement(camera.position, index, camera.animate, camera.cinematic);

  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const near = new IntersectionObserver(([entry]) => {
      const visible = Boolean(entry?.isIntersecting);
      setNearViewport(visible);
      if (visible) {
        setSeen(true);
        if (!temporary) near.disconnect();
      }
    }, { rootMargin: temporary ? "0px" : "10% 0px" });
    near.observe(element);
    return () => near.disconnect();
  }, [temporary]);

  return <section ref={section} id={stage.id} data-tour-stage data-tour-ready={ready}
    data-current={camera.chapter === stage.id} data-journey-step={stage.id} className={styles.scene} aria-labelledby={stage.id + "-title"}>
    <div className={styles.sceneHeading}>
      <h2 id={stage.id + "-title"}>{stage.title}</h2>
      <p>{stage.description}</p>
    </div>
    <div className={styles.scenePin}>
      <motion.div className={styles.productWindow} style={{ ...movement.style, ...(camera.cinematic ? { "--journey-detail": movement.detail } : {}) } as MotionStyle}>
        <WindowBar href={stage.href} label={stage.id === "document" ? "Resources" : stage.label} />
        <Suspense fallback={<SectionPlaceholder />}>{ready ? children() : <SectionPlaceholder />}</Suspense>
      </motion.div>
    </div>
  </section>;
}

function JourneyNotes() {
  const [writing, setWriting] = useState(false);
  return <div className={styles.notesDemo} data-writing={writing}>
    <div className={styles.controls}>
      <Button variant="secondary" aria-pressed={writing} onClick={() => setWriting(value => !value)}>
        {writing ? "Resume scrolling" : "Try Notes tools"}
      </Button>
    </div>
    <div className={styles.notesWindow} inert={!writing}>
      <NotesV2Workspace source="/notes-2/app/?publicDemo=1" demo />
    </div>
  </div>;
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

export function PublicShowcase({ catalogs, resources, autoTour = true, date = "2026-01-01" }: {
  catalogs?: ShowcaseCatalog[]; resources?: ShowcaseResource[]; autoTour?: boolean; date?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const available = catalogs?.length ? catalogs : [sampleCatalog];
  const [level, setLevel] = useState(available.find(c => c.level === "intermediate")?.level ?? available[0].level);
  const catalog = available.find(c => c.level === level) ?? available[0];
  const [states, setStates] = useState<Record<string, ProgressState>>(() => {
    const model = makeProgress(catalog, {});
    return Object.fromEntries(trackableRows(model.chapters, model.units ?? []).slice(0, 2).map(row => [row.id, { ...emptyState, completed_at: sampleDate }]));
  });
  const progress = useMemo(() => makeProgress(catalog, states), [catalog, states]);
  const [results, setResults] = useState<Record<number, boolean>>({});
  const [sessions, setSessions] = useState<StudySessionItem[]>([]);
  const [action, setAction] = useState<TourAction | null>(null);
  const [requestedStage, requestStage] = useState<Stage["id"] | null>(null);
  const student = useMemo(() => makeContext(catalog), [catalog]);
  const planner = useMemo(() => makePlanner(catalog, date), [catalog, date]);
  const study = useMemo(() => makeStudy(catalog, sessions), [catalog, sessions]);
  const camera = useJourneyCamera(root, autoTour);
  const hero = useJourneyMovement(camera.position, 0, camera.animate, camera.cinematic);
  const finish = useJourneyMovement(camera.position, stages.length + 1, camera.animate, camera.cinematic);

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

  const features: Record<Stage["id"], () => ReactNode> = {
    demo: () => <div className={styles.trackerDemo} role="region" aria-label="Progress demo content">
      <label className={styles.levelControl}>Level <select value={level} onChange={event => setLevel(event.target.value)}>{available.map(c => <option key={c.level} value={c.level}>{c.name}</option>)}</select></label>
      {!catalogs?.length && <p role="status">Showing an example syllabus while the published catalogue is unavailable.</p>}
      <div className={tracker.page} data-progress-preview><ProgressTracker key={level} model={progress} redesign preview demo={{ onSave }} /></div>
    </div>,
    planner: () => <PlannerClient model={planner} redesign demo onDemoSave={() => setAction({ kind: "account", href: "/planner", label: "Save your study plan" })} />,
    practice: () => <div role="region" aria-label="Practice demo content"><TourQuestions onAnswer={recordPractice} /></div>,
    tests: () => <div role="region" aria-label="Tests demo content"><TourQuestions test /></div>,
    resources: () => <div className={styles.resourceStep}>
      <TourResources initial={resources} onAction={setAction} />
      <div className={styles.controls}><Button asChild variant="secondary"><a href="#document" onClick={() => requestStage("document")}>Open the sample PDF</a></Button></div>
    </div>,
    document: () => <JourneyDocument position={camera.position} index={stages.findIndex(stage => stage.id === "document") + 1} animate={camera.animate} />,
    notes: () => <JourneyNotes />,
    files: () => <FilesSurface catalog={catalog} onAction={setAction} />,
    focus: () => <StudyTimer model={study} demo={{ auto: false, onComplete: completeFocus }} />,
    analytics: () => <dl className={styles.metrics}>
      <div><dt>Chapters completed</dt><dd>{Object.values(states).filter(state => state.completed_at).length}</dd></div>
      <div><dt>Practice answers correct</dt><dd>{Object.values(results).filter(Boolean).length} / {Object.keys(results).length}</dd></div>
      <div><dt>Focus time</dt><dd>{sessions.reduce((sum, session) => sum + session.durationSeconds, 0)}s</dd></div>
    </dl>,
  };

  function confirmNavigation(event: MouseEvent<HTMLDivElement>) {
    const link = (event.target instanceof Element ? event.target.closest("a[href]") : null) as HTMLAnchorElement | null;
    if (!link || event.defaultPrevented || link.hasAttribute("download") || link.hasAttribute("data-tour-direct")) return;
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
    <div ref={root} className={styles.site} data-journey-cinematic={camera.cinematic} onClickCapture={confirmNavigation} onAuxClickCapture={confirmNavigation}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/home-preview" className={styles.brand}><BrandLogo decorative placement="publicNavigation" />CA Progress</Link>
          <nav aria-label="Public navigation" className={styles.nav}>
            <Link href="/pricing" prefetch={false} data-tour-direct>Pricing</Link>
            <Button asChild variant="secondary"><Link href="/login?next=%2Fdashboard" prefetch={false}>Sign in</Link></Button>
          </nav>
        </div>
        <nav aria-label="Explore features" className={styles.tourRail}>
          {stages.map(stage => <a key={stage.id} href={"#" + stage.id} data-tour-link={stage.id}
            aria-current={camera.chapter === stage.id ? "location" : undefined}
            onClick={() => requestStage(stage.id)}>{stage.label}</a>)}
        </nav>
        {camera.animate && <motion.div className={styles.journeyProgress} style={{ scaleX: camera.progress }} aria-hidden="true" />}
      </header>
      <main className={styles.main}>
        <section id="hero" data-tour-stage className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <h1 id="hero-title">Your entire CA journey.<br /><span>One workspace.</span></h1>
            <p>Plan. Learn. Practise. Progress.</p>
            <div className={styles.controls}>
              <Button asChild><Link href="/dashboard" prefetch={false} data-tour-direct>Start studying <Icon name="arrow" /></Link></Button>
              <Button asChild variant="secondary"><a href="#demo" onClick={() => requestStage("demo")}>Scroll to explore</a></Button>
            </div>
          </div>
          <motion.div className={styles.heroWorkspace + " " + styles.productWindow} style={hero.style}>
            <WindowBar href="/dashboard" label="workspace" />
            <nav className={styles.workspaceLinks} aria-label="Study workspace shortcuts">
              {stages.filter(stage => ["demo", "planner", "resources", "notes", "practice", "files"].includes(stage.id)).map(stage =>
                <a key={stage.id} href={"#" + stage.id} onClick={() => requestStage(stage.id)}>{stage.label}</a>)}
            </nav>
            <Suspense fallback={<SectionPlaceholder />}><GuestWorkspace embedded /></Suspense>
          </motion.div>
        </section>
        <div className={styles.story}>
          {stages.map((stage, index) => <Scene key={stage.id} stage={stage} index={index + 1}
            requested={requestedStage === stage.id} camera={camera}>{features[stage.id]}</Scene>)}
        </div>
        <section id="finish" data-tour-stage className={styles.finalSection} aria-labelledby="finish-title">
          <motion.div className={styles.finalWorkspace + " " + styles.productWindow} style={finish.style}>
            <WindowBar href="/dashboard" label="workspace" />
            <Suspense fallback={<SectionPlaceholder />}><GuestWorkspace embedded overviewLabel="Study workspace recap" /></Suspense>
          </motion.div>
          <h2 id="finish-title">Your next step starts here.</h2>
          <Button asChild><Link href="/dashboard" prefetch={false} data-tour-direct>Open CA Progress <Icon name="arrow" /></Link></Button>
        </section>
      </main>
      <footer className={styles.footer}><span>CA Progress</span><Link href="/" prefetch={false} data-tour-direct>Home</Link><Link href="/pricing" prefetch={false} data-tour-direct>Pricing</Link></footer>
    </div>
    <TourActionDialog action={action} onClose={() => setAction(null)} />
  </StudentContextProvider>;
}
