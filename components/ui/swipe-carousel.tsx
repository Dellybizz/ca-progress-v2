"use client";

import { useEffect, useState, useSyncExternalStore, type ReactNode, type RefCallback } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { Button } from "./button";
import { Icon } from "./icon";
import styles from "./swipe-carousel.module.css";

function subscribeToMotionPreference(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-reduce-motion"] });
  return () => observer.disconnect();
}

const preferredMotion = () => document.documentElement.dataset.reduceMotion === "true";
const serverMotionPreference = () => false;

/** One horizontal snap per slide. Embla owns touch, mouse, pinch cancellation and snapping. */
export function useSwipeCarousel() {
  const reduceMotion = useSyncExternalStore(subscribeToMotionPreference, preferredMotion, serverMotionPreference);
  const [viewportRef, api] = useEmblaCarousel({
    watchFocus: false,
    ...(reduceMotion ? { duration: 0 } : {}),
    breakpoints: { "(prefers-reduced-motion: reduce)": { duration: 0 } },
  });
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!api) return;
    const onSelect = () => setIndex(api.selectedScrollSnap());
    api.on("select", onSelect);
    return () => { api.off("select", onSelect); };
  }, [api]);

  useEffect(() => {
    if (!api) return;
    // Responsive consumers can hide the viewport and retain the current slide.
    const restore = () => {
      if (api.rootNode().clientWidth && index !== api.selectedScrollSnap()) api.scrollTo(index, true);
    };
    restore();
    api.on("reInit", restore);
    return () => { api.off("reInit", restore); };
  }, [api, index]);

  function select(next: number) {
    if (api?.rootNode().clientWidth) api.scrollTo(next);
    else setIndex(next);
  }

  return { index, select, viewportRef };
}

type Slide = { id: string; label: string; content: ReactNode };

export function SwipeViewport({ viewportRef, selectedIndex, slides, className = "" }: {
  viewportRef: RefCallback<HTMLDivElement>;
  selectedIndex: number;
  slides: readonly Slide[];
  className?: string;
}) {
  return <div ref={viewportRef} className={styles.viewport + " " + className} data-slot="swipe-viewport">
    <div className={styles.track}>
      {slides.map(({ id, label, content }, index) =>
        <div key={id} className={styles.slide} role="group" aria-roledescription="slide"
          aria-label={label + ", " + (index + 1) + " of " + slides.length} inert={index !== selectedIndex} aria-hidden={index !== selectedIndex || undefined}>
          {content}
        </div>
      )}
    </div>
  </div>;
}

export function SwipeCarousel({ label, slides }: { label: string; slides: readonly Slide[] }) {
  const { index, select, viewportRef } = useSwipeCarousel();
  if (!slides.length) return null;

  return <div role="group" aria-roledescription="carousel" aria-label={label}>
    <SwipeViewport viewportRef={viewportRef} selectedIndex={index} slides={slides}/>
    {slides.length > 1 && <div className={styles.controls}>
      <Button type="button" size="sm" variant="secondary" aria-label="Previous slide"
        aria-disabled={index === 0} onClick={() => { if (index > 0) select(index - 1); }}>
        <Icon name="chevronLeft"/>
      </Button>
      <span role="status" aria-atomic="true">{slides[index]?.label}, {index + 1} of {slides.length}</span>
      <Button type="button" size="sm" variant="secondary" aria-label="Next slide"
        aria-disabled={index === slides.length - 1} onClick={() => { if (index < slides.length - 1) select(index + 1); }}>
        <Icon name="chevronRight"/>
      </Button>
    </div>}
  </div>;
}
