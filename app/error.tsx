"use client";

import { BrandLogo } from "@/components/brand/brand-logo";
import { RouteErrorView } from "@/components/states/route-error-view";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <><div className="brand-status"><BrandLogo placement="error"/></div><RouteErrorView error={error} reset={reset} /></>;
}
