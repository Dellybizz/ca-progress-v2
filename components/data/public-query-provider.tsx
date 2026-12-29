"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";

let browserClient: QueryClient | undefined;

function getPublicQueryClient() {
  if (typeof window === "undefined") return new QueryClient();
  return (browserClient ??= new QueryClient());
}

export function PublicQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(getPublicQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
