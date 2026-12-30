"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Tabs } from "@/components/ui/tabs";
import styles from "./public-showcase.module.css";

const chapters = [
  { name: "Accounting Policies", code: "AS 1" },
  { name: "Cash Flow Statements", code: "AS 3" },
  { name: "Inventories", code: "AS 2" },
  { name: "Property, Plant and Equipment", code: "AS 10" },
];
const levels = ["Foundation", "Intermediate", "Final"] as const;
const subjects = {
  Foundation: ["Accounting", "Business Laws", "Quantitative Aptitude", "Business Economics"],
  Intermediate: ["Advanced Accounting", "Corporate and Other Laws", "Taxation", "Cost and Management Accounting", "Auditing and Ethics", "Financial Management and Strategic Management"],
  Final: ["Financial Reporting", "Advanced Financial Management", "Advanced Auditing", "Direct Tax", "Indirect Tax", "Integrated Business Solutions"],
};
const tools = [
  { id: "planner", label: "Planner", icon: "calendar", title: "Make time for every chapter.", text: "Organise your day around study goals, revisions and practice.", link: "/dashboard" },
  { id: "progress", label: "Progress", icon: "checklist", title: "See the syllabus take shape.", text: "Track completion and revision milestones as you work through chapters.", link: "/progress" },
  { id: "practice", label: "Practice", icon: "book", title: "Learn by doing.", text: "Explore a question, check your answer and keep working at your own pace.", link: "/practice" },
  { id: "tests", label: "Tests", icon: "timer", title: "Build exam confidence.", text: "Choose your scope, see the timer in action and submit a sample attempt.", link: "/tests" },
  { id: "resources", label: "Resources", icon: "folder", title: "Find the right study material.", text: "Filter sample question papers, revision material and mock tests.", link: "/resources" },
  { id: "notes", label: "Notes", icon: "notes", title: "Make revision your own.", text: "Try a lightweight notebook demonstration and organise an accounting format.", link: "/dashboard" },
] as const satisfies readonly { id: string; label: string; icon: IconName; title: string; text: string; link: string }[];

