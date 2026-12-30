"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { ResourcesPreview } from "@/app/(student)/resources-preview/resources-preview";
import type { Material } from "@/lib/resources/material-rows";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { AdaptiveGrid } from "@/components/ui/layout";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs } from "@/components/ui/tabs";
import styles from "./public-showcase.module.css";

export type ShowcaseCatalog = { level: string; name: string; groups: { id: string; name: string }[]; subjects: { id: string; title: string; groupId: string; chapters: { id: string; number: string; title: string; units: { id: string; number: string; title: string }[] }[] }[] };
export type ShowcaseResource = Material;
type DemoState = { done: string[]; toggle: (id: string) => void; reset: () => void };
const tools = [
  { id: "planner", label: "Planner", icon: "calendar", title: "Make time for every chapter.", text: "Organise your day around study goals, revisions and practice.", link: "/dashboard" },
  { id: "progress", label: "Progress", icon: "checklist", title: "See the syllabus take shape.", text: "Track completion and revision milestones as you work through chapters.", link: "/progress" },
  { id: "practice", label: "Practice", icon: "book", title: "Learn by doing.", text: "Explore a question, check your answer and keep working at your own pace.", link: "/practice" },
  { id: "tests", label: "Tests", icon: "timer", title: "Build exam confidence.", text: "Choose your scope, see the timer in action and submit a sample attempt.", link: "/tests" },
  { id: "resources", label: "Resources", icon: "folder", title: "Find the right study material.", text: "Search verified question papers, revision material and mock tests.", link: "/resources" },
  { id: "notes", label: "Notes", icon: "notes", title: "Make revision your own.", text: "Write notes, draw and insert an accounting format.", link: "/dashboard" },
  { id: "files", label: "My Files", icon: "folder", title: "Keep all your study work accessible.", text: "Browse folders and preview files.", link: "/dashboard" },
  { id: "analytics", label: "Analytics", icon: "chart", title: "Understand your study activity.", text: "See your demo progress and focus sessions update.", link: "/dashboard" },
  { id: "focus", label: "Pomodoro", icon: "timer", title: "Focus on one session at a time.", text: "Start a study timer, pause and take a break.", link: "/dashboard" },
] as const satisfies readonly { id: string; label: string; icon: IconName; title: string; text: string; link: string }[];

