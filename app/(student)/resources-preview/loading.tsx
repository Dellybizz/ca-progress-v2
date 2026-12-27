import { AdaptiveGrid } from "@/components/ui/layout";
import styles from "./resources-preview.module.css";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";

export default function ResourcesPreviewLoading() {
  return <main className={styles.page}>
    <h1 className={styles.heading}>Resources</h1>
    <LoadingRegion label="Loading academic resources" className="ca:grid ca:gap-4">
      <Skeleton />
      <AdaptiveGrid flow="fill" density="compact" className={styles.grid}>
        {["first", "second", "third"].map(item => <Skeleton key={item} height="var(--size-32)" />)}
      </AdaptiveGrid>
    </LoadingRegion>
  </main>;
}
