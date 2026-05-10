"use client";
/**
 * Detects whether the page is running inside the Solflare in-app browser and
 * adds a CSS class to <body> so layouts can adapt (e.g. hide the wallet
 * connect button since the wallet is already implicitly connected).
 *
 * Must be a client component — window is not available server-side.
 * Rendered as a sibling of <Navbar> inside layout.tsx; returns null (no DOM).
 */
import { useEffect } from "react";

/** Returns true when running inside the Solflare mobile in-app browser. */
function isInSolflareApp(): boolean {
  if (typeof window === "undefined") return false;
  return (
    navigator.userAgent.includes("Solflare") ||
    Boolean((window as any).solflare?.isSolflare)
  );
}

export function SolflareAppDetector() {
  useEffect(() => {
    if (isInSolflareApp()) {
      document.body.classList.add("solflare-inapp");
    }
  }, []);

  return null;
}
