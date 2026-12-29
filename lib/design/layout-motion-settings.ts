import { parseMotionEase, parseMotionTime } from "./motion-duration.mjs";
import { motionMode, observeMotionMode } from "./motion-policy.mjs";
import type { Transition } from "motion/react";

const idle = "0ms|linear|reduced";
let snapshot = idle;
const listeners = new Set<() => void>();
let stop: (() => void) | undefined;

export const getLayoutMotionSettings = () => snapshot;
export const getServerLayoutMotionSettings = () => idle;

export function subscribeLayoutMotion(listener: () => void) {
  listeners.add(listener);
  if (!stop) {
    const root = document.documentElement;
    const update = () => {
      const style = getComputedStyle(root);
      const next = [
        style.getPropertyValue("--motion-move"),
        style.getPropertyValue("--ease-standard"),
        motionMode(document),
      ].join("|");
      if (snapshot === next) return;
      snapshot = next;
      listeners.forEach(notify => notify());
    };
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["data-theme", "style"] });
    const releaseMotion = observeMotionMode(document, update);
    stop = () => {
      observer.disconnect();
      releaseMotion();
      snapshot = idle;
      stop = undefined;
    };
    update();
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) stop?.();
  };
}

export function layoutMotionTransition(settings: string) {
  const [time, curve, policy] = settings.split("|");
  const duration = policy === "full" ? parseMotionTime(time) / 1000 : 0;
  return { type: "tween", duration, ease: parseMotionEase(curve) } satisfies Transition;
}
