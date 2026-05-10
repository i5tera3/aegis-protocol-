"use client";
/**
 * React Query provider for Aegis Protocol.
 *
 * Creates a single QueryClient per browser session with sensible defaults:
 * - staleTime 3 s — positions are considered fresh for 3 s between poll ticks
 * - retry 2 — transient RPC blips don't need more than two retries
 * - refetchOnWindowFocus false — prevents double-fetches when switching tabs
 *
 * Import:  import { AegisQueryProvider } from "@/app/QueryProvider";
 * Usage:   outermost wrapper in layout.tsx (outside AegisWalletProvider so
 *          the wallet hooks can use queryClient internally if needed).
 */
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

interface Props {
  children: React.ReactNode;
}

export function AegisQueryProvider({ children }: Props) {
  // useState so the client is created once per component mount (not per render)
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 3_000,
            retry: 2,
            refetchOnWindowFocus: false,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}
