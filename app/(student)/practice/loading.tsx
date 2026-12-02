import styles from "@/components/practice/practice.module.css";

export default function PracticeLoading() {
  return <div className={styles.overview} role="status"><header className={styles.heading}><h1>Practice</h1></header>
    <div className={styles.empty}><p>Loading your practice workspace…</p></div>
  </div>;
}
