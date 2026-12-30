"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ResourcesPreview } from "@/app/(student)/resources-preview/resources-preview";
import { Button } from "@/components/ui/button";
import type { Material } from "@/lib/resources/material-rows";
import type { TourAction } from "./tour-action-dialog";
import styles from "./public-showcase.module.css";

export function TourResources({ initial, onAction }: { initial?: Material[]; onAction: (action: TourAction) => void }) {
  const [materials, setMaterials] = useState<Material[] | null | undefined>(initial);
  useEffect(() => {
    if (initial) return;
    const controller = new AbortController();
    fetch("/api/public/tour-resources", { signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (!controller.signal.aborted) setMaterials(Array.isArray(value) ? value : null); })
      .catch(() => { if (!controller.signal.aborted) setMaterials(null); });
    return () => controller.abort();
  }, [initial]);

  if (materials === undefined) return <div className={styles.sample} role="status">Loading resources…</div>;
  if (materials === null) return <div className={styles.sample}>
    <p>The resource preview couldn’t load.</p>
    <Button asChild><Link href="/resources" prefetch={false}>Go to Resources</Link></Button>
  </div>;
  return <div className={styles.resourceWindow}>
    <ResourcesPreview materials={materials} initialLevel="intermediate" initialParams={{ category: "pyq" }} demo onDemoAction={(kind, detail) => onAction({ kind, href: "/resources", label: kind === "account" ? "Save to your study list" : "Open Resources", detail })} />
  </div>;
}
