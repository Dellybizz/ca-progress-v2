import { LoadingRegion } from "@/components/ui/skeleton";
export default function LoadingResourceViewer() {
  return <LoadingRegion label="Preparing secure preview" className="phase8-viewer-page"><div className="mobile-resource-viewer__fallback">Preparing secure preview…</div></LoadingRegion>;
}
