/**
 * Pure portfolio-intelligence calculations.  No I/O, no React, no mocks —
 * every input is a real KaminoPosition produced by /api/positions or
 * /api/demo-positions.
 *
 * Health model used throughout:
 *   health = 1 / borrowUtilizationRate  (matches keeper formula)
 *   borrowable scales linearly with collateral value
 *
 * For "amount required to reach target health":
 *   repay    ΔD = totalBorrowed   × (1 − h_current / h_target)
 *   add coll ΔC = totalCollateral × (h_target / h_current − 1)
 *
 * Derivation (repay):
 *   borrowable stays constant when only debt changes, so
 *     new_u = (borrowed − ΔD) / borrowable
 *     borrowable = borrowed × h_current
 *   solve new_u = 1/h_target →
 *     ΔD = borrowed × (1 − h_current / h_target)
 *
 * Both formulas are clamped to ≥ 0 (never recommend negative changes).
 */

import type { KaminoPosition, ProtectionConfig } from "@/types";
import { formatUsd } from "@/lib/utils";

const TARGET_HEALTH = 1.5;

/** Above this fraction of total debt, the repay is no longer "partial". */
const PARTIAL_REPAY_MAX_FRACTION = 0.25;

// ─── Per-position recommendation ──────────────────────────────────────────────

export type RecommendationAction =
  | "safe"
  | "add_collateral"
  | "partial_repay"
  | "repay_debt"
  | "high_risk"
  | "no_data";

export type RecommendationSeverity =
  | "safe"
  | "info"
  | "warning"
  | "critical"
  | "muted";

export interface Recommendation {
  action: RecommendationAction;
  severity: RecommendationSeverity;
  /** Short label suitable for a badge (e.g. "Repay debt", "Safe"). */
  label: string;
  /** USD to repay to reach target health. 0 when not applicable. */
  suggestedRepayUsd: number;
  /** USD of collateral to add to reach target health. 0 when not applicable. */
  suggestedAddCollateralUsd: number;
  /** One-line message shown under each card. */
  message: string;
  /** The target health used in the calculation. */
  targetHealth: number;
}

export function computeRecommendation(pos: KaminoPosition): Recommendation {
  const h = pos.healthRatio;

  if (h <= 0) {
    return {
      action: "no_data",
      severity: "muted",
      label: "No data",
      suggestedRepayUsd: 0,
      suggestedAddCollateralUsd: 0,
      message: "No live health data — position cannot be evaluated.",
      targetHealth: TARGET_HEALTH,
    };
  }

  // Deltas to reach target. Clamped to 0 if already above target.
  // Correct formulas:
  //   ΔD = borrowed   × (1 − h / h_target)
  //   ΔC = collateral × (h_target / h − 1)
  const dDebt = Math.max(0, pos.totalBorrowedUsd   * (1 - h / TARGET_HEALTH));
  const dColl = Math.max(0, pos.totalCollateralUsd * (TARGET_HEALTH / h - 1));

  if (h >= TARGET_HEALTH) {
    return {
      action: "safe",
      severity: "safe",
      label: "Safe",
      suggestedRepayUsd: 0,
      suggestedAddCollateralUsd: 0,
      message: h >= 1.8
        ? `Position safe at ${h.toFixed(2)}x — well above target.`
        : `Position safe at ${h.toFixed(2)}x.`,
      targetHealth: TARGET_HEALTH,
    };
  }

  // Critical: liquidation imminent — full repay path.
  if (h < 1.1) {
    return {
      action: "high_risk",
      severity: "critical",
      label: "High liquidation risk",
      suggestedRepayUsd: dDebt,
      suggestedAddCollateralUsd: dColl,
      message: `Repay ~${formatUsd(dDebt)} immediately to restore health to ${TARGET_HEALTH.toFixed(2)}x.`,
      targetHealth: TARGET_HEALTH,
    };
  }

  // 1.1 ≤ h < 1.5 — choose the cheaper / less invasive action.
  // 1) If adding collateral is strictly cheaper in USD, recommend that.
  // 2) Else if the required repay is small relative to debt, recommend a partial repay.
  // 3) Else recommend a full repay.
  const debtFraction = pos.totalBorrowedUsd > 0
    ? dDebt / pos.totalBorrowedUsd
    : 0;

  if (dColl > 0 && dColl < dDebt) {
    return {
      action: "add_collateral",
      severity: h < 1.3 ? "warning" : "info",
      label: "Add collateral",
      suggestedRepayUsd: dDebt,
      suggestedAddCollateralUsd: dColl,
      message: `Add ~${formatUsd(dColl)} collateral to restore health to ${TARGET_HEALTH.toFixed(2)}x.`,
      targetHealth: TARGET_HEALTH,
    };
  }

  if (debtFraction <= PARTIAL_REPAY_MAX_FRACTION) {
    return {
      action: "partial_repay",
      severity: h < 1.3 ? "warning" : "info",
      label: "Partial repay",
      suggestedRepayUsd: dDebt,
      suggestedAddCollateralUsd: dColl,
      message: `Repay ~${formatUsd(dDebt)} to restore health to ${TARGET_HEALTH.toFixed(2)}x.`,
      targetHealth: TARGET_HEALTH,
    };
  }

  return {
    action: "repay_debt",
    severity: h < 1.3 ? "warning" : "info",
    label: "Repay debt",
    suggestedRepayUsd: dDebt,
    suggestedAddCollateralUsd: dColl,
    message: `Repay ~${formatUsd(dDebt)} to restore health to ${TARGET_HEALTH.toFixed(2)}x.`,
    targetHealth: TARGET_HEALTH,
  };
}

