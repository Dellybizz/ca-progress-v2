"use client";

import { useQuery } from "@tanstack/react-query";
import type { CuratedResource } from "./curated-types";

export function usePublishedCatalogue(apiBase: string) {
  const endpoint = apiBase + "/api/curated-resources";
  return useQuery({
    queryKey: ["resources", "published-catalogue", endpoint],
    queryFn: async ({ signal }): Promise<CuratedResource[]> => {
      const response = await fetch(endpoint, { signal, credentials: "omit", cache: "no-store" });
      if (!response.ok) throw new Error("Library unavailable");
      const catalogue: CuratedResource[] = await response.json();
      if (!Array.isArray(catalogue)) throw new Error("Library unavailable");
      return catalogue;
    },
    staleTime: 60_000,
    gcTime: 5 * 60_000,
    retry: false,
    networkMode: "always",
  });
}
