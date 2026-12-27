import { AdaptiveGrid } from "@/components/ui/layout";
import { PageHeader } from "@/components/ui/page-header";
import { LoadingRegion, Skeleton } from "@/components/ui/skeleton";

export default function ResourcesPreviewLoading() {
  return <main className="ca:grid ca:gap-4">
    <PageHeader eyebrow="Academic library" title="Resources" preview />
    <LoadingRegion label="Loading academic resources" className="ca:grid ca:gap-4">
      <Skeleton />
      <AdaptiveGrid>
        {["first", "second", "third"].map(item => <Skeleton key={item} height="var(--size-32)" />)}
      </AdaptiveGrid>
    </LoadingRegion>
  </main>;
}