// ─── Stress test ─────────────────────────────────────────────────────────────

export interface StressProjection {
  /** Projected health ratio after the simulated drop. */
  projectedHealth: number;
  /** True if the projected health is below 1.0 (Kamino liquidation territory). */
  wouldLiquidate: boolean;
}

/**
 * Project health if collateral value drops by `dropPct` (negative number).
 * Health scales linearly with collateral when debt stays constant.
 */
export function projectHealthUnderDrop(
  pos: KaminoPosition,
  dropPct: number
): StressProjection {
  if (pos.healthRatio <= 0) {
    return { projectedHealth: 0, wouldLiquidate: false };
  }
  const projectedHealth = Math.max(0, pos.healthRatio * (1 + dropPct));
  return {
    projectedHealth,
    wouldLiquidate: projectedHealth < 1.0,
  };
}

// ─── Portfolio aggregates ────────────────────────────────────────────────────

/**
 * Risk score 0..100 over the whole portfolio.
 *   0   = all positions at health ≥ 2.0
 *   100 = all positions at health 0 (liquidating)
 * Weighted by totalBorrowedUsd so larger debt counts more.
 */
export function computePortfolioRiskScore(positions: KaminoPosition[]): number {
  const valid = positions.filter((p) => p.healthRatio > 0 && p.totalBorrowedUsd > 0);
  if (valid.length === 0) return 0;

  const totalBorrowed = valid.reduce((s, p) => s + p.totalBorrowedUsd, 0);
  if (totalBorrowed === 0) return 0;

  const weightedRisk = valid.reduce((s, p) => {
    const positionRisk = Math.max(0, Math.min(1, 1 - p.healthRatio / 2));
    return s + positionRisk * p.totalBorrowedUsd;
  }, 0);

  return Math.round((weightedRisk / totalBorrowed) * 100);
}

/** Sum of borrowed USD across positions whose health is below the action threshold. */
export function computeCapitalAtRisk(positions: KaminoPosition[]): number {
  return positions
    .filter((p) => p.healthRatio > 0 && p.healthRatio < TARGET_HEALTH)
    .reduce((s, p) => s + p.totalBorrowedUsd, 0);
}

/** Number of positions below the action threshold. */
export function countRequiringAction(positions: KaminoPosition[]): number {
  return positions.filter((p) => p.healthRatio > 0 && p.healthRatio < TARGET_HEALTH).length;
}

/**
 * Sum of borrowed USD across positions that are CURRENTLY triggered —
 * i.e. they have an active ProtectionConfig and health is at or below the
 * configured threshold.  Distinct from `computeCapitalAtRisk`, which uses
 * the global 1.5x target rather than each user's chosen threshold.
 */
export function computeTriggeredDebt(
  positions: KaminoPosition[],
  configByPubkey: Map<string, ProtectionConfig> | Record<string, ProtectionConfig>
): number {
  const lookup = (pk: string): ProtectionConfig | undefined => {
    if (configByPubkey instanceof Map) return configByPubkey.get(pk);
    return configByPubkey[pk];
  };
  return positions.reduce((s, p) => {
    if (p.healthRatio <= 0) return s;
    const cfg = lookup(p.obligationPubkey);
    if (!cfg?.isActive) return s;
    if (p.healthRatio > cfg.healthThreshold) return s;
    return s + p.totalBorrowedUsd;
  }, 0);
}

// ─── Strategy presets ────────────────────────────────────────────────────────

export type StrategyPreset = "conservative" | "balanced" | "aggressive";

export interface StrategyConfig {
  threshold: number;          // health ratio (e.g. 1.7)
  mode: "partial_repay";      // currently only partial-repay presets are surfaced
  repayPct: number;           // 1..50
  description: string;
}

export const STRATEGY_PRESETS: Record<StrategyPreset, StrategyConfig> = {
  conservative: {
    threshold:   1.7,
    mode:        "partial_repay",
    repayPct:    30,
    description: "Triggers early, repays heavily — lowest tolerance for health swings.",
  },
  balanced: {
    threshold:   1.4,
    mode:        "partial_repay",
    repayPct:    20,
    description: "Default — fires near typical liquidation risk, modest repay.",
  },
  aggressive: {
    threshold:   1.2,
    mode:        "partial_repay",
    repayPct:    10,
    description: "Tolerates volatility; minimum capital intervention.",
  },
};
