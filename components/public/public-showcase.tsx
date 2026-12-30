"use client";

import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/overlay";
import { Progress } from "@/components/ui/progress";
import { StudentContextProvider } from "@/components/academic/student-context-provider";
import type { StudentContextContract } from "@/lib/academic/student-context";
import type { PlannerReadyModel, PlannerTask } from "@/lib/planner/types";
import type { StudyReadyModel, StudySessionItem } from "@/lib/study/types";
import type { ManagedFile } from "@/lib/resources/file-manager";
import type { Material } from "@/lib/resources/material-rows";
import { TourNotes } from "./tour-notes";
import { TourQuestions } from "./tour-questions";
import styles from "./public-showcase.module.css";

export type ShowcaseCatalog = { level: string; name: string; groups: { id: string; name: string; code?:string }[]; subjects: { id: string; title: string; groupId: string; slug?:string; chapters: { id: string; number: string; title: string; sectionKey?:string|null; units: { id: string; number: string; title: string }[] }[] }[] };
export type ShowcaseResource = Material;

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
const stages = [
  { id: "planner", label: "Planner", href: "/planner", title: "Give every chapter a place in your day.", description: "Try moving through an example revision plan." },
  { id: "progress", label: "Progress", href: "/progress", title: "See what is ready for revision.", description: "Mark a sample chapter complete to see your progress change." },
  { id: "practice", label: "Practice", href: "/practice", title: "Solve a question and check your work.", description: "Choose an answer to see the working, then try the next question." },
  { id: "tests", label: "Tests", href: "/practice/tests", title: "Try a question in test mode.", description: "Submit your response before seeing the solution." },
  { id: "resources", label: "Resources", href: "/resources", title: "Find the paper you need.", description: "Filter published exam material and open the full resource library." },
  { id: "notes", label: "Notes", href: "/notes", title: "Work through the numbers by hand.", description: "Watch a short example in the Notes editor, then try the pen yourself." },
  { id: "files", label: "My Files", href: "/my-study-files", title: "Keep study files together.", description: "Explore example subject folders in the file manager." },
  { id: "focus", label: "Pomodoro", href: "/study", title: "Make time for focused study.", description: "Start, pause and finish a sample focus session." },
  { id: "analytics", label: "Analytics", href: "/analytics", title: "See what your study adds up to.", description: "This summary follows the chapters, practice questions and focus sessions you complete in this tour." },
] as const;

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

function Scene({ stage, children, requested }: { stage: typeof stages[number]; children: () => ReactNode; requested: boolean }) {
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
      <div className={styles.controls}><Button asChild variant="secondary"><Link href={stage.href} prefetch={false}>Open {stage.label}</Link></Button></div>
    </div>
    <div className={styles.productWindow}><Suspense fallback={<SectionPlaceholder />}>{ready ? children() : <SectionPlaceholder />}</Suspense></div>
  </section>;
}

function FilesSurface({ catalog }: { catalog: ShowcaseCatalog }) {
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
    academicContext={context} onContextChange={setContext} />;
}

function ProgressSample({ catalog, completed, toggle, onSave }: {
  catalog: ShowcaseCatalog; completed: string[]; toggle: (id: string) => void; onSave: () => void;
}) {
  const chapters = catalog.subjects.flatMap(subject => subject.chapters.slice(0, 1));
  return <div className={styles.sample}>
    <Progress label={completed.length + " of " + chapters.length + " sample chapters complete"} value={completed.length} max={chapters.length} />
    <ul className={styles.chapterList}>
      {chapters.map(chapter => <li key={chapter.id}>
        <label className={styles.option}>
          <input type="checkbox" checked={completed.includes(chapter.id)} onChange={() => toggle(chapter.id)} />
          {chapter.title}
        </label>
      </li>)}
    </ul>
    <div className={styles.controls}><Button onClick={onSave}>Save progress</Button></div>
  </div>;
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
  const catalog = catalogs?.[0] ?? sampleCatalog;
  const [completed, setCompleted] = useState<string[]>([]);
  const [results, setResults] = useState<Record<number, boolean>>({});
  const [sessions, setSessions] = useState<StudySessionItem[]>([]);
  const [signIn, setSignIn] = useState(false);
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

  const features: Record<typeof stages[number]["id"], () => ReactNode> = {
    planner: () => <PlannerClient model={planner} redesign demo />,
    progress: () => <ProgressSample catalog={catalog} completed={completed} onSave={() => setSignIn(true)}
      toggle={id => setCompleted(previous => previous.includes(id) ? previous.filter(item => item !== id) : [...previous, id])} />,
    practice: () => <TourQuestions onAnswer={recordPractice} />,
    tests: () => <TourQuestions test />,
    resources: () => <TourResources initial={resources} />,
    notes: () => <TourNotes />,
    files: () => <FilesSurface catalog={catalog} />,
    focus: () => <StudyTimer model={study} demo={{ auto: false, onComplete: completeFocus }} />,
    analytics: () => <dl className={styles.metrics}>
      <div><dt>Chapters completed</dt><dd>{completed.length}</dd></div>
      <div><dt>Practice answers correct</dt><dd>{Object.values(results).filter(Boolean).length} / {Object.keys(results).length}</dd></div>
      <div><dt>Focus time</dt><dd>{sessions.reduce((total, session) => total + session.durationSeconds, 0)}s</dd></div>
    </dl>,
  };

  return <StudentContextProvider value={student} demo>
    <div ref={root} className={styles.site}>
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
        <section id="demo" className={styles.hero} aria-labelledby="hero-title">
          <div className={styles.heroCopy}>
            <h1 id="hero-title">Your entire CA journey.<br /><span>One connected workspace.</span></h1>
            <p>Plan your studies, practise questions and see how your revision is coming along.</p>
            <div className={styles.controls}>
              <Button asChild><a href="#practice" onClick={() => requestStage("practice")}>Try a question</a></Button>
              <Button asChild variant="secondary"><Link href="/dashboard" prefetch={false}>Open workspace</Link></Button>
            </div>
          </div>
        </section>
        {stages.map(stage => <Scene key={stage.id} stage={stage} requested={requestedStages.has(stage.id)}>{features[stage.id]}</Scene>)}
        <section className={styles.finalSection}>
          <h2>Ready to build your study routine?</h2>
          <Button asChild><Link href="/dashboard" prefetch={false}>Open workspace</Link></Button>
        </section>
      </main>
      <footer className={styles.footer}><span>CA Progress</span><Link href="/" prefetch={false}>Home</Link><Link href="/pricing" prefetch={false}>Pricing</Link></footer>
      <Modal open={signIn} onClose={() => setSignIn(false)} title="Sign in to save your progress"
        description="Track your own chapters in Progress after signing in. Changes in this tour are temporary.">
        <div className={styles.controls}>
          <Button variant="secondary" onClick={() => setSignIn(false)}>Keep exploring</Button>
          <Button asChild><Link href="/login?next=%2Fprogress" prefetch={false}>Sign in</Link></Button>
        </div>
      </Modal>
    </div>
  </StudentContextProvider>;
}
