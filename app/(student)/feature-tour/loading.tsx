import { LoadingRegion } from "@/components/ui/skeleton";
export default function Loading() {
  return (
    <LoadingRegion as="main" label="Loading feature tour" className="feature-tour feature-tour--loading">
      <div />
      <div />
      <div />
    </LoadingRegion>
  );
}
