"use client";

import Link from "next/link";
import styles from "@/components/practice/practice.module.css";

export default function PracticeError({ reset }: { reset: () => void }) {
  return <section className={styles.overview}>
    <h1>Practice is temporarily unavailable</h1>
    <p role="status">Check your connection and try loading this page again.</p>
    <div className={styles.recovery}>
      <button type="button" onClick={reset}>Try again</button>
      <Link href="/practice">Practice overview</Link>
    </div>
  </section>;
}
