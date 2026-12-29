"use client";

import { useLayoutEffect, useRef } from "react";
import { usePresence } from "motion/react";

/** Motion retains the visual surface until its token-based CSS exit settles. */
export function useFloatingMotion<T extends HTMLElement>() {
  const [present, remove] = usePresence();
  const surface = useRef<T>(null);

  useLayoutEffect(() => {
    if (present || !remove) return;
    const animations = surface.current?.getAnimations() ?? [];
    let current = true;
    void Promise.allSettled(animations.map(animation => animation.finished)).then(() => {
      if (current) remove();
    });
    return () => { current = false; };
  }, [present, remove]);

  return { surface, present, state: present ? "open" : "closed" } as const;
}
