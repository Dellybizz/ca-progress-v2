"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import styles from "./unified-setup.module.css";
import { unifiedPracticePolicy as limits } from "@/lib/academic/assessment/unified-practice-policy.mjs";

const modes = [
  ["full", "Full Subject Test", "Cover the whole syllabus in examination format."],
  ["chapter", "Chapter-wise Test", "Focus on one chapter."],
  ["custom", "Custom Test", "Choose chapters, marks and duration."],
] as const;

type Subject = {
  id:string; label:string; level:string; chapters:{id:string;label:string}[];
  chapterMarks:number; chapterMinutes:number;
};

export function UnifiedSetup({ subjects, initialLevel, signedIn }: {
  subjects:Subject[]; initialLevel:string; signedIn:boolean;
}) {
  const router = useRouter();
  const [level,setLevel] = useState(initialLevel);
  const [paper,setPaper] = useState("");
  const [mode,setMode] = useState<(typeof modes)[number][0]>("full");
  const [chapters,setChapters] = useState<string[]>([]);
  const [marks,setMarks] = useState("50");
  const [duration,setDuration] = useState("90");
  const [acknowledged,setAcknowledged] = useState(false);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const request = useRef<{ selection:string; key:string } | null>(null);
  const subject = subjects.find(item => item.id === paper && item.level === level);

  async function start(event:FormEvent) {
    event.preventDefault();
    if (busy || !subject || !acknowledged) return;
    const input = { level, paper, type:mode, chapters, acknowledged, ...(mode==="custom"?{marks:Number(marks),duration:Number(duration)}:{}) };
    const selection = JSON.stringify(input);
    if (request.current?.selection !== selection) request.current = { selection, key:crypto.randomUUID() };
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/academic/unified-practice",{method:"POST",
        headers:{"Content-Type":"application/json","x-ca-unified-practice":"1"},
        body:JSON.stringify({requestId:request.current.key,...input}),
      });
      const result = await response.json();
      if (!response.ok || !result.id) throw Error(result.error || "Unable to start the test.");
      router.push(result.href);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to start the test.");
      setBusy(false);
    }
  }

  return <section className={styles.workspace}>
    <div className={styles.header}><h1>Test Builder</h1><Link href="/practice/history">History</Link></div>
    <form onSubmit={start}>
      <fieldset disabled={busy} className={styles.fields}>
        <div className={styles.selectors}>
          <label>Level<select value={level} onChange={event=>{setLevel(event.target.value);setPaper("");setChapters([]);setError("");}}>
            <option value="foundation">Foundation</option><option value="intermediate">Intermediate</option><option value="final">Final</option>
          </select></label>
          <label>Subject<select value={paper} onChange={event=>{setPaper(event.target.value);setChapters([]);setError("");}}>
            <option value="">Select a subject</option>
            {subjects.filter(item=>item.level===level).map(item=><option key={item.id} value={item.id}>{item.label}</option>)}
          </select></label>
        </div>
        <div className={styles.cards} role="group" aria-label="Test type">
          {modes.map(([id,title,description])=><button key={id} type="button" aria-pressed={mode===id}
            onClick={()=>{setMode(id);setChapters([]);setError("");}}>
            <strong>{title}</strong><span>{description}</span>
          </button>)}
        </div>
        {!subject ? <p>{subjects.some(item=>item.level===level) ? "Select a subject to set up your test." : "Test policies are unavailable for this level."}</p>
          : <div className={styles.setup}>
            {mode==="full" ? <div>
              <p>100 marks · 180 minutes · 30 marks of MCQs and 70 marks of descriptive answers</p>
              <p>{paper.endsWith(".p3")||paper.endsWith(".p6")
                ?"Follow the compulsory questions and choices within each section."
                :"Question 1 is compulsory. Answer four of the remaining five descriptive questions."}</p>
            </div> : mode==="chapter" ? <label>Chapter<select value={chapters[0]??""} required onChange={event=>setChapters(event.target.value?[event.target.value]:[])}>
              <option value="">Select a chapter</option>{subject.chapters.map(chapter=><option key={chapter.id} value={chapter.id}>{chapter.label}</option>)}
            </select></label> : <>
              <fieldset className={styles.checklist}><legend>Chapters</legend>
                {subject.chapters.map(chapter=><label key={chapter.id}><input type="checkbox" checked={chapters.includes(chapter.id)}
                  onChange={event=>setChapters(event.target.checked?[...chapters,chapter.id]:chapters.filter(id=>id!==chapter.id))}/>{chapter.label}</label>)}
              </fieldset>
              <div className={styles.selectors}>
                <label>Marks<input type="number" required min={limits.customMarksMin} max={limits.customMarksMax} step="1" value={marks} onChange={event=>setMarks(event.target.value)}/></label>
                <label>Duration (minutes)<input type="number" required min={limits.customMinutesMin} max={limits.customMinutesMax} value={duration} onChange={event=>setDuration(event.target.value)}/></label>
              </div>
            </>}
            {mode==="chapter"&&<p>{subject.chapterMarks} marks · {subject.chapterMinutes} minutes</p>}
            <p>The timer starts when you select Start test. You can upload handwritten answers before time expires.</p>
            {signedIn&&<label className={styles.acknowledge}><input type="checkbox" checked={acknowledged} onChange={event=>setAcknowledged(event.target.checked)}/>I understand that this is a timed examination.</label>}
            {signedIn ? <button type="submit" disabled={!acknowledged||chapters.length < (mode==="full"?0:1)}>{busy?"Starting…":"Start test"}</button>
              : <Link href="/login?next=%2Fpractice%2Ftest-builder">Sign in to start</Link>}
          </div>}
      </fieldset>
      {error&&<p role="alert">{error}</p>}
    </form>
  </section>;
}
