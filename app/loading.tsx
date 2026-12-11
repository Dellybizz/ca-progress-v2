import { BrandLogo } from "@/components/brand/brand-logo";
import { LoadingState } from "@/components/states/loading-state";

export default function GlobalLoading() {
  return <><div className="brand-status"><BrandLogo placement="loading"/></div><LoadingState label="Preparing CA Progress…" /></>;
}
