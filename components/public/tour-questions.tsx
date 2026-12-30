"use client";

import { useEffect, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "./public-showcase.module.css";

// These are the same illustrative questions used in the original public tour.
const sampleQuestions = [
  { prompt: "A machine costs ₹1,00,000, has no residual value and a useful life of 5 years. What is annual straight-line depreciation?", options: ["₹10,000", "₹20,000", "₹25,000"], correct: 1, explanation: "₹1,00,000 ÷ 5 = ₹20,000 per year." },
  { prompt: "A business buys inventory for ₹8,000 and pays freight of ₹500 to bring it to its location. What is its purchase cost?", options: ["₹7,500", "₹8,000", "₹8,500"], correct: 2, explanation: "Purchase cost includes the directly attributable freight: ₹8,500." },
  { prompt: "If current assets are ₹90,000 and current liabilities are ₹30,000, what is the current ratio?", options: ["2:1", "3:1", "4:1"], correct: 1, explanation: "Current ratio = ₹90,000 ÷ ₹30,000 = 3:1." },
];

export function TourQuestions({ test = false, onAnswer }: { test?: boolean; onAnswer?: (question: number, correct: boolean) => void }) {
  const group = useId();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [checked, setChecked] = useState(false);
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(180);
  useEffect(() => {
    if (!deadline || checked) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) setChecked(true);
    };
    const timer = window.setInterval(tick, 250);
    return () => window.clearInterval(timer);
  }, [checked, deadline]);
  const question = sampleQuestions[index];
  const answer = answers[index];
  const total = sampleQuestions.length;
  const score = sampleQuestions.filter((item, i) => answers[i] === item.correct).length;
  const restart = () => { setIndex(0); setAnswers({}); setChecked(false); setDeadline(null); setRemaining(180); };
  if (test && deadline === null) return <div className={styles.sample}>
    <h3>Sample examination</h3>
    <p>Three questions. Three minutes. See your solutions when the test ends.</p>
    <div className={styles.controls}><Button onClick={() => setDeadline(Date.now() + 180_000)}>Start sample test</Button></div>
  </div>;
  return <form className={styles.sample} onSubmit={event => {
    event.preventDefault();
    if (checked || answer === undefined) return;
    if (test && Object.keys(answers).length !== total) return;
    setChecked(true);
    if (!test) onAnswer?.(index, answer === question.correct);
  }}>
    <div className={styles.controls}>
      <p className={styles.sectionLabel}>{test ? "Sample test · " : ""}Question {index + 1} of {total}</p>
      {test && !checked && <span role="timer" aria-label="Time remaining">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, "0")}</span>}
    </div>
    {test && checked ? <div className={styles.feedback} role="status"><strong>Score: {score} / {total}</strong>{sampleQuestions.map((item, i) => <p key={item.prompt}>{i + 1}. {answers[i] === item.correct ? "Correct" : "Correct answer: " + item.options[item.correct]} — {item.explanation}</p>)}</div> : <>
      <fieldset className={styles.options} disabled={checked}>
        <legend>{question.prompt}</legend>
        {question.options.map((option, choice) => <label className={styles.option} key={option}>
          <input type="radio" name={group} checked={answer === choice} onChange={() => setAnswers(previous => ({ ...previous, [index]: choice }))} />{option}
        </label>)}
      </fieldset>
      {!test && checked && <div className={styles.feedback} role="status"><strong>{answer === question.correct ? "Correct" : "Correct answer: " + question.options[question.correct]}</strong><p>{question.explanation}</p></div>}
    </>}
    <div className={styles.controls}>
      {test && !checked && index > 0 && <Button type="button" variant="secondary" onClick={() => setIndex(index - 1)}>Previous question</Button>}
      {test && !checked && index < total - 1 && <Button type="button" disabled={answer === undefined} onClick={() => setIndex(index + 1)}>Next question</Button>}
      {test && !checked && index === total - 1 && <Button type="submit" disabled={Object.keys(answers).length !== total}>Submit attempt</Button>}
      {!test && !checked && <Button type="submit" disabled={answer === undefined}>Check answer</Button>}
      {!test && checked && index < total - 1 && <Button type="button" onClick={() => { setIndex(index + 1); setChecked(false); }}>Next question</Button>}
      {checked && <Button type="button" variant="secondary" onClick={restart}>{test ? "Try again" : "Restart practice"}</Button>}
    </div>
  </form>;
}
