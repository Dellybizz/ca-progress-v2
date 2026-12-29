"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ComponentProps } from "react";
import { pageMotionAllowed, pageMotionArea } from "@/lib/shell/page-motion-eligibility";
import { beginPageCapture, interruptPageCapture, pageTransitionKey } from "@/lib/shell/page-transition";

type PageNavigationLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string };

/** Next still owns prefetch, modified clicks, hash links and the actual route update. */
export function PageNavigationLink({ href, replace, scroll, ...props }: PageNavigationLinkProps) {
  const router = useRouter();
  return <Link href={href} {...props} replace={replace} scroll={scroll} onNavigate={event => {
    const current = new URL(window.location.href);
    const next = new URL(href, current);
    if (next.origin !== current.origin || next.hash || pageMotionArea(current.pathname) !== pageMotionArea(next.pathname)
      || !pageMotionAllowed(current.pathname, current.searchParams) || !pageMotionAllowed(next.pathname, next.searchParams)) {
      interruptPageCapture(document);
      return;
    }
    const target = pageTransitionKey(next.pathname, next.searchParams);
    if (beginPageCapture(document, window, target, () => {
      if (replace) router.replace(href, { scroll });
      else router.push(href, { scroll });
    })) event.preventDefault();
  }} />;
}
