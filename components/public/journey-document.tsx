"use client";

import { useState } from "react";
import { useMotionValueEvent, type MotionValue } from "motion/react";
import { Button } from "@/components/ui/button";
import { UniversalPdfViewer } from "@/components/viewers/universal-pdf-viewer";
import styles from "./public-showcase.module.css";

function pageFor(value: number) {
  return value < 0.31 ? 1 : value < 0.64 ? 2 : 3;
}

export function JourneyDocument({ position, index, animate }: { position: MotionValue<number>; index: number; animate: boolean }) {
  const [page, setPage] = useState(() => pageFor(position.get() - index));
  const [interactive, setInteractive] = useState(false);
  useMotionValueEvent(position, "change", value => {
    if (animate && !interactive) setPage(pageFor(value - index));
  });

  return <div className={styles.documentDemo}>
    <div className={styles.controls}>
      <Button variant="secondary" aria-pressed={interactive} onClick={() => setInteractive(value => !value)}>
        {interactive ? "Resume scroll preview" : "Use PDF controls"}
      </Button>
      {!interactive && <span>Page {animate ? page : 1} of 3</span>}
    </div>
    <div className={styles.documentSurface} inert={!interactive}>
      <UniversalPdfViewer source="/home-preview/sample-document" title="CA Progress study sample"
        presentationPage={interactive ? undefined : animate ? page : 1} />
    </div>
  </div>;
}
