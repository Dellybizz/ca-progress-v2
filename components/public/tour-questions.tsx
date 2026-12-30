"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "./public-showcase.module.css";

// These are the same illustrative questions used in the original public tour.
const sampleQuestions = [
  { prompt: "A machine costs ₹1,00,000, has no residual value and a useful life of 5 years. What is annual straight-line depreciation?", options: ["₹10,000", "₹20,000", "₹25,000"], correct: 1, explanation: "₹1,00,000 ÷ 5 = ₹20,000 per year." },
  { prompt: "A business buys inventory for ₹8,000 and pays freight of ₹500 to bring it to its location. What is its purchase cost?", options: ["₹7,500", "₹8,000", "₹8,500"], correct: 2, explanation: "Purchase cost includes the directly attributable freight: ₹8,500." },
];

export function TourQuestions({ test = false, onAnswer }: { test?: boolean; onAnswer?: (question: number, correct: boolean) => void }) {
  const group = useId();
  const [index, setIndex] = useState(test ? 1 : 0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const question = sampleQuestions[index];

  function reset(next: number) {
    setIndex(next);
    setAnswer(null);
    setChecked(false);
  }

  return <form className={styles.sample} onSubmit={event => {
    event.preventDefault();
    if (answer === null || checked) return;
    setChecked(true);
    onAnswer?.(index, answer === question.correct);
  }}>
    <p className={styles.sectionLabel}>{test ? "One-question mock" : "Question " + (index + 1) + " of " + sampleQuestions.length}</p>
    <fieldset className={styles.options} disabled={checked}>
      <legend>{question.prompt}</legend>
      {question.options.map((option, choice) => <label className={styles.option} key={option}>
        <input type="radio" name={group} checked={answer === choice} onChange={() => setAnswer(choice)} />
        {option}
      </label>)}
    </fieldset>
    {checked && <div className={styles.feedback} role="status">
      <strong>{answer === question.correct ? "Correct" : "Correct answer: " + question.options[question.correct]}</strong>
      <p>{question.explanation}</p>
    </div>}
    <div className={styles.controls}>
      {!checked && <Button type="submit" disabled={answer === null}>{test ? "Submit attempt" : "Check answer"}</Button>}
      {checked && !test && index < sampleQuestions.length - 1 && <Button type="button" onClick={() => reset(index + 1)}>Next question</Button>}
      {checked && <Button type="button" variant="secondary" onClick={() => reset(test ? 1 : 0)}>{test ? "Try again" : "Restart practice"}</Button>}
    </div>
  </form>;
}
