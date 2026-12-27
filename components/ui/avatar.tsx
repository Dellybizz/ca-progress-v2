"use client";

import { useState, type CSSProperties } from "react";
import Image from "next/image";
export function Avatar({ name, src, size = 36, className = "", firstInitialOnly = false }: { name: string; src?: string | null; size?: number; className?: string; firstInitialOnly?: boolean }) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).slice(0, firstInitialOnly ? 1 : 2).map(part => Array.from(part)[0]).join("").toUpperCase() || "?";
  return <span data-slot="avatar" className={["ui-avatar", className].filter(Boolean).join(" ")} style={{ "--avatar-size": String(size) + "px" } as CSSProperties} role="img" aria-label={name}>
    {src && failedSource !== src ? <Image src={src} onError={() => setFailedSource(src)} alt="" aria-hidden="true" width={size} height={size} unoptimized /> : <span data-slot="avatar-fallback" aria-hidden="true">{initials}</span>}
  </span>;
}
