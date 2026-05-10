/**
 * Pure simulation engine for Aegis Protocol demo / hybrid mode.
 *
 * No side-effects — every function takes immutable inputs and returns new
 * objects.  The dashboard page owns the ticker (setInterval) and hands results
 * to the Zustand store.
 *
 * Health model
 * ────────────
 * healthRatio = 1 / borrowUtilizationRate
 *
 * Degradation: subtract SIM_HEALTH_DROP_PER_TICK each tick (collateral price
 * falling scenario).  totalBorrowedUsd is unchanged during degradation.
 *
 * Protection execution: reduce debt by repayPct %.
 *   newDebt   = oldDebt × (1 − repayPct/100)
 *   newHealth = oldHealth × oldDebt / newDebt
 *             = oldHealth / (1 − repayPct/100)
 *
 * This keeps healthRatio and totalBorrowedUsd consistent with each other.
 */

import type { KaminoPosition, ProtectionConfig, ProtectionEvent } from "@/types";
import {
  SIM_HEALTH_DROP_PER_TICK,
  SIM_DEFAULT_THRESHOLD,
  SIM_DEFAULT_REPAY_PCT,
} from "@/lib/constants";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface SimTickResult {
  /** Updated positions (new objects — never mutated in place). */
  positions: KaminoPosition[];
  /** ProtectionEvents emitted this tick (0 or 1 per position). */
  newEvents: ProtectionEvent[];
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Advance the simulation by one tick.
 *
 * @param positions   Current simulated positions (from store).
 * @param configs     Map of obligationPubkey → ProtectionConfig.  Any position
 *                    without an entry uses SIM_DEFAULT_* constants.
 */
export function tickSimulation(
  positions: KaminoPosition[],
  configs: Record<string, ProtectionConfig | undefined>
): SimTickResult {
  const newEvents: ProtectionEvent[] = [];

  const updated = positions.map((pos): KaminoPosition => {
    const cfg        = configs[pos.obligationPubkey];
    const threshold  = cfg?.healthThreshold ?? SIM_DEFAULT_THRESHOLD;
    const repayPct   = (cfg?.repayPct ?? SIM_DEFAULT_REPAY_PCT) / 100;

    const prevHealth = pos.healthRatio;
    const nextHealth = Math.max(prevHealth - SIM_HEALTH_DROP_PER_TICK, 0.05);

    // Trigger conditions:
    //   (a) classic crossing: health was above threshold and now drops below, OR
    //   (b) starts-underwater: position was already below threshold when sim
    //       began — fire on the first tick instead of getting stuck forever.
    const crossingDown   = prevHealth >= threshold && nextHealth < threshold;
    const startsUnderwater = prevHealth < threshold && pos.totalBorrowedUsd > 0;

    if (crossingDown || startsUnderwater) {
      return applySimProtection(pos, nextHealth, repayPct, newEvents);
    }

    return { ...pos, healthRatio: parseFloat(nextHealth.toFixed(4)) };
  });

  return { positions: updated, newEvents };
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Execute a simulated protection on `pos`:
 *   1. Reduce totalBorrowedUsd and borrows[0].usdValue / amount by repayPct.
 *   2. Recalculate healthRatio proportionally.
 *   3. Push a ProtectionEvent onto newEvents.
 *
 * Returns the updated position.
 */
function applySimProtection(
  pos: KaminoPosition,
  healthBefore: number,
  repayFraction: number,
  newEvents: ProtectionEvent[]
): KaminoPosition {
  const repayAmount    = pos.totalBorrowedUsd * repayFraction;
  const newBorrowed    = pos.totalBorrowedUsd - repayAmount;

  // health ∝ 1/debt  →  newHealth = healthBefore / (1 - repayFraction)
  // For positions that arrive already underwater (healthBefore ≈ 0 from a
  // dust seed), the multiplier alone can't lift health back above the alert
  // threshold and the sim cycle stalls.  Derive a fallback from the new LTV
  // vs liqThreshold ratio; clamp the resulting health to ≥ 1.5 (target) so
  // the protection action is visibly meaningful in the demo.
  const newCurrentLtv =
    pos.totalCollateralUsd > 0 ? newBorrowed / pos.totalCollateralUsd : 0;

  let healthAfter = healthBefore / (1 - repayFraction);
  if (healthAfter < 1.5) {
    if (pos.liqThreshold > 0 && newCurrentLtv > 0) {
      healthAfter = pos.liqThreshold / newCurrentLtv;
    }
    if (healthAfter < 1.5) healthAfter = 1.5;
  }
  healthAfter = parseFloat(healthAfter.toFixed(4));
  // Real DFlow / Jupiter routing is roadmap; until those quotes are wired,
  // simulated events emit 0 savings rather than a fabricated multiplier.
  const dflowSavingsUsd = 0;

  // Update the primary borrow entry (index 0)
  const updatedBorrows = pos.borrows.map((b, i) => {
    if (i !== 0) return b;
    return {
      ...b,
      usdValue: Math.max(b.usdValue - repayAmount, 0),
      amount:   b.amount * (1 - repayFraction),
    };
  });

  // Emit event
  newEvents.push({
    id:                 `sim-${Date.now()}-${pos.obligationPubkey.slice(0, 8)}`,
    userShort:          "Demo...Mode",
    obligationPubkey:   pos.obligationPubkey,
    healthBefore:       parseFloat(healthBefore.toFixed(4)),
    healthAfter,
    amountProtectedUsd: repayAmount,
    dflowSavingsUsd,
    timestamp:          Date.now(),
    // pdaPubkey is used as the Explorer link — prefix marks it as local-only
    pdaPubkey:          `sim-${pos.obligationPubkey}`,
  });

  return {
    ...pos,
    healthRatio:      healthAfter,
    totalBorrowedUsd: newBorrowed,
    currentLtv:       parseFloat(newCurrentLtv.toFixed(4)),
    borrows:          updatedBorrows,
  };
}
