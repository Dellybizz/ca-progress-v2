import { AdaptiveGrid } from "@/components/ui/layout";
import styles from "./resources-preview.module.css";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";

export default function ResourcesPreviewLoading() {
  return <div className={styles.page} data-resource-preview-workspace>
    <h1 className="ca:sr-only">Resources</h1>
    <LoadingRegion staticMotion label="Loading academic resources" className="ca:grid ca:gap-4">
      <Skeleton width="var(--size-160)" height="var(--size-32)" />
      <div className={styles.filterLayout}>
        <aside className={styles.filterSidebar} aria-hidden>
          <Skeleton height="var(--size-36)" />
          {Array.from({ length: 5 }, (_, index) => <Skeleton key={index} height="var(--size-60)" />)}
        </aside>
        <div className={styles.filteredResults}>
          <Skeleton height="var(--size-36)" />
          <Skeleton width="var(--size-160)" height="var(--size-32)" />
          <AdaptiveGrid flow="fill" density="compact" className={styles.grid}>
            {Array.from({ length: 9 }, (_, index) => <div key={index} className={styles.loadingCard}><Skeleton height="var(--size-96)" /></div>)}
          </AdaptiveGrid>
        </div>
      </div>
    </LoadingRegion>
  </div>;
}
