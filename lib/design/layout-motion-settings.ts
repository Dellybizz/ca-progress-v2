import { parseMotionTime } from "./motion-duration.mjs";
import type { Transition } from "motion/react";

const idle = "0ms|linear|reduce";
let snapshot = idle;
const listeners = new Set<() => void>();
let stop: (() => void) | undefined;

export const getLayoutMotionSettings = () => snapshot;
export const getServerLayoutMotionSettings = () => idle;

export function subscribeLayoutMotion(listener: () => void) {
  listeners.add(listener);
  if (!stop) {
    const root = document.documentElement;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const style = getComputedStyle(root);
      const reduced = media.matches || root.dataset.reduceMotion === "true";
      const next = [
        style.getPropertyValue("--motion-move"),
        style.getPropertyValue("--ease-standard"),
        reduced ? "reduce" : "animate",
      ].join("|");
      if (snapshot === next) return;
      snapshot = next;
      listeners.forEach(notify => notify());
    };
    const observer = new MutationObserver(update);
    observer.observe(root, { attributes: true, attributeFilter: ["data-reduce-motion", "data-theme", "style"] });
    media.addEventListener("change", update);
    stop = () => {
      observer.disconnect();
      media.removeEventListener("change", update);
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
  const duration = policy === "reduce" ? 0 : parseMotionTime(time) / 1000;
  const bezier = curve.trim().match(/^cubic-bezier\(([^)]+)\)$/)?.[1].split(",").map(Number);
  const ease = bezier?.length === 4 && bezier.every(Number.isFinite)
    ? bezier as [number, number, number, number]
    : "linear";
  return { type: "tween", duration, ease } satisfies Transition;
}
