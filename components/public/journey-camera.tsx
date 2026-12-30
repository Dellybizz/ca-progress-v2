"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { useMotionValue, useMotionValueEvent, useScroll, useTransform, type MotionValue } from "motion/react";
import { getLayoutMotionSettings, getServerLayoutMotionSettings, subscribeLayoutMotion } from "@/lib/design/layout-motion-settings";
import { viewportAtLeast } from "@/lib/design/responsive";

type Stop = { id: string; top: number; bottom: number };

function desktopReady() {
  return window.matchMedia(viewportAtLeast("desktop")).matches;
}

function subscribeDesktop(notify: () => void) {
  const query = window.matchMedia(viewportAtLeast("desktop"));
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

export function useJourneyCamera(root: RefObject<HTMLDivElement | null>, enabled: boolean) {
  const { scrollY } = useScroll();
  const position = useMotionValue(0);
  const total = useMotionValue(1);
  const progress = useTransform(() => position.get() / Math.max(1, total.get()));
  const stops = useRef<Stop[]>([]);
  const scrollLimit = useRef(0);
  const [chapter, setChapter] = useState("hero");
  const preferences = useSyncExternalStore(subscribeLayoutMotion, getLayoutMotionSettings, getServerLayoutMotionSettings);
  const desktop = useSyncExternalStore(subscribeDesktop, desktopReady, () => false);
  const policy = preferences.split("|").at(-1);
  const animate = enabled && policy !== "reduced";
  const cinematic = animate && desktop && policy === "full";

  const follow = useCallback((y: number) => {
    const timeline = stops.current;
    const first = timeline[0];
    if (!first || !enabled) return;
    const line = y + window.innerHeight * 0.46;
    const matching = timeline.findIndex(item => item.bottom > line);
    const index = matching < 0 ? timeline.length - 1 : matching;
    const current = timeline[index];
    const end = timeline[index + 1]?.top ?? current.bottom;
    const fraction = Math.max(0, Math.min(1, (line - current.top) / Math.max(1, end - current.top)));
    position.set(index === timeline.length - 1 && y >= scrollLimit.current - 2 ? timeline.length : index + fraction);
    setChapter(previous => previous === current.id ? previous : current.id);
  }, [enabled, position]);

  useMotionValueEvent(scrollY, "change", follow);

  useEffect(() => {
    const container = root.current;
    if (!container || !enabled) return;
    const sections = [...container.querySelectorAll<HTMLElement>("[data-tour-stage]")];
    const measure = () => {
      const y = window.scrollY;
      const scrollingElement = document.scrollingElement ?? document.documentElement;
      scrollLimit.current = Math.max(0, scrollingElement.scrollHeight - scrollingElement.clientHeight);
      stops.current = sections.map(section => {
        const bounds = section.getBoundingClientRect();
        return { id: section.id, top: bounds.top + y, bottom: bounds.bottom + y };
      });
      total.set(Math.max(1, sections.length));
      follow(y);
    };
    let frame = 0;
    const scheduleMeasurement = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    const observer = new ResizeObserver(scheduleMeasurement);
    observer.observe(container);
    sections.forEach(section => observer.observe(section));
    window.addEventListener("resize", scheduleMeasurement);
    measure();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", scheduleMeasurement);
    };
  }, [enabled, follow, root, total]);

  useEffect(() => {
    const active = root.current?.querySelector<HTMLElement>('[data-tour-link="' + chapter + '"]');
    const rail = active?.parentElement;
    if (!rail || !active) return;
    const bounds = rail.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    const delta = item.left < bounds.left ? item.left - bounds.left : Math.max(0, item.right - bounds.right);
    if (delta) rail.scrollBy({ left: delta, behavior: "instant" });
  }, [chapter, root]);

  return { chapter, position, progress, animate, cinematic };
}

export type JourneyCamera = ReturnType<typeof useJourneyCamera>;

export function useJourneyMovement(position: MotionValue<number>, index: number, animate: boolean, cinematic: boolean) {
  const local = useTransform(position, value => value - index);
  const y = useTransform(local, [-0.36, 0.25, 0.74, 1.12], cinematic ? [34, 0, 0, -22] : [12, 0, 0, 0]);
  const scale = useTransform(local, index === 0 ? [0.36, 0.85, 1.0, 1.15] : [-0.38, 0.3, 0.75, 1.12], index === 0 ? [0.89, 1, 1, 0.97] : [0.95, 1, 1, 0.97]);
  const detail = useTransform(local, [0.06, 0.52], [0, 1]);
  return { detail, style: animate ? { y, ...(cinematic ? { scale } : {}) } : undefined };
}
