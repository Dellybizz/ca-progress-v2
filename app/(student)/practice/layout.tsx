import type { ReactNode } from "react";
import { PracticeNavigation } from "@/components/practice/navigation";
import styles from "@/components/practice/practice.module.css";

export const metadata = { title: "Practice | CA Progress" };
export const dynamic = "force-dynamic";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  return <div className={styles.layout}><PracticeNavigation/><div className={styles.content}>{children}</div></div>;
}
