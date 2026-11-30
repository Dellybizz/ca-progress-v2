import type { Metadata } from "next";
import { CommunityHome } from "@/components/community/community-home";
import styles from "./preview.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Community Preview",
  robots: { index: false, follow: false },
};

export default function CommunityPreviewPage() {
  return <div className={styles.preview}><CommunityHome preview /></div>;
}
