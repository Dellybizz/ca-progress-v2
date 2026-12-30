"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import styles from "./public-showcase.module.css";

export function TourNotes() {
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [writing, setWriting] = useState(false);

  useEffect(() => {
    function handleMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === "ca-tour-notes-ready") setReady(true);
      if (event.data?.type === "ca-tour-notes-idle") setWriting(false);
      if (event.data?.type === "ca-tour-notes-wheel" && Number.isFinite(event.data.delta)) {
        const limit = window.innerHeight;
        window.scrollBy(0, Math.max(-limit, Math.min(limit, event.data.delta)));
      }
    }
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  function changeMode(active: boolean) {
    setWriting(active);
    frameRef.current?.contentWindow?.postMessage({ type: "ca-tour-notes-mode", active }, window.location.origin);
  }

  return <div className={styles.notesDemo} data-writing={writing}>
    <p>Watch the worked depreciation format below. Try the pen or eraser. Sample ink clears after six seconds of inactivity.</p>
    <div className={styles.controls}>
      <Button disabled={!ready} variant="secondary" onClick={() => changeMode(!writing)}>
        {writing ? "Finish writing" : "Try the pen"}
      </Button>
    </div>
    <iframe ref={frameRef} title="Interactive CA Progress Notes sample" src="/notes-2/app/tour/?publicDemo=1"
      name="ca-public-notes-demo" loading="lazy" sandbox="allow-scripts allow-same-origin" tabIndex={writing ? 0 : -1}
      inert={!writing} />
  </div>;
}
