"use client";

import { createContext, useContext, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { domMin, LayoutGroup, LazyMotion, MotionConfig, type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";
import { getLayoutMotionSettings, getServerLayoutMotionSettings, layoutMotionTransition, subscribeLayoutMotion } from "@/lib/design/layout-motion-settings";

const ProjectionEnabled = createContext(false);
const importFeatures = () => import("@/lib/design/layout-motion-features").then(module => module.default);
let features: ReturnType<typeof importFeatures> | undefined;
const loadFeatures = () => features ??= importFeatures().catch(error => {
  features = undefined;
  throw error;
});

export function LayoutMotionGroup({ children }: { children: ReactNode }) {
  const id = useId();
  const settings = useSyncExternalStore(subscribeLayoutMotion, getLayoutMotionSettings, getServerLayoutMotionSettings);
  const transition = useMemo(() => layoutMotionTransition(settings), [settings]);
  const [bundle, setBundle] = useState<Awaited<ReturnType<typeof loadFeatures>>>();
  const requestProjection = transition.duration > 0;
  useEffect(() => {
    if (!requestProjection || bundle) return;
    let mounted = true;
    void loadFeatures().then(result => { if (mounted) setBundle(result); }, () => {});
    return () => { mounted = false; };
  }, [requestProjection, bundle]);
  const enabled = Boolean(bundle && requestProjection);
  return <LazyMotion features={bundle ?? domMin} strict>
    <MotionConfig transition={transition} reducedMotion="user">
      <LayoutGroup id={id}>
        <ProjectionEnabled.Provider value={enabled}>{children}</ProjectionEnabled.Provider>
      </LayoutGroup>
    </MotionConfig>
  </LazyMotion>;
}

/** One marker per selection group. Its position and width follow the committed selection. */
export function LayoutIndicator({ className }: { className: string }) {
  const enabled = useContext(ProjectionEnabled);
  return <m.span aria-hidden="true" className={className} data-layout-indicator=""
    layoutId={enabled ? "selected-indicator" : undefined} />;
}

/** Keep nested content at full scale. Measure only when the committed item order changes. */
export function LayoutItem({ version, ...props }: HTMLMotionProps<"div"> & { version: string }) {
  const enabled = useContext(ProjectionEnabled);
  return <m.div {...props} data-layout-projected={enabled ? "position" : "off"} layout={enabled ? "position" : false} layoutDependency={version} />;
}

export function LayoutScrollRegion(props: HTMLMotionProps<"div">) {
  const enabled = useContext(ProjectionEnabled);
  return <m.div {...props} layoutScroll={enabled} />;
}
