"use client";

import { useState, type FormEvent } from "react";
import { Icon } from "@/components/ui/icon";
import { StructuredBlocks } from "@/components/questions/structured-question";
import type { AcademicPart, AcademicQuestion } from "@/lib/academic/question-bank/server.mjs";
import type { AssessmentRating, PracticeAnswer, SelfAssessment, SolutionStatus } from "@/lib/academic/practice-player/service.mjs";
import styles from "./solution.module.css";

const partList = (parts: AcademicPart[]): AcademicPart[] => parts.flatMap(part => [part, ...partList(part.children)]);
const headings: Record<string, string> = {
  "working-note": "Working note",
  "statutory-provision": "Statutory provision",
  "alternative-method": "Alternative method",
  "common-mistake": "Common mistake",
};

export function SolutionPanel({ answer, question, compare, onCompare }: {
  answer: PracticeAnswer; question: AcademicQuestion; compare: boolean; onCompare: () => void;
}) {
  const parts = partList(question.parts);
  const final = answer.blocks.filter(block => block.type === "final-answer");
  const working = answer.blocks.filter(block => block.type !== "final-answer");
  const source = answer.origin === "ca-progress" ? "Verified CA Progress solution" : "Official ICAI suggested answer";
  return <section className={styles.card} aria-labelledby="practice-solution">
    <div className={styles.heading}>
      <h3 id="practice-solution"><Icon name="check" size={19}/>{compare ? "Verified model answer" : "Solution"}</h3>
      <button type="button" aria-pressed={compare} onClick={onCompare}>{compare ? "Close comparison" : "Compare my work"}</button>
    </div>
    <p className={styles.meta}>{question.subject}{question.marksHalf !== null && ` · ${question.marksHalf / 2} marks`}</p>
    <p className={styles.source}><Icon name="notes" size={15}/>{source} · Version {answer.version}</p>
    {answer.coverage === "partial" && <p className={styles.caution}>This verified solution covers part of the question. Some workings, keys or answers may be unavailable.</p>}
    {answer.referenceOnly && <p className={styles.meta}>{answer.reference
      ? "Open the official reference PDF for the full solution." : "An official reference is recorded. Its PDF is currently unavailable here."}</p>}
    <div className={styles.steps}>
      {answer.keys.map(key => {
        const part = parts.find(part => part.key === key.partKey);
        const option = part?.options.find(option => option.key === key.optionKey);
        return part && option && <div className={styles.correct} key={key.partKey}>
          <strong>{part.label} · Correct option {option.label}</strong><StructuredBlocks blocks={option.blocks}/>
        </div>;
      })}
      {working.map((block,index) => <div key={index} className={styles.block}>
        {block.type === "explanation" && /^Step \d+\b/i.test(block.text ?? "") && !block.text?.includes("\n")
          ? <strong>{block.text}</strong>
          : <>{headings[block.type] && <strong>{headings[block.type]}</strong>}<StructuredBlocks blocks={[block]}/></>}
      </div>)}
    </div>
    {final.length > 0 && <div className={styles.final}>
      <span>Final answer</span><div>{final.map((block,index) => <div key={index}><StructuredBlocks blocks={[block]}/></div>)}</div>
    </div>}
    {answer.rubric.length > 0 && <details className={styles.rubric}><summary>Marking rubric</summary><ul>
      {answer.rubric.map(row => <li key={`${row.partKey}:${row.ordinal}`}><span>{parts.find(part => part.key === row.partKey)?.label ?? row.partKey} · {row.criterion}</span><strong>{row.marksHalf / 2} marks</strong></li>)}
    </ul></details>}
    {answer.reference && <div className={styles.pdf}>
      <Icon name="notes" size={19}/><div><a href={answer.reference.href} target="_blank" rel="noopener noreferrer">View full answer PDF</a>
        <small>Verified document · Version {answer.reference.documentVersion}</small></div>
      <a href={`${answer.reference.href}#page=${answer.reference.page}`} target="_blank" rel="noopener noreferrer">Page {answer.reference.page} <Icon name="arrow" size={14}/></a>
    </div>}
  </section>;
}

