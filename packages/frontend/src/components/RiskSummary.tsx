"use client";
import type { KaminoPosition } from "@/types";
import {
  computePortfolioRiskScore,
  computeCapitalAtRisk,
  countRequiringAction,
} from "@/lib/recommendation";
import { formatUsd } from "@/lib/utils";

interface Props {
  positions: KaminoPosition[];
  /** Sum of borrowed USD across currently triggered positions. */
  triggeredDebtUsd?: number;
}

export default function RiskSummary({ positions, triggeredDebtUsd = 0 }: Props) {
  const score   = computePortfolioRiskScore(positions);
  const capital = computeCapitalAtRisk(positions);
  const actions = countRequiringAction(positions);

  const tier =
    score >= 60 ? "high"   :
    score >= 30 ? "medium" :
    "low";

  const tierColor = {
    high:   "text-aegis-red",
    medium: "text-aegis-amber",
    low:    "text-aegis-green",
  }[tier];

  const tierLabel = {
    high:   "High Risk",
    medium: "Moderate Risk",
    low:    "Low Risk",
  }[tier];

  const barColor = {
    high:   "bg-aegis-red",
    medium: "bg-aegis-amber",
    low:    "bg-aegis-green",
  }[tier];

  return (
    <div className="bg-aegis-card border border-aegis-border rounded-xl p-4 mb-4">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-white font-bold text-sm">Portfolio Risk</h3>
          <p className="text-aegis-muted text-[10px] font-mono mt-0.5">
            weighted by debt size · target health 1.5x
          </p>
        </div>
        <span className={`text-xs font-bold font-mono ${tierColor}`}>
          {tierLabel}
        </span>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-3">
        <div>
          <p className={`font-mono font-bold text-2xl ${tierColor}`}>{score}</p>
          <p className="text-aegis-muted text-xs mt-0.5">Risk Score</p>
        </div>
        <div>
          <p className={`font-mono font-bold text-2xl ${capital > 0 ? "text-aegis-amber" : "text-white"}`}>
            {formatUsd(capital)}
          </p>
          <p className="text-aegis-muted text-xs mt-0.5">Capital at Risk</p>
        </div>
        <div>
          <p className={`font-mono font-bold text-2xl ${triggeredDebtUsd > 0 ? "text-aegis-red" : "text-white"}`}>
            {formatUsd(triggeredDebtUsd)}
          </p>
          <p className="text-aegis-muted text-xs mt-0.5">Triggered Debt</p>
        </div>
        <div>
          <p className={`font-mono font-bold text-2xl ${actions > 0 ? "text-aegis-amber" : "text-white"}`}>
            {actions}
          </p>
          <p className="text-aegis-muted text-xs mt-0.5">Need Action</p>
        </div>
      </div>

      {/* Risk score bar */}
      <div className="h-1.5 bg-aegis-border rounded-full overflow-hidden">
        <div
          className={`h-full transition-all ${barColor}`}
          style={{ width: `${Math.min(100, Math.max(0, score))}%` }}
        />
      </div>
    </div>
  );
}