const sampleQuestions = [
  { prompt: "A machine costs ₹1,00,000, has no residual value and a useful life of 5 years. What is annual straight-line depreciation?", options: ["₹10,000", "₹20,000", "₹25,000"], correct: 1, explanation: "₹1,00,000 ÷ 5 = ₹20,000 per year." },
  { prompt: "A business buys inventory for ₹8,000 and pays freight of ₹500 to bring it to its location. What is its purchase cost?", options: ["₹7,500", "₹8,000", "₹8,500"], correct: 2, explanation: "Purchase cost includes the directly attributable freight: ₹8,500." },
];
function ProgressDemo({ catalogs, state }: { catalogs: ShowcaseCatalog[]; state: DemoState }) {
  const [level, setLevel] = useState(catalogs.find(c => c.level === "intermediate")?.level ?? catalogs[0]?.level ?? "");
  const [group, setGroup] = useState("all");
  const [subjectId, setSubjectId] = useState("");
  const [page, setPage] = useState(0);
  const catalog = catalogs.find(c => c.level === level);
  const subjects = catalog?.subjects.filter(s => group === "all" || s.groupId === group) ?? [];
  const subject = subjects.find(s => s.id === subjectId) ?? subjects[0];
  const rows = subject?.chapters.flatMap(c => c.units.length ? c.units : [c]) ?? [];
  const count = rows.filter(r => state.done.includes(r.id)).length;
  const chapters = subject?.chapters ?? [];
  const pages = Math.max(1, Math.ceil(chapters.length / 5));
  const row = (r: { id: string; title: string; number: string }) => <label className={styles.chapter} key={r.id}><input type="checkbox" checked={state.done.includes(r.id)} onChange={() => state.toggle(r.id)} /><span className={styles.chapterCode}>{r.number}</span><span>{r.title}</span>{state.done.includes(r.id) && <Icon name="check" size="control" />}</label>;
  return <div className={styles.progressStack}>
    <div className={styles.demoHeading}><div><small>Published syllabus · demo activity</small><h3>Syllabus tracker</h3></div><strong className={styles.bigNumber}>{rows.length ? Math.round(count / rows.length * 100) : 0}%</strong></div>
    {!catalogs.length ? <p role="status">The published catalogue is temporarily unavailable. <Link href="/progress">Open the syllabus tracker</Link>.</p> : <>
      <div className={styles.filterGrid}>
        <label>Course<select value={level} onChange={e => { setLevel(e.target.value); setGroup("all"); setSubjectId(""); setPage(0); }}>{catalogs.map(c => <option key={c.level} value={c.level}>{c.name}</option>)}</select></label>
        <label>Group<select value={group} onChange={e => { setGroup(e.target.value); setSubjectId(""); setPage(0); }}><option value="all">All groups</option>{catalog?.groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</select></label>
        <label>Subject<select value={subject?.id ?? ""} onChange={e => { setSubjectId(e.target.value); setPage(0); }}>{subjects.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}</select></label>
      </div>
      <Progress label={count + " of " + rows.length + " syllabus units complete"} value={count} max={Math.max(1, rows.length)} showValue />
      <div className={styles.progressRows}>{chapters.slice(page * 5, page * 5 + 5).map((c,i) => c.units.length ? <details key={c.id} className={styles.unitGroup} open={i === 0}><summary><span>{c.number} · {c.title}</span><small>{c.units.filter(u => state.done.includes(u.id)).length}/{c.units.length}</small></summary><div className={styles.chapterTree}>{c.units.map(row)}</div></details> : row(c))}</div>
      {!chapters.length && <p role="status">No published chapters in this selection.</p>}
      {pages > 1 && <div className={styles.controls}><Button variant="secondary" disabled={page === 0} onClick={() => setPage(p => p - 1)}>Previous chapters</Button><small>{page + 1} / {pages}</small><Button variant="secondary" disabled={page + 1 >= pages} onClick={() => setPage(p => p + 1)}>Next chapters</Button></div>}
      <Button variant="ghost" onClick={state.reset}>Reset demo progress</Button>
    </>}
  </div>;
}
function PlannerDemo() {
  const [day, setDay] = useState(0);
  const [tasks, setTasks] = useState([0, 0, 1]);
  const days = ["Today", "Tomorrow", "Day 3"];
  return <div className={styles.demoStack}>
    <div className={styles.demoHeading}><div><small>Study schedule</small><h3>Make a plan</h3></div><Icon name="calendar" size="hero" /></div>
    <div className={styles.controls}>{days.map((label, i) => <Button key={label} variant={day === i ? "primary" : "secondary"} aria-pressed={day === i} onClick={() => setDay(i)}>{label}</Button>)}</div>
    {["Accounting standards", "Taxation practice", "Law revision"].map((task, i) => tasks[i] === day && <div key={task} className={styles.scheduleRow}><span><strong>{task}</strong><small>45 min study session</small></span><Button variant="ghost" onClick={() => setTasks(old => old.map((d, index) => index === i ? (day + 1) % 3 : d))}>Move to {days[(day + 1) % 3]}</Button></div>)}
    {!tasks.includes(day) && <p>No sample sessions scheduled for this day.</p>}
    <Progress label="Sessions planned" value={tasks.filter(d => d === day).length} max={3} showValue />
  </div>;
}
function PracticeDemo() {
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const question = sampleQuestions[index];
  const go = (next: number) => { setIndex(next); setAnswer(null); setRevealed(false); };
  return <div className={styles.demoStack}>
    <div className={styles.demoHeading}><div><small>Practice · sample question</small><h3>Question {index + 1} of {sampleQuestions.length}</h3></div><Icon name="book" size="hero" /></div>
    <p className={styles.question}>{question.prompt}</p>
    <fieldset className={styles.options}><legend className={styles.srOnly}>Choose one answer</legend>{question.options.map((option, i) => <label className={styles.option} key={option}><input type="radio" name={"practice-" + index} checked={answer === i} onChange={() => { setAnswer(i); setRevealed(false); }} />{option}</label>)}</fieldset>
    {revealed && <div className={styles.feedback} role="status"><strong>{answer === question.correct ? "Correct!" : "Answer: " + question.options[question.correct]}</strong><p>{question.explanation}</p></div>}
    <div className={styles.controls}><Button variant="secondary" onClick={() => setRevealed(true)}>Show answer</Button><Button variant="ghost" disabled={index === 0} onClick={() => go(index - 1)}>Previous</Button><Button disabled={index === sampleQuestions.length - 1} onClick={() => go(index + 1)}>Next</Button></div>
  </div>;
}
function TestDemo() {
  const [scope, setScope] = useState("Chapter-wise");
  const [phase, setPhase] = useState<"setup" | "running" | "submitted">("setup");
  const [deadline, setDeadline] = useState(0);
  const [remaining, setRemaining] = useState(60);
  const [answer, setAnswer] = useState<number | null>(null);
  useEffect(() => {
    if (phase !== "running") return;
    const tick = () => { const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); setRemaining(seconds); if (seconds === 0) setPhase("submitted"); };
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [phase, deadline]);
  return <div className={styles.demoStack}><div className={styles.demoHeading}><div><small>Strict test · isolated demo</small><h3>{phase === "setup" ? "Configure a sample test" : phase === "running" ? "Test in progress" : "Attempt submitted"}</h3></div><Icon name="timer" size="hero" /></div>
    {phase === "setup" ? <><div className={styles.controls}>{["Chapter-wise", "Full subject", "Custom"].map(s => <Button key={s} variant={scope === s ? "primary" : "secondary"} aria-pressed={scope === s} onClick={() => setScope(s)}>{s}</Button>)}</div><p>One illustrative question · 60-second demonstration · no answer revealed during the test.</p><Button onClick={() => { setAnswer(null); setRemaining(60); setDeadline(Date.now() + 60000); setPhase("running"); }}>Start demo test</Button></> : phase === "running" ? <><div className={styles.countdown} aria-label="Remaining time">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</div><Progress label="Time remaining" value={remaining} max={60} /><p className={styles.question}>{sampleQuestions[1].prompt}</p><fieldset className={styles.options}><legend className={styles.srOnly}>Select an answer</legend>{sampleQuestions[1].options.map((option, i) => <label className={styles.option} key={option}><input type="radio" name="test-answer" checked={answer === i} onChange={() => setAnswer(i)} />{option}</label>)}</fieldset><Button onClick={() => setPhase("submitted")}>Submit demo attempt</Button></> : <><div className={styles.feedback} role="status"><strong>{answer === sampleQuestions[1].correct ? "1 / 1 correct" : "0 / 1 correct"}</strong><p>{sampleQuestions[1].explanation}</p></div><Button variant="secondary" onClick={() => setPhase("setup")}>Try another demo</Button></>}
  </div>;
}
function ResourceDemo({ resources }: { resources: ShowcaseResource[] }) {
  return <div className={styles.resourceWindow}><ResourcesPreview materials={resources} initialLevel="intermediate" initialParams={{ category: "pyq" }} demo /></div>;
}

/** Each scene enters once. Scrolling never changes the active user's account or traps the page. */
function useTourReveal(ref: RefObject<HTMLDivElement | null>, enabled: boolean, onEnter?: () => void) {
  const [seen, setSeen] = useState(false);
  const interacted = useRef(false);
  useEffect(() => {
    const node = ref.current;
    if (!enabled || seen || !node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      setSeen(true);
      if (!interacted.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches && document.documentElement.dataset.reduceMotion !== "true") onEnter?.();
    }, { rootMargin: "0px 0px -18% 0px", threshold: 0.12 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, enabled, seen, onEnter]);
  return { seen, touch: () => { interacted.current = true; } };
}

function TourScene({ id, title, description, children, enabled, onEnter, hint }: {
  id: string; title: string; description: string; children: ReactNode; enabled: boolean; onEnter?: () => void; hint?: string;
}) {
  const revealRef = useRef<HTMLDivElement>(null);
  const { seen, touch } = useTourReveal(revealRef, enabled, onEnter);
  return <section id={id} className={styles.tourSection} aria-labelledby={id + "-title"}>
    <div ref={revealRef} className={styles.scene} data-revealed={seen || undefined} onPointerDownCapture={touch} onKeyDownCapture={touch}>
      <div className={styles.sceneHeader}><div className={styles.sectionHeading}><h2 id={id + "-title"}>{title}</h2><p>{description}</p></div>{hint && <span className={styles.sceneHint}><Icon name="sparkles" size="control" />{hint}</span>}</div>
      <div className={styles.productWindow}><div className={styles.windowBar}><span className={styles.windowBrand}><BrandLogo decorative placement="publicNavigation" /> CA Progress</span><span className={styles.demoTag}>Interactive demo</span></div>{children}</div>
    </div>
  </section>;
}

function NotesDemo({ auto }: { auto: boolean }) {
  const [note, setNote] = useState("Revision notes\n\nAssets = Liabilities + Equity");
  const [format, setFormat] = useState(false);
  const changed = useRef(false);
  useEffect(() => { if (auto && !changed.current) queueMicrotask(() => { if (!changed.current) setFormat(true); }); }, [auto]);
  const [amount, setAmount] = useState("1000");
  const [eraser, setEraser] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const history = useRef<ImageData[]>([]);
  const [canUndo, setCanUndo] = useState(false);
  const point = (e: PointerEvent<HTMLCanvasElement>) => { const rect = e.currentTarget.getBoundingClientRect(); return [(e.clientX - rect.left) * e.currentTarget.width / rect.width, (e.clientY - rect.top) * e.currentTarget.height / rect.height] as const; };
  const begin = (e: PointerEvent<HTMLCanvasElement>) => { const c = e.currentTarget; const ctx = c.getContext("2d"); if (!ctx) return; history.current = [...history.current.slice(-9), ctx.getImageData(0, 0, c.width, c.height)]; setCanUndo(true); c.setPointerCapture(e.pointerId); drawing.current = true; const [x,y] = point(e); ctx.globalCompositeOperation = eraser ? "destination-out" : "source-over"; ctx.strokeStyle = getComputedStyle(c).color; ctx.lineWidth = eraser ? 24 : 3; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(x + 0.1,y); ctx.stroke(); };
  const move = (e: PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const ctx = e.currentTarget.getContext("2d"); if (!ctx) return; const [x,y] = point(e); ctx.lineTo(x,y); ctx.stroke(); };
  const undo = () => { const prev = history.current.pop(); if (prev) canvas.current?.getContext("2d")?.putImageData(prev, 0, 0); setCanUndo(history.current.length > 0); };
  return <div className={styles.editorWindow} onPointerDownCapture={() => { changed.current = true; }} onKeyDownCapture={() => { changed.current = true; }}><div className={styles.editorTop}><Icon name="notes" /><strong>Advanced Accounting</strong><small>Revision notebook · Unsaved demo notebook</small></div>
    <div className={styles.editorToolbar}><Button variant={!eraser ? "primary" : "secondary"} aria-pressed={!eraser} onClick={() => setEraser(false)}><Icon name="pencil" /> Pen</Button><Button variant={eraser ? "primary" : "secondary"} aria-pressed={eraser} onClick={() => setEraser(true)}><Icon name="erase" /> Eraser</Button><Button variant="secondary" disabled={!canUndo} onClick={undo}><Icon name="undo" /> Undo ink</Button><Button variant="secondary" aria-pressed={format} onClick={() => setFormat(v => !v)}><Icon name="table" /> {format ? "Hide format" : "Add format"}</Button></div>
    <div className={styles.notebookWorkspace}><aside className={styles.pageRail} aria-label="Notebook pages"><div className={styles.pageThumb}><Icon name="file-note" size="large" /><span>1</span></div></aside><div className={styles.notebookPaper}><label className={styles.notebookLabel}><span className={styles.srOnly}>Write a note</span><textarea value={note} onChange={e => setNote(e.target.value)} rows={3} /></label><canvas className={styles.ink} ref={canvas} width={640} height={220} role="img" aria-label="Freehand drawing area; text note above is also editable" onPointerDown={begin} onPointerMove={move} onPointerUp={() => { drawing.current = false; }} onPointerCancel={() => { drawing.current = false; }} />
    {format && <div className={styles.paper}><strong>Ledger format</strong><div className={styles.scheduleRow}><span>Cash account</span><Input aria-label="Debit amount" type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} /></div><div className={styles.scheduleRow}><span>Total debit</span><strong>₹{Number(amount || "0").toLocaleString("en-IN")}</strong></div></div>}
    <div className={styles.notebookFoot}><BrandLogo decorative placement="publicNavigation" /><small>CA Progress</small></div></div></div><small className={styles.editorStatus}>Page 1 · Use pen, text or format. Changes stay in this demo.</small>
  </div>;
}
function WorkspaceDemo({ catalogs, state, active, setActive, enabled, onEnter }: { catalogs: ShowcaseCatalog[]; state: DemoState; active: string; setActive: (value: string) => void; enabled: boolean; onEnter: () => void }) {
  const revealRef = useRef<HTMLDivElement>(null);
  const { seen, touch } = useTourReveal(revealRef, enabled, onEnter);
  const chosen = tools.find(t => t.id === active) ?? tools[1];
  return <section className={styles.workspace} id="demo" aria-labelledby="demo-heading"><div ref={revealRef} className={styles.workspaceInner} data-revealed={seen || undefined} onPointerDownCapture={touch} onKeyDownCapture={touch}><h2 className={styles.srOnly} id="demo-heading">Try the interactive workspace</h2>
    <div className={styles.windowBar}><span className={styles.windowBrand}><BrandLogo decorative placement="publicNavigation" /> CA Progress</span><span className={styles.demoTag}>Interactive demo</span></div>
    <Tabs ariaLabel="Explore CA Progress features" value={active} onValueChange={setActive} items={tools.slice(0,4).map(t => ({ value: t.id, label: t.label, content: <div className={styles.demoPanel} role="region" aria-label={t.label + " demo content"} tabIndex={0}>{t.id === "progress" ? <ProgressDemo catalogs={catalogs} state={state} /> : t.id === "planner" ? <PlannerDemo /> : t.id === "practice" ? <PracticeDemo /> : <TestDemo />}</div> }))} />
    <div className={styles.workspaceFooter}><span><Icon name={chosen.icon} /> {chosen.text}</span><Button asChild variant="ghost"><Link href={chosen.link}>Open workspace <Icon name="arrow" /></Link></Button></div>
  </div></section>;
}
function Ecosystem({ setActive }: { setActive: (value: string) => void }) {
  const [selected, setSelected] = useState<(typeof tools)[number]>(tools[0]);
  return <div className={styles.ecosystem}>
    <div className={styles.ecosystemHub}><BrandLogo decorative placement="publicNavigation" /><strong>CA Progress</strong><small>Your study workspace</small></div>
    <div className={styles.ecosystemNodes}>{tools.map(t => <Button key={t.id} variant={selected.id === t.id ? "primary" : "secondary"} aria-pressed={selected.id === t.id} onClick={() => setSelected(t)}><Icon name={t.icon} /> {t.label}</Button>)}</div>
    <div className={styles.ecosystemDetail} aria-live="polite"><Icon name={selected.icon} size="hero" /><h3>{selected.title}</h3><p>{selected.text}</p><Button asChild variant="ghost"><a href={tools.slice(0,4).some(t => t.id === selected.id) ? "#demo" : "#" + selected.id} onClick={() => { if (tools.slice(0,4).some(t => t.id === selected.id)) setActive(selected.id); }}>Try the workspace <Icon name="arrow" /></a></Button></div>
  </div>;
}
function FilesDemo({ auto }: { auto: boolean }) {
  const [grid, setGrid] = useState(false);
  const [folder, setFolder] = useState("My Files");
  const [file, setFile] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const touched = useRef(false);
  useEffect(() => { if (auto && !touched.current) queueMicrotask(() => { if (!touched.current) setFolder("Accounting"); }); }, [auto]);
  const files = folder === "My Files" ? [{ name: "Accounting", icon: "folder" }, { name: "Law", icon: "folder" }, { name: "Revision notes", icon: "file-note" }] as const : folder === "Accounting" ? [{ name: "Practice worksheet", icon: "file-spreadsheet" }, { name: "Sample question paper", icon: "file-pdf" }] as const : [{ name: "Law revision notes", icon: "file-note" }] as const;
  return <div className={styles.fileWorkspace} onPointerDownCapture={() => { touched.current = true; }} onKeyDownCapture={() => { touched.current = true; }}><div className={styles.demoHeading}><h3>My Files</h3><div className={styles.controls}><Button variant={!grid ? "primary" : "secondary"} aria-label="List view" aria-pressed={!grid} onClick={() => setGrid(false)}><Icon name="list" /></Button><Button variant={grid ? "primary" : "secondary"} aria-label="Grid view" aria-pressed={grid} onClick={() => setGrid(true)}><Icon name="layout-grid" /></Button></div></div>
    <div className={styles.fileToolbar}><Input aria-label="Search demo files" placeholder="Search files" leading={<Icon name="search" />} value={query} onChange={e => setQuery(e.target.value)} /><div className={styles.controls}>{folder !== "My Files" && <Button variant="ghost" onClick={() => { setFolder("My Files"); setFile(null); }}><Icon name="chevronLeft" /> My Files</Button>}<strong>{folder}</strong></div></div><div className={styles.fileBody}><aside className={styles.fileRail}><Button variant="ghost" onClick={() => { setFolder("My Files"); setFile(null); setQuery(""); }}><Icon name="folder" /> My Files</Button><Button variant="ghost" aria-label="Open Accounting from sidebar" onClick={() => { setFolder("Accounting"); setFile(null); setQuery(""); }}><Icon name="folder" /> Accounting</Button><Button variant="ghost" aria-label="Open Law from sidebar" onClick={() => { setFolder("Law"); setFile(null); setQuery(""); }}><Icon name="folder" /> Law</Button></aside><div className={grid ? styles.fileGrid : styles.demoStack}>{files.filter(f => f.name.toLowerCase().includes(query.toLowerCase())).map(f => <Button key={f.name} aria-label={f.name} variant="secondary" aria-expanded={f.icon === "folder" ? undefined : file === f.name} className={styles.fileButton} onClick={() => { if (f.icon === "folder") { setFolder(f.name); setFile(null); } else setFile(v => v === f.name ? null : f.name); }}><Icon name={f.icon} size="large" /><span>{f.name}<small>{f.icon === "folder" ? "Folder" : "Sample document"}</small></span></Button>)}</div>
    {file && <div className={styles.paper} role="status"><small>Preview · sample data</small><h3>{file}</h3><p>{file === "Practice worksheet" ? "Account | Debit | Credit" : "A demonstration of the file preview experience."}</p><Button variant="ghost" onClick={() => setFile(null)}>Close preview</Button></div>}</div><small>Example files only. No private files or PDFs open.</small></div>;
}
/** Numeric animation uses the same duration as the central emphasis transition. */
function useTourCounter(value: number, animate: boolean) {
  const [display, setDisplay] = useState(0);
  const previous = useRef(0);
  useEffect(() => {
    if (!animate) return;
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--motion-emphasis").trim();
    const duration = Math.max(1, parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000) || 1);
    const from = previous.current;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const fraction = Math.min(1, (now - start) / duration);
      const next = Math.round(from + (value - from) * fraction);
      previous.current = next;
      setDisplay(next);
      if (fraction < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, animate]);
  return animate ? display : value;
}
function AnalyticsDemo({ catalogs, done, sessions, focusSeconds, animate }: { catalogs: ShowcaseCatalog[]; done: string[]; sessions: number; focusSeconds: number; animate: boolean }) {
  const rows = catalogs.flatMap(c => c.subjects.flatMap(s => s.chapters.flatMap(ch => ch.units.length ? ch.units : [ch])));
  const completed = rows.filter(r => done.includes(r.id)).length;
  const animatedCompleted = useTourCounter(completed, animate);
  const animatedSessions = useTourCounter(sessions, animate);
  const animatedSeconds = useTourCounter(focusSeconds, animate);
  const touched = catalogs.flatMap(c => c.subjects).filter(s => s.chapters.some(ch => (ch.units.length ? ch.units : [ch]).some(r => done.includes(r.id))));
  return <div className={styles.featureDemo}><div className={styles.demoHeading}><div><small>Live activity from this preview</small><h3>Study analytics</h3></div><Icon name="chart" size="hero" /></div>
    <AdaptiveGrid layout="metrics" className={styles.metricGrid}><Card><CardHeader title="Units completed"/><CardBody><strong className={styles.metricValue}>{animatedCompleted}</strong></CardBody></Card><Card><CardHeader title="Focus sessions"/><CardBody><strong className={styles.metricValue}>{animatedSessions}</strong></CardBody></Card><Card><CardHeader title="Focus time"/><CardBody><strong className={styles.metricValue}>{Math.floor(animatedSeconds / 60)}m {animatedSeconds % 60}s</strong></CardBody></Card></AdaptiveGrid>
    {touched.map(s => { const units = s.chapters.flatMap(ch => ch.units.length ? ch.units : [ch]); return <Progress key={s.id} label={s.title} value={units.filter(r => done.includes(r.id)).length} max={Math.max(units.length, 1)} showValue />; })}
    {!touched.length && <p>Mark a unit complete in the syllabus tracker to see subject progress here.</p>}<small>Only activity in this demo is reflected. No personal analytics are loaded.</small>
  </div>;
}
function FocusDemo({ onComplete, auto }: { onComplete: (seconds: number) => void; auto: boolean }) {
  const [duration, setDuration] = useState(1500);
  const [remaining, setRemaining] = useState(1500);
  const [deadline, setDeadline] = useState<number | null>(null);
  const changed = useRef(false);
  useEffect(() => { if (auto && !changed.current) queueMicrotask(() => { if (!changed.current) { setDuration(10); setRemaining(10); setDeadline(Date.now() + 10000); } }); }, [auto]);
  useEffect(() => { if (deadline === null) return; const tick = () => { const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); setRemaining(left); if (left === 0) { window.clearInterval(id); setDeadline(null); if (duration !== 300) onComplete(duration); } }; const id = window.setInterval(tick, 200); return () => window.clearInterval(id); }, [deadline, duration, onComplete]);
  const time = Math.floor(remaining / 60).toString().padStart(2,"0") + ":" + (remaining % 60).toString().padStart(2,"0");
  return <div className={styles.focusWorkspace} onPointerDownCapture={() => { changed.current = true; }} onKeyDownCapture={() => { changed.current = true; }}><div className={styles.demoHeading}><div><small>Study timer</small><h3>Pomodoro</h3></div><Icon name="timer" size="hero" /></div>
    <div className={styles.focusConfig}><strong>Session duration</strong><div className={styles.controls}>{[{ label: "25 min", value: 1500 }, { label: "50 min", value: 3000 }, { label: "5 min break", value: 300 }, { label: "10 sec demo", value: 10 }].map(d => <Button key={d.value} variant={duration === d.value ? "primary" : "secondary"} aria-pressed={duration === d.value} onClick={() => { setDeadline(null); setDuration(d.value); setRemaining(d.value); }}>{d.label}</Button>)}</div></div>
    <div className={styles.focusDial}><div className={styles.timerFace} data-running={deadline !== null || undefined}><svg className={styles.timerRing} viewBox="0 0 100 100" aria-hidden="true"><circle className={styles.ringTrack} cx="50" cy="50" r="46" pathLength="100"/><circle className={styles.ringFill} cx="50" cy="50" r="46" pathLength="100" strokeDasharray="100" strokeDashoffset={100 - (duration - remaining) / duration * 100}/></svg><Icon name="book" size="large" /><strong>{time}</strong><small>{remaining === 0 ? "Session complete" : duration === 300 ? "Break" : "Focus session"}</small></div></div>
    <Progress label="Timer elapsed" value={duration - remaining} max={duration} />
    <div className={styles.controls}><Button onClick={() => { if (deadline !== null) { setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000))); setDeadline(null); } else { const seconds = remaining || duration; setRemaining(seconds); setDeadline(Date.now() + seconds * 1000); } }}>{deadline !== null ? "Pause" : remaining === duration || remaining === 0 ? "Start timer" : "Resume"}</Button><Button variant="secondary" onClick={() => { setDeadline(null); setRemaining(duration); }}>Reset timer</Button></div><small>Try the 10-second demo to see Analytics update on completion.</small>
  </div>;
}
export function PublicShowcase({ catalogs, resources, autoTour = true }: { catalogs: ShowcaseCatalog[]; resources: ShowcaseResource[]; autoTour?: boolean }) {
  const [done, setDone] = useState<string[]>([]);
  const [sessions, setSessions] = useState(0);
  const [focusSeconds, setFocusSeconds] = useState(0);
  const [active, setActive] = useState("progress");
  const [notesAuto, setNotesAuto] = useState(false);
  const [filesAuto, setFilesAuto] = useState(false);
  const [focusAuto, setFocusAuto] = useState(false);
  const [analyticsAuto, setAnalyticsAuto] = useState(false);
  const markDemo = useCallback(() => { const subject = (catalogs.find(c => c.level === "intermediate") ?? catalogs[0])?.subjects[0]; const ids = subject?.chapters.flatMap(c => c.units.length ? c.units : [c]).slice(0,2).map(c => c.id) ?? []; setDone(old => old.length ? old : ids); }, [catalogs]);
  const state: DemoState = { done, toggle: id => setDone(old => old.includes(id) ? old.filter(x => x !== id) : [...old, id]), reset: () => setDone([]) };
  const complete = useCallback((seconds: number) => { setSessions(n => n + 1); setFocusSeconds(n => n + seconds); }, []);
  return <div className={styles.site}>
    <header className={styles.header}><div className={styles.headerInner}><Link href="/home-preview" className={styles.brand}><BrandLogo decorative placement="publicNavigation" /><span>CA Progress</span></Link><nav aria-label="Public navigation" className={styles.nav}><a href="#features">Features</a><a href="#resources">Resources</a><a href="#notes">Notes</a><Link href="/pricing">Pricing</Link><Button asChild variant="secondary"><Link href="/login?next=%2Fdashboard">Sign in</Link></Button></nav></div></header>
    <main className={styles.main}>
      <section className={styles.hero} aria-labelledby="hero-title"><div className={styles.heroCopy}><span className={styles.eyebrow}>The CA study workspace</span><h1 id="hero-title">Your entire CA journey.<br /><span>One connected workspace.</span></h1><p>Plan your studies, track every milestone, practise questions, make notes and prepare for exams — with your work in one place.</p><div className={styles.controls}><Button asChild><Link href="/dashboard">Open workspace <Icon name="arrow" /></Link></Button><Button asChild variant="secondary"><a href="#demo">Try the interactive demo</a></Button></div></div><WorkspaceDemo catalogs={catalogs} state={state} active={active} setActive={setActive} enabled={autoTour} onEnter={markDemo} /></section>
      <section className={styles.section} id="features"><div className={styles.sectionHeading}><span className={styles.eyebrow}>How it fits together</span><h2>From the first chapter to the final revision.</h2><p>Explore the tools that support your preparation. Select a part of the workspace to discover its purpose.</p></div><Ecosystem setActive={setActive} /></section>
      <TourScene id="resources" title="Find the right resource, faster." description="Filter by level, group, subject, attempt or material type. Switch views and build a study list without opening documents." hint="Browse the real library" enabled={autoTour}><ResourceDemo resources={resources} /></TourScene>
      <TourScene id="notes" title="Build notes as you study." description="A notebook-style canvas: write, draw, erase and insert an editable accounting format." hint="Insert a ledger format" enabled={autoTour} onEnter={() => setNotesAuto(true)}><NotesDemo auto={notesAuto} /></TourScene>
      <TourScene id="files" title="Keep your study files together." description="Explore folders, search files, switch views and preview sample file details." hint="Open a subject folder" enabled={autoTour} onEnter={() => setFilesAuto(true)}><FilesDemo auto={filesAuto} /></TourScene>
      <TourScene id="focus" title="Make time for focused study." description="The timer starts a short demonstration when this section comes into view. Pause, reset or choose a full study session." hint="Watch a focus session begin" enabled={autoTour} onEnter={() => setFocusAuto(true)}><FocusDemo onComplete={complete} auto={focusAuto} /></TourScene>
      <TourScene id="analytics" title="See your study effort add up." description="The completed progress units and focus sessions from this tour appear in your demo analytics." hint="Live demo activity" enabled={autoTour} onEnter={() => setAnalyticsAuto(true)}><AnalyticsDemo catalogs={catalogs} done={done} sessions={sessions} focusSeconds={focusSeconds} animate={analyticsAuto} /></TourScene>
      <section className={styles.finalSection}><h2>Ready to build your study routine?</h2><p>Open CA Progress or explore subscription options.</p><div className={styles.controls}><Button asChild><Link href="/dashboard">Open workspace</Link></Button><Button asChild variant="secondary"><Link href="/pricing">View plans and pricing</Link></Button></div></section>
    </main>
    <footer className={styles.footer}><span>CA Progress · Homepage V2 preview</span><Link href="/">Current homepage</Link><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link></footer>
  </div>;
}
