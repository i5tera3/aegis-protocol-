"use client";
import { useState } from "react";
import type { KaminoPosition } from "@/types";
import { projectHealthUnderDrop } from "@/lib/recommendation";

interface Props {
  position: KaminoPosition;
}

const DROPS = [-0.05, -0.10, -0.20] as const;

export default function StressTestPanel({ position }: Props) {
  const [selected, setSelected] = useState<number | null>(null);

  const projection = selected !== null
    ? projectHealthUnderDrop(position, selected)
    : null;

  const projectedColorCls = !projection
    ? "text-aegis-muted"
    : projection.wouldLiquidate
    ? "text-aegis-red"
    : projection.projectedHealth < 1.5
    ? "text-aegis-amber"
    : "text-aegis-green";

  return (
    <div className="mt-2 bg-aegis-card border border-aegis-border rounded-xl p-3">
      <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono mb-2">
        Stress test · collateral drop
      </p>

      <div className="flex gap-1.5 mb-2">
        {DROPS.map((d) => {
          const active = selected === d;
          return (
            <button
              key={d}
              onClick={() => setSelected(active ? null : d)}
              className={`flex-1 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                active
                  ? "border-aegis-amber bg-aegis-amber/10 text-aegis-amber"
                  : "border-aegis-border text-aegis-muted hover:border-aegis-amber/40 hover:text-white"
              }`}
            >
              {(d * 100).toFixed(0)}%
            </button>
          );
        })}
      </div>

      {projection !== null ? (
        <div className="text-xs font-mono space-y-1 mt-2 pt-2 border-t border-aegis-border">
          <div className="flex justify-between">
            <span className="text-aegis-muted">current health</span>
            <span className="text-white font-bold">{position.healthRatio.toFixed(2)}x</span>
          </div>
          <div className="flex justify-between">
            <span className="text-aegis-muted">projected health</span>
            <span className={`font-bold ${projectedColorCls}`}>
              {projection.projectedHealth.toFixed(2)}x
            </span>
          </div>
          <div className={`text-[11px] mt-1.5 font-bold ${projection.wouldLiquidate ? "text-aegis-red" : "text-aegis-muted"}`}>
            {projection.wouldLiquidate
              ? "⚠ Position would be liquidated"
              : "✓ Position survives this drop"}
          </div>
        </div>
      ) : (
        <p className="text-aegis-muted text-[11px] font-mono mt-1">
          Select a drop scenario to project liquidation risk.
        </p>
      )}
    </div>
  );
}