const availability = {
  unavailable: ["Answer not yet available","This solution is pending preparation or academic verification.","Check again after a verified answer is published."],
  outdated: ["Answer needs an update","The available solution is not current for this session’s target attempt.","Check again after an updated solution is verified."],
  locked: ["Answer reveal is locked","A strict Test is open on your account.","Finish that Test to view Practice solutions."],
} as const;

export function SolutionUnavailable({status,onContinue,canContinue}:{status:SolutionStatus;onContinue:()=>void;canContinue:boolean}) {
  const [title,body,hint]=availability[status];
  return <section className={styles.card} role="status">
    <div className={styles.heading}><h3><Icon name={status==="locked"?"lock":"notes"} size={18}/>{title}</h3></div>
    <p className={styles.meta}>{body}</p>
    <div className={styles.unavailable}><p><Icon name="check" size={15}/>Any saved practice work is still available.</p><p><Icon name="redo" size={15}/>{hint}</p></div>
    <button type="button" className={styles.continue} disabled={!canContinue} onClick={onContinue}>Continue practising <Icon name="arrow" size={16}/></button>
  </section>;
}

const ratings:readonly [AssessmentRating|"",string][] = [
  ["fully_correct","Fully correct"],["mostly_correct","Mostly correct"],["partially_correct","Partially correct"],
  ["incorrect","Incorrect"],["","Not assessed"],
];

export function AssessmentCard({ initial, maxHalf, save }: {
  initial: SelfAssessment|null; maxHalf: number|null;
  save: (values: SelfAssessment & {revisionRequested:boolean}) => Promise<void>;
}) {
  const [rating,setRating]=useState<AssessmentRating|"">(initial?.rating??"");
  const [marks,setMarks]=useState(initial?.marksHalf==null?"":String(initial.marksHalf/2));
  const [confidence,setConfidence]=useState(initial?.confidence==null?"":String(initial.confidence));
  const [revision,setRevision]=useState(false);
  const [pending,setPending]=useState(false);
  const [message,setMessage]=useState("");
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setMessage("");
    try {
      await save({rating:rating||null,marksHalf:marks===""?null:Number(marks)*2,
        confidence:confidence===""?null:Number(confidence),revisionRequested:revision});
      setMessage(revision?"Assessment saved and question added to My Revision.":"Assessment saved.");
      setRevision(false);
    } catch(error) {
      setMessage(error instanceof Error ? error.message : "Assessment could not be saved.");
    } finally {
      setPending(false);
    }
  }
  return <form className={styles.card} onSubmit={submit}>
    <fieldset className={styles.assessment} disabled={pending}>
      <legend>How did you perform?</legend><p className={styles.meta}>Compare your answer with the verified solution. This step is optional.</p>
      {ratings.map(([value,label]) => <label key={label} className={styles.radio}><input type="radio" name="assessment-rating" value={value} checked={rating===value} onChange={()=>setRating(value)}/>{label}</label>)}
      <div className={styles.fields}>
        {maxHalf!==null && <label>Self-awarded marks<input type="number" inputMode="decimal" min={0} max={maxHalf/2} step={0.5} value={marks}
          placeholder={`Out of ${maxHalf/2}`} onChange={event=>setMarks(event.target.value)}/></label>}
        <label>Confidence<select value={confidence} onChange={event=>setConfidence(event.target.value)}>
          <option value="">Not rated</option>{[1,2,3,4,5].map(value=><option key={value} value={value}>{value} of 5</option>)}
        </select></label>
      </div>
      <label className={styles.radio}><input type="checkbox" checked={revision} onChange={event=>setRevision(event.target.checked)}/>Add this question to my revision queue</label>
      <button type="submit" className={styles.continue}>{pending?"Saving…":"Save assessment"}</button>
    </fieldset>
    <p className={styles.meta}>Your self-assessment stays separate from evaluated accuracy.</p>
    {message && <p role="status">{message}</p>}
  </form>;
}
