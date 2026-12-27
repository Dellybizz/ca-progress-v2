import { LoadingRegion } from "@/components/ui/skeleton";
export default function Loading() {
  return <LoadingRegion label="Loading Chapter Hub" className="chapter-hub-page">
    <div className="chapter-hub-loading">
      <span/><span/><span/><span/>
    </div>
  </LoadingRegion>;
}
