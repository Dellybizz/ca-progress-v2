"use client";

import Link from "next/link";
import { useState } from "react";
import type { StudyAnalytics } from "@/lib/study/types";
import { formatStudyDuration } from "./study-duration";
import styles from "./analytics-preview.module.css";

const shortDay = new Intl.DateTimeFormat("en-IN", { month: "short", day: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en-IN", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" });

export function StudyTrend({ daily, total, sessions, streak }: { daily: StudyAnalytics["daily"]; total: number; sessions: number; streak: number }) {
  const [selectedDate, setSelectedDate] = useState<string>();
  const selected = daily.find((day) => day.date === selectedDate);
  const max = Math.max(1, ...daily.map((day) => day.seconds));

  return (
    <section className={styles.trend} aria-labelledby="study-time-heading">
      <header>
        <h2 id="study-time-heading">Study time</h2>
        <span>Last 7 days</span>
      </header>
      <div className={styles.totals}>
        <strong>{formatStudyDuration(total)}</strong>
        <span>{sessions} {sessions === 1 ? "session" : "sessions"} · {streak}-day streak</span>
      </div>
      {daily.length ? <>
        <div className={styles.chart} role="group" aria-label="Study time by date">
          {daily.map((day) => {
            const date = new Date(day.date + "T00:00:00Z");
            return (
              <button key={day.date} type="button" aria-pressed={selected?.date === day.date}
                aria-label={`${longDay.format(date)}, ${formatStudyDuration(day.seconds)}`}
                onClick={() => setSelectedDate(day.date)}>
                <span className={styles.bar}><span style={{ height: `${100 * day.seconds / max}%` }} /></span>
                <span>{shortDay.format(date)}</span>
              </button>
            );
          })}
        </div>
        <p className={styles.chartDetail} aria-live="polite">{selected
          ? `${longDay.format(new Date(selected.date + "T00:00:00Z"))} · ${formatStudyDuration(selected.seconds)}`
          : "Select a date for its total."}</p>
      </> : <div className={styles.empty}>
        <span>{sessions ? "No study time recorded in these sessions." : "No study sessions in this period."}</span>
        <Link href="/study/preview">Open Study →</Link>
      </div>}
    </section>
  );
}
