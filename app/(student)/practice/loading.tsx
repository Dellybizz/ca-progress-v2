import { LoadingRegion } from "@/components/ui/skeleton";
import styles from "@/components/practice/practice.module.css";

export default function PracticeLoading() {
  return <LoadingRegion label="Loading your practice workspace" className={styles.overview}><header className={styles.heading}><h1>Practice</h1></header>
    <div className={styles.empty}><p>Loading your practice workspace…</p></div>
  </LoadingRegion>;
}