const sampleQuestions = [
  { prompt: "A machine costs ₹1,00,000, has no residual value and a useful life of 5 years. What is annual straight-line depreciation?", options: ["₹10,000", "₹20,000", "₹25,000"], correct: 1, explanation: "₹1,00,000 ÷ 5 = ₹20,000 per year." },
  { prompt: "A business buys inventory for ₹8,000 and pays freight of ₹500 to bring it to its location. What is its purchase cost?", options: ["₹7,500", "₹8,000", "₹8,500"], correct: 2, explanation: "Purchase cost includes the directly attributable freight: ₹8,500." },
];
const sampleResources = [
  { name: "Question paper · Sample", kind: "PYQ", period: "September", excerpt: "Illustrative question: Explain the purpose of an accounting policy and give an example." },
  { name: "Revision test paper · Sample", kind: "RTP", period: "May", excerpt: "Illustrative question: Distinguish a cash flow from a non-cash transaction." },
  { name: "Mock test paper · Sample", kind: "MTP", period: "January", excerpt: "Illustrative question: Calculate annual depreciation on an asset costing ₹50,000 over five years." },
];
function ProgressDemo() {
  const [done, setDone] = useState([true, false, false, false]);
  const [open, setOpen] = useState(true);
  const count = done.filter(Boolean).length;
  return <div className={styles.demoStack}>
    <div className={styles.demoHeading}><div><small>Advanced Accounting</small><h3>Syllabus tracker</h3></div><strong className={styles.bigNumber}>{count * 25}%</strong></div>
    <Progress label={count + " of 4 sample units complete"} value={count} max={4} />
    <Button variant="secondary" aria-expanded={open} onClick={() => setOpen(v => !v)}>Accounting standards <Icon name={open ? "chevronDown" : "chevronRight"} /></Button>
    {open && <div className={styles.chapterTree}>{chapters.map((chapter, i) => <label className={styles.chapter} key={chapter.code}><input type="checkbox" checked={done[i]} onChange={e => setDone(old => old.map((v, j) => j === i ? e.target.checked : v))} /><span className={styles.chapterCode}>{chapter.code}</span><span>{chapter.name}</span>{done[i] && <Icon name="check" size="small" />}</label>)}</div>}
    <Button variant="ghost" onClick={() => setDone([true, false, false, false])}>Reset demo</Button>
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
function ResourceDemo() {
  const [kind, setKind] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number | null>(null);
  const filtered = sampleResources.map((r, i) => ({ ...r, i })).filter(r => (kind === "All" || r.kind === kind) && (r.name + " " + r.period).toLowerCase().includes(search.toLowerCase()));
  return <div className={styles.demoStack}><div className={styles.demoHeading}><div><small>Sample library</small><h3>Find study resources</h3></div><Icon name="folder" size="hero" /></div>
    <Input label="Search sample resources" value={search} onChange={e => { setSearch(e.target.value); setSelected(null); }} leading={<Icon name="search" />} placeholder="Search by name or month" />
    <div className={styles.controls}>{["All", "PYQ", "RTP", "MTP"].map(k => <Button key={k} variant={kind === k ? "primary" : "secondary"} aria-pressed={kind === k} onClick={() => { setKind(k); setSelected(null); }}>{k}</Button>)}</div>
    {filtered.map(r => <Button key={r.i} variant="secondary" className={styles.fileButton} aria-expanded={selected === r.i} onClick={() => setSelected(v => v === r.i ? null : r.i)}><Icon name="file-pdf" /> {r.name} <Icon name="chevronRight" /></Button>)}
    {!filtered.length && <p role="status">No matching sample resources.</p>}
    {selected !== null && <div className={styles.paper}><small>Illustrative preview · not an official ICAI paper</small><h3>{sampleResources[selected].name}</h3><p>{sampleResources[selected].excerpt}</p></div>}
  </div>;
}
function NotesDemo() {
  const [note, setNote] = useState("Revision notes\n\nAssets = Liabilities + Equity");
  const [format, setFormat] = useState(false);
  const [amount, setAmount] = useState("1000");
  return <div className={styles.demoStack}><div className={styles.demoHeading}><div><small>Notebook · local demo</small><h3>Make it your own</h3></div><Icon name="notes" size="hero" /></div>
    <div className={styles.controls}><Button variant="secondary" aria-pressed={format} onClick={() => setFormat(v => !v)}><Icon name="table" /> {format ? "Hide format" : "Add format"}</Button><Button variant="ghost" onClick={() => setNote("")}><Icon name="erase" /> Clear text</Button></div>
    <label className={styles.notebookLabel}>Sample note<textarea value={note} onChange={e => setNote(e.target.value)} rows={5} /></label>
    {format && <div className={styles.paper}><strong>Ledger format</strong><div className={styles.scheduleRow}><span>Cash account</span><Input aria-label="Debit amount" type="number" min={0} value={amount} onChange={e => setAmount(e.target.value)} /></div><div className={styles.scheduleRow}><span>Total debit</span><strong>₹{Number(amount || "0").toLocaleString("en-IN")}</strong></div></div>}
    <small>Text and format demonstration only; the full notebook opens in the workspace.</small>
  </div>;
}
const demos = { planner: PlannerDemo, progress: ProgressDemo, practice: PracticeDemo, tests: TestDemo, resources: ResourceDemo, notes: NotesDemo };

function WorkspaceDemo() {
  const [active, setActive] = useState<string>("progress");
  const chosen = tools.find(t => t.id === active) ?? tools[1];
  return <section className={styles.workspace} id="demo" aria-labelledby="demo-heading"><h2 className={styles.srOnly} id="demo-heading">Try the interactive workspace</h2>
    <div className={styles.windowBar}><span className={styles.windowBrand}><BrandLogo decorative placement="publicNavigation" /> CA Progress</span><span className={styles.demoTag}>Sample workspace</span></div>
    <Tabs ariaLabel="Explore CA Progress features" value={active} onValueChange={setActive} items={tools.map(t => { const Demo = demos[t.id]; return { value: t.id, label: t.label, content: <div className={styles.demoPanel}><Demo /></div> }; })} />
    <div className={styles.workspaceFooter}><span><Icon name={chosen.icon} /> {chosen.text}</span><Button asChild variant="ghost"><Link href={chosen.link}>Open workspace <Icon name="arrow" /></Link></Button></div>
  </section>;
}
function Ecosystem() {
  const [selected, setSelected] = useState<(typeof tools)[number]>(tools[0]);
  return <div className={styles.ecosystem}>
    <div className={styles.ecosystemHub}><BrandLogo decorative placement="publicNavigation" /><strong>CA Progress</strong><small>Your study workspace</small></div>
    <div className={styles.ecosystemNodes}>{tools.map(t => <Button key={t.id} variant={selected.id === t.id ? "primary" : "secondary"} aria-pressed={selected.id === t.id} onClick={() => setSelected(t)}><Icon name={t.icon} /> {t.label}</Button>)}</div>
    <div className={styles.ecosystemDetail} aria-live="polite"><Icon name={selected.icon} size="hero" /><h3>{selected.title}</h3><p>{selected.text}</p><Button asChild variant="ghost"><a href="#demo">Try the workspace <Icon name="arrow" /></a></Button></div>
  </div>;
}
function CourseExplorer() {
  const [level, setLevel] = useState<(typeof levels)[number]>("Intermediate");
  return <div className={styles.course}><div className={styles.controls}>{levels.map(l => <Button key={l} variant={level === l ? "primary" : "secondary"} aria-pressed={level === l} onClick={() => setLevel(l)}>{l}</Button>)}</div><h3>CA {level}</h3><ul className={styles.subjects}>{subjects[level].map(s => <li key={s}><Icon name="book" /><span>{s}</span></li>)}</ul><small>Illustrative course overview; check applicable syllabus and available materials in the workspace.</small></div>;
}
function FilesDemo() {
  const [grid, setGrid] = useState(false);
  const [file, setFile] = useState<string | null>(null);
  const files = [{ name: "Revision notes", icon: "file-note" }, { name: "Practice worksheet", icon: "file-spreadsheet" }, { name: "Sample question paper", icon: "file-pdf" }] as const;
  return <div className={styles.files}><div className={styles.demoHeading}><h3>My Files · sample folder</h3><div className={styles.controls}><Button variant={!grid ? "primary" : "secondary"} aria-label="List view" aria-pressed={!grid} onClick={() => setGrid(false)}><Icon name="list" /></Button><Button variant={grid ? "primary" : "secondary"} aria-label="Grid view" aria-pressed={grid} onClick={() => setGrid(true)}><Icon name="layout-grid" /></Button></div></div><div className={grid ? styles.fileGrid : styles.demoStack}>{files.map(f => <Button key={f.name} variant="secondary" aria-expanded={file === f.name} className={styles.fileButton} onClick={() => setFile(v => v === f.name ? null : f.name)}><Icon name={f.icon} size="large" /> {f.name}</Button>)}</div>{file && <div className={styles.paper} role="status"><small>Preview · sample data</small><h3>{file}</h3><p>{file === "Practice worksheet" ? "Account | Debit | Credit" : "A demonstration of the file preview experience."}</p><Button variant="ghost" onClick={() => setFile(null)}>Close preview</Button></div>}</div>;
}
export function PublicShowcase() {
  return <div className={styles.site}>
    <header className={styles.header}><div className={styles.headerInner}><Link href="/home-preview" className={styles.brand}><BrandLogo decorative placement="publicNavigation" /><span>CA Progress</span></Link><nav aria-label="Public navigation" className={styles.nav}><a href="#features">Features</a><a href="#courses">Courses</a><Link href="/pricing">Pricing</Link><Button asChild variant="secondary"><Link href="/login?next=%2Fdashboard">Sign in</Link></Button></nav></div></header>
    <main className={styles.main}>
      <section className={styles.hero} aria-labelledby="hero-title"><div className={styles.heroCopy}><span className={styles.eyebrow}>The CA study workspace</span><h1 id="hero-title">Your entire CA journey.<br /><span>One connected workspace.</span></h1><p>Plan your studies, track every milestone, practise questions, make notes and prepare for exams — with your work in one place.</p><div className={styles.controls}><Button asChild><Link href="/dashboard">Open workspace <Icon name="arrow" /></Link></Button><Button asChild variant="secondary"><a href="#demo">Try the interactive demo</a></Button></div></div><WorkspaceDemo /></section>
      <section className={styles.section} id="features"><div className={styles.sectionHeading}><span className={styles.eyebrow}>How it fits together</span><h2>From the first chapter to the final revision.</h2><p>Explore the tools that support your preparation. Select a part of the workspace to discover its purpose.</p></div><Ecosystem /></section>
      <section className={styles.section} id="courses"><div className={styles.sectionHeading}><h2>A workspace for your stage of preparation.</h2><p>Explore the course structure and use your workspace to find available tools and materials.</p></div><CourseExplorer /></section>
      <section className={styles.splitSection}><div className={styles.sectionHeading}><span className={styles.eyebrow}>Your personal study space</span><h2>Keep your work together.</h2><p>Organise notes, documents and study files without losing the context of your preparation.</p><Button asChild variant="secondary"><a href="#demo">Explore more demos</a></Button></div><FilesDemo /></section>
      <section className={styles.finalSection}><h2>Ready to build your study routine?</h2><p>Open CA Progress or explore subscription options.</p><div className={styles.controls}><Button asChild><Link href="/dashboard">Open workspace</Link></Button><Button asChild variant="secondary"><Link href="/pricing">View plans and pricing</Link></Button></div></section>
    </main>
    <footer className={styles.footer}><span>CA Progress · Homepage V2 preview</span><Link href="/">Current homepage</Link><Link href="/pricing">Pricing</Link><Link href="/login">Sign in</Link></footer>
  </div>;
}
