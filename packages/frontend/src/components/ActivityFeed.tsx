"use client";
import { useConnection } from "@solana/wallet-adapter-react";
import { useQuery } from "@tanstack/react-query";
import { fetchProtectionEvents } from "@/lib/anchorClient";
import type { ProtectionEvent } from "@/types";
import { ACTIVITY_REFRESH_INTERVAL_MS } from "@/lib/constants";
import { useAegisStore } from "@/store/useAegisStore";
import { formatUsd, formatTime } from "@/lib/utils";

// ─── Component ────────────────────────────────────────────────────────────────

interface Props {
  limit?: number;
}

export default function ActivityFeed({ limit = 50 }: Props) {
  const { connection }                    = useConnection();
  const { simulationMode, localEvents }   = useAegisStore();

  const { data: remoteEvents = [], isLoading } = useQuery<ProtectionEvent[]>({
    queryKey: ["protectionEvents", limit],
    queryFn:  () => fetchProtectionEvents(connection, limit),
    refetchInterval: ACTIVITY_REFRESH_INTERVAL_MS,
    staleTime: 8_000,
  });

  // In simulation mode, prepend local (simulated) events so they appear at top.
  // Local events use a "sim-" pdaPubkey prefix so Explorer links are skipped.
  const events: ProtectionEvent[] = simulationMode
    ? [...localEvents, ...remoteEvents].slice(0, limit)
    : remoteEvents;

  // ── Loading skeleton ───────────────────────────────────────────────────────
  if (isLoading && events.length === 0) {
    return (
      <div className="flex flex-col gap-2">
        {[...Array(4)].map((_, i) => (
          <div
            key={i}
            className="bg-aegis-card border border-aegis-border rounded-xl p-4 h-[72px] animate-pulse"
          />
        ))}
      </div>
    );
  }

  // ── Empty state ────────────────────────────────────────────────────────────
  if (events.length === 0) {
    return (
      <div className="text-center py-12 text-aegis-muted text-sm">
        No protection events recorded yet on the connected cluster.
      </div>
    );
  }

  // ── Feed ───────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col gap-2">
      {events.map((ev) => {
        const isSimulated = ev.pdaPubkey.startsWith("sim-");
        const inner = (
          <div className="bg-aegis-card border rounded-xl p-4 flex items-center gap-4 hover:border-aegis-green/30 transition-all animate-fade-in
            border-aegis-border">
            {/* Icon */}
            <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm flex-shrink-0 border ${
              isSimulated
                ? "bg-aegis-amber/10 border-aegis-amber/30 text-aegis-amber"
                : "bg-aegis-green/10 border-aegis-green/30 text-aegis-green"
            }`}>
              {isSimulated ? "⚡" : "⚡"}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-white text-sm font-bold">Protection</span>
                <span className="text-aegis-muted text-xs font-mono">{ev.userShort}</span>
                {isSimulated && (
                  <span className="text-[10px] font-bold font-mono text-aegis-amber border border-aegis-amber/30 px-1 rounded">
                    SIM
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 mt-0.5">
                <span className="text-aegis-red text-xs font-mono">
                  {ev.healthBefore.toFixed(2)}x
                </span>
                <span className="text-aegis-muted text-xs">→</span>
                <span className="text-aegis-green text-xs font-mono font-bold">
                  {ev.healthAfter.toFixed(2)}x
                </span>
                <span className="text-aegis-muted text-xs">
                  · Protected {formatUsd(ev.amountProtectedUsd)}
                </span>
              </div>
            </div>

            <div className="text-right flex-shrink-0">
              {ev.dflowSavingsUsd > 0 && (
                <p className="text-aegis-green text-xs font-mono font-bold">
                  +{formatUsd(ev.dflowSavingsUsd)} saved
                </p>
              )}
              <p className="text-aegis-muted text-xs mt-0.5">{formatTime(ev.timestamp)}</p>
            </div>
          </div>
        );

        // Simulated events have no on-chain PDA — render as plain div
        if (isSimulated) {
          return <div key={ev.id}>{inner}</div>;
        }

        // Real events link to the PDA account on Solana Explorer
        return (
          <a
            key={ev.id}
            href={`https://explorer.solana.com/address/${ev.pdaPubkey}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            {inner}
          </a>
        );
      })}
    </div>
  );
}
