"use client";

import { usePathname } from "next/navigation";
import { LoadingState } from "@/components/states/loading-state";
import CommunityPreviewLoading from "./community-preview/loading";

export default function Loading() {
  const pathname = usePathname();
  return pathname === "/community" || pathname === "/community-preview"
    ? <CommunityPreviewLoading />
    : <LoadingState label="Loading student workspace" />;
}
