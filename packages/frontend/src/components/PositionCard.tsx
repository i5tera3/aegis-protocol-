"use client";
import { useState } from "react";
import type { KaminoPosition, ProtectionConfig } from "@/types";
import HealthGauge from "./HealthGauge";
import ProtectionModal from "./ProtectionModal";
import { formatUsd, healthLabel } from "@/lib/utils";
import { computeRecommendation } from "@/lib/recommendation";

interface Props {
  position: KaminoPosition;
  /** null = no protection registered for this obligation */
  protectionConfig: ProtectionConfig | null;
  /** True when health <= protectionConfig.healthThreshold and protection is active. */
  isTriggered?: boolean;
  /** ms timestamp of when the position entered triggered state (from store). */
  triggeredAt?: number;
}

export default function PositionCard({
  position: pos,
  protectionConfig: cfg,
  isTriggered = false,
  triggeredAt,
}: Props) {
  const [open, setOpen] = useState(false);

  const label = healthLabel(pos.healthRatio);
  const collateralSymbol = pos.deposits[0]?.symbol ?? "?";
  const debtSymbol = pos.borrows[0]?.symbol ?? "?";
  const isProtected = cfg?.isActive ?? false;

  // Risk badge: Alert (triggered) > Critical > Warning > Safe.
  // When triggered, the alert badge supersedes the health-only label.
  const riskBadge = isTriggered
    ? { text: "Alert", cls: "text-aegis-red border-aegis-red bg-aegis-red/15" }
    : label === "danger"
      ? { text: "Critical", cls: "text-aegis-red border-aegis-red/40 bg-aegis-red/10" }
      : label === "warning"
      ? { text: "Warning",  cls: "text-aegis-amber border-aegis-amber/40 bg-aegis-amber/10" }
      : { text: "Safe",     cls: "text-aegis-green border-aegis-green/30 bg-aegis-green/10" };

  // Card border: pulsing red when triggered, else colour-coded by risk.
  const borderCls = isTriggered
    ? "alert-pulse border"
    : label === "danger"
    ? "border-aegis-red/60 shadow-[0_0_20px_#E8404022]"
    : label === "warning"
    ? "border-aegis-amber/40"
    : "border-aegis-border";

  return (
    <>
      <div
        className={`relative bg-aegis-card border rounded-xl p-5 flex flex-col gap-4 transition-all hover:border-aegis-green/40 animate-fade-in ${borderCls}`}
      >
        {/* Triggered banner */}
        {isTriggered && (
          <div className="-m-1 mb-0 px-3 py-2 rounded-lg border border-aegis-red/50 bg-aegis-red/10 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-aegis-red animate-pulse flex-shrink-0" />
              <span className="text-aegis-red text-xs font-bold font-mono">
                Protection recommended now
              </span>
            </div>
            {triggeredAt && (
              <span className="text-aegis-muted text-[10px] font-mono whitespace-nowrap">
                triggered {formatTriggeredAt(triggeredAt)}
              </span>
            )}
          </div>
        )}
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <p className="text-white font-bold text-base">
                {collateralSymbol} / {debtSymbol}
              </p>
              {pos.isDemo && (
                <span className="text-[9px] font-bold font-mono text-aegis-amber border border-aegis-amber/40 bg-aegis-amber/10 px-1.5 py-0.5 rounded uppercase tracking-wide">
                  Demo
                </span>
              )}
            </div>
            <p className="text-aegis-muted text-xs font-mono mt-0.5 truncate">
              {pos.obligationPubkey.slice(0, 8)}...{pos.obligationPubkey.slice(-4)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1 flex-shrink-0">
            <span className={`text-[10px] font-bold uppercase tracking-wide border px-1.5 py-0.5 rounded ${riskBadge.cls}`}>
              {riskBadge.text}
            </span>
            {isProtected ? (
              <span className="flex items-center gap-1 text-xs font-bold text-aegis-green bg-aegis-green/10 border border-aegis-green/30 px-2 py-1 rounded-full">
                <span className="w-1.5 h-1.5 rounded-full bg-aegis-green" />
                Protected
              </span>
            ) : (
              <span className="text-xs text-aegis-muted border border-aegis-border px-2 py-1 rounded-full">
                Unprotected
              </span>
            )}
          </div>
        </div>

        {/* Gauge + stats */}
        <div className="flex items-center gap-6">
          <HealthGauge value={pos.healthRatio} threshold={cfg?.healthThreshold} size={110} />
          <div className="flex flex-col gap-2 flex-1">
            {[
              { label: "Collateral", val: formatUsd(pos.totalCollateralUsd), cls: "text-white" },
              { label: "Borrowed",   val: formatUsd(pos.totalBorrowedUsd),   cls: "text-white" },
              {
                label: "LTV",
                val: `${(pos.currentLtv * 100).toFixed(1)}%`,
                cls: "text-white",
              },
              {
                label: "Liq. LTV",
                val: `${(pos.liqThreshold * 100).toFixed(0)}%`,
                cls:
                  label === "danger"
                    ? "text-aegis-red"
                    : label === "warning"
                    ? "text-aegis-amber"
                    : "text-aegis-muted",
              },
            ].map((row) => (
              <div key={row.label} className="flex justify-between">
                <span className="text-aegis-muted text-xs">{row.label}</span>
                <span className={`text-xs font-mono font-bold ${row.cls}`}>{row.val}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Recommendation strip */}
        {(() => {
          const rec = computeRecommendation(pos);
          if (rec.action === "no_data") return null;
          const recCls =
            rec.severity === "critical" ? "border-aegis-red/40 bg-aegis-red/10 text-aegis-red"
            : rec.severity === "warning" ? "border-aegis-amber/40 bg-aegis-amber/10 text-aegis-amber"
            : rec.severity === "info"    ? "border-aegis-amber/30 bg-aegis-amber/5 text-aegis-amber"
            : "border-aegis-green/30 bg-aegis-green/5 text-aegis-green";
          return (
            <div className={`-mt-1 px-3 py-2 rounded-lg border text-[11px] font-mono ${recCls}`}>
              <span className="font-bold uppercase tracking-wide text-[9px] mr-2">{rec.label}</span>
              <span className="opacity-90">{rec.message}</span>
            </div>
          );
        })()}

        {/* Action button */}
        <button
          onClick={() => setOpen(true)}
          className={`w-full py-2 rounded-lg text-sm font-bold transition-all ${
            isProtected
              ? "border border-aegis-green/40 text-aegis-green hover:bg-aegis-green/10"
              : "bg-aegis-green text-aegis-bg hover:opacity-90"
          }`}
        >
          {isProtected ? "Modify Protection" : "Set Protection"}
        </button>
      </div>

      <ProtectionModal
        position={pos}
        protectionConfig={cfg}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

/** Format a triggered-at timestamp as "Xs ago" / "Xm ago" / absolute time. */
function formatTriggeredAt(ts: number): string {
  const diffMs = Date.now() - ts;
  const s = Math.max(0, Math.floor(diffMs / 1000));
  if (s < 60)   return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60)   return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24)   return `${h}h ago`;
  return new Date(ts).toLocaleTimeString();
}
