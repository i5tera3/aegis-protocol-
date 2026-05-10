"use client";
import { useConnection } from "@solana/wallet-adapter-react";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import ActivityFeed from "@/components/ActivityFeed";
import { fetchGlobalConfig } from "@/lib/anchorClient";
import type { GlobalStats } from "@/types";
import { ACTIVITY_REFRESH_INTERVAL_MS } from "@/lib/constants";
import { useAegisStore } from "@/store/useAegisStore";
import { formatUsd } from "@/lib/utils";

// ─── Fallback shown while loading or if program not yet initialized ───────────

const EMPTY_STATS: GlobalStats = {
  totalUsers: 0,
  totalProtections: 0,
  totalValueProtectedUsd: 0,
  feeBps: 0,
  isPaused: false,
};

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function ActivityPage() {
  const { connection } = useConnection();
  const { simulationMode, localEvents } = useAegisStore();

  // On-chain global stats (live from the Aegis GlobalConfig PDA).
  const { data: chainStats = EMPTY_STATS } = useQuery<GlobalStats>({
    queryKey: ["globalStats"],
    queryFn: async () => (await fetchGlobalConfig(connection)) ?? EMPTY_STATS,
    refetchInterval: ACTIVITY_REFRESH_INTERVAL_MS,
    staleTime: 8_000,
  });

  // In simulation mode, derive a parallel set of stats from local sim events
  // and use whichever number is larger per cell.  This way the page reflects
  // simulation activity while still surfacing on-chain numbers when present.
  const displayStats = useMemo(() => {
    if (!simulationMode) return chainStats;

    const uniqueObligations = new Set(localEvents.map((e) => e.obligationPubkey));
    const totalValue        = localEvents.reduce((s, e) => s + e.amountProtectedUsd, 0);

    return {
      totalUsers:             Math.max(chainStats.totalUsers, uniqueObligations.size),
      totalProtections:       Math.max(chainStats.totalProtections, localEvents.length),
      totalValueProtectedUsd: Math.max(chainStats.totalValueProtectedUsd, totalValue),
      feeBps:                 chainStats.feeBps, // protocol-level, on-chain only
      isPaused:               chainStats.isPaused,
    };
  }, [simulationMode, localEvents, chainStats]);

  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-white font-bold text-xl">Global Activity</h1>
        <span className="flex items-center gap-1.5 text-xs text-aegis-green font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-aegis-green animate-pulse" />
          {simulationMode ? "Live (sim)" : "Live"}
        </span>
      </div>

      {/* Simulation-mode banner */}
      {simulationMode && (
        <div className="mb-4 px-3 py-2 rounded-lg border border-aegis-amber/30 bg-aegis-amber/5 text-xs text-aegis-amber font-mono">
          SIM stats reflect local protection events from the simulation engine.
          Deploy the Aegis program and register protection on-chain to see real
          values flow through GlobalConfig.
        </div>
      )}

      {/* Stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        {[
          { label: "Active Users",      value: displayStats.totalUsers.toLocaleString() },
          { label: "Protection Events", value: displayStats.totalProtections.toLocaleString() },
          { label: "Value Protected",   value: formatUsd(displayStats.totalValueProtectedUsd) },
          { label: "Protocol Fee",      value: `${(displayStats.feeBps / 100).toFixed(2)}%` },
        ].map((item) => (
          <div
            key={item.label}
            className="bg-aegis-card border border-aegis-border rounded-xl p-4 text-center"
          >
            <p className="text-aegis-green font-mono font-bold text-lg">{item.value}</p>
            <p className="text-aegis-muted text-xs mt-1">{item.label}</p>
          </div>
        ))}
      </div>

      {/* Paused banner */}
      {displayStats.isPaused && (
        <div className="mb-6 px-4 py-3 rounded-xl border border-aegis-amber/40 bg-aegis-amber/10 text-aegis-amber text-sm text-center">
          ⚠ Aegis Protocol is temporarily paused. Existing protections will resume automatically.
        </div>
      )}

      <ActivityFeed />
    </div>
  );
}
