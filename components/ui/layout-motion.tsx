"use client";

import { createContext, useContext, useEffect, useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { LayoutGroup, LazyMotion, MotionConfig, type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";
import { getLayoutMotionSettings, getServerLayoutMotionSettings, layoutMotionTransition, subscribeLayoutMotion } from "@/lib/design/layout-motion-settings";

const ProjectionEnabled = createContext(false);
const importFeatures = () => import("@/lib/design/layout-motion-features").then(module => module.default);
let features: ReturnType<typeof importFeatures> | undefined;
const loadFeatures = () => features ??= importFeatures().catch(error => {
  features = undefined;
  throw error;
});

// LazyMotion initializes its renderer asynchronously. Leave its feature
// promise pending until the current document allows layout projection.
function createProjectionGate() {
  let resolve!: (bundle: Awaited<ReturnType<typeof loadFeatures>>) => void;
  const bundle = new Promise<Awaited<ReturnType<typeof loadFeatures>>>(accept => { resolve = accept; });
  return { resolve, features: () => bundle };
}

export function LayoutMotionGroup({ children }: { children: ReactNode }) {
  const id = useId();
  const settings = useSyncExternalStore(subscribeLayoutMotion, getLayoutMotionSettings, getServerLayoutMotionSettings);
  const transition = useMemo(() => layoutMotionTransition(settings), [settings]);
  const [gate] = useState(createProjectionGate);
  const [ready, setReady] = useState(false);
  const requestProjection = transition.duration > 0;
  useEffect(() => {
    if (!requestProjection || ready) return;
    let mounted = true;
    void loadFeatures().then(bundle => {
      if (!mounted) return;
      gate.resolve(bundle);
      void gate.features().then(() => { if (mounted) setReady(true); });
    }, () => {});
    return () => { mounted = false; };
  }, [requestProjection, ready, gate]);
  const enabled = ready && requestProjection;
  return <LazyMotion features={gate.features} strict>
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
