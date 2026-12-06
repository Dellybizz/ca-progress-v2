import { getServerRuntimeValue } from "@/lib/cloudflare/runtime-env";
import type { ReactNode } from "react";
import { PracticeNavigation } from "@/components/practice/navigation";
import styles from "@/components/practice/practice.module.css";

export const metadata = { title: "Practice | CA Progress" };
export const dynamic = "force-dynamic";

export default function PracticeLayout({ children }: { children: ReactNode }) {
  if (getServerRuntimeValue("CA_UNIFIED_PRACTICE") === "1") return <div className={styles.content}>{children}</div>;
  return <div className={styles.layout}><PracticeNavigation/><div className={styles.content}>{children}</div></div>;
}
