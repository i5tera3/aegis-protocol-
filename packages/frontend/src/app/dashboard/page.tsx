"use client";
import { useEffect, useRef, useMemo, useState } from "react";
import { PublicKey } from "@solana/web3.js";
import { useWallet, useConnection } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { fetchKaminoPositions, fetchSingleObligation, fetchDemoPositions } from "@/lib/kamino";
import { fetchAllUserProtectionConfigs } from "@/lib/anchorClient";
import { tickSimulation } from "@/lib/simulation";
import type { KaminoPosition, ProtectionConfig } from "@/types";
import {
  REFRESH_INTERVAL_MS,
  SIMULATION_WALLET,
  SIM_TICK_MS,
} from "@/lib/constants";
import { useAegisStore } from "@/store/useAegisStore";
import PositionCard from "@/components/PositionCard";
import SimulatePanel from "@/components/SimulatePanel";
import ProtectionTimeline from "@/components/ProtectionTimeline";
import StressTestPanel from "@/components/StressTestPanel";
import RiskSummary from "@/components/RiskSummary";
import { STRATEGY_PRESETS, computeTriggeredDebt } from "@/lib/recommendation";
import type { ProtectionConfig as ProtCfg } from "@/types";
import { formatUsd } from "@/lib/utils";

// ─── Portfolio config ─────────────────────────────────────────────────────────

/** When the wallet has fewer than this many positions, augment with demo positions. */
const DEMO_AUGMENT_THRESHOLD = 3;
/** How many demo positions to fetch when augmenting. */
const DEMO_FETCH_COUNT       = 6;

type FilterTab = "all" | "protected" | "at_risk";

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function DashboardPage() {
  const { publicKey, connected } = useWallet();
  const { connection } = useConnection();
  const { setVisible } = useWalletModal();
  const queryClient   = useQueryClient();

  const {
    simulationMode,
    simPositions,
    protectionConfigs: storedConfigs,
    setSimulationMode,
    initSimPositions,
    applySimTick,
    triggeredAt,
    recordTrigger,
    clearTrigger,
    setProtectionConfig,
  } = useAegisStore();

  // ── Decide which wallet to query ───────────────────────────────────────────
  // In simulation mode we always use the hardcoded demo wallet so no real funds
  // are required.  The page is accessible even when no wallet is connected.
  const fetchWallet  = simulationMode ? SIMULATION_WALLET : publicKey;
  const fetchKey     = fetchWallet?.toBase58() ?? "";
  const isActive     = simulationMode || connected;

  // ── Fetch Kamino positions ─────────────────────────────────────────────────
  const { data: fetchedPositions = [] } = useQuery<KaminoPosition[]>({
    queryKey: ["positions", fetchKey],
    queryFn:  () => fetchKaminoPositions(fetchWallet!),
    enabled:  !!fetchWallet,
    // Simulation owns the refresh cadence via the tick engine — no RQ polling
    refetchInterval: simulationMode ? false : REFRESH_INTERVAL_MS,
    staleTime:       simulationMode ? Infinity : 2_000,
  });

  // ── Augment with curated demo positions if the wallet has very few ────────
  // Always enabled — the dashboard is a portfolio view, and one position is
  // not a portfolio. Demo positions are flagged isDemo:true and badged in UI.
  const shouldAugment = fetchedPositions.length < DEMO_AUGMENT_THRESHOLD;
  const { data: demoPositions = [] } = useQuery<KaminoPosition[]>({
    queryKey: ["demoPositions", DEMO_FETCH_COUNT],
    queryFn:  () => fetchDemoPositions(DEMO_FETCH_COUNT),
    enabled:  shouldAugment,
    refetchInterval: simulationMode ? false : REFRESH_INTERVAL_MS,
    staleTime:       simulationMode ? Infinity : 30_000,
  });

  // ── Seed simulation when positions first arrive ────────────────────────────
  useEffect(() => {
    if (simulationMode && fetchedPositions.length > 0 && simPositions.length === 0) {
      initSimPositions(fetchedPositions);
    }
  }, [simulationMode, fetchedPositions, simPositions.length, initSimPositions]);

  // ── Fetch on-chain protection configs (real mode only) ────────────────────
  const { data: chainConfigs = [] } = useQuery<ProtectionConfig[]>({
    queryKey: ["protectionConfigs", fetchKey],
    queryFn:  () => fetchAllUserProtectionConfigs(connection, publicKey!),
    enabled:  !!publicKey && !simulationMode,
    refetchInterval: REFRESH_INTERVAL_MS,
    staleTime: 2_000,
  });

  // In simulation mode use the store (populated by ProtectionModal sim-save);
  // in real mode use the chain data.
  const activeConfigs: ProtectionConfig[] = useMemo(
    () => simulationMode ? Object.values(storedConfigs) : chainConfigs,
    [simulationMode, storedConfigs, chainConfigs]
  );

  // obligationPubkey → ProtectionConfig for O(1) card lookup
  const configMap = useMemo(() => {
    const m = new Map<string, ProtectionConfig>();
    activeConfigs.forEach((c) => m.set(c.obligationPubkey, c));
    return m;
  }, [activeConfigs]);

  // ── Simulation tick engine ─────────────────────────────────────────────────
  // Refs hold latest values so the setInterval closure never goes stale.
  const simPositionsRef   = useRef<KaminoPosition[]>([]);
  const storedConfigsRef  = useRef<Record<string, ProtectionConfig>>({});
  simPositionsRef.current  = simPositions;
  storedConfigsRef.current = storedConfigs;

  useEffect(() => {
    if (!simulationMode) return;

    const id = setInterval(() => {
      const current = simPositionsRef.current;
      if (current.length === 0) return;
      const result = tickSimulation(current, storedConfigsRef.current);
      applySimTick(result);
    }, SIM_TICK_MS);

    return () => clearInterval(id);
  }, [simulationMode, applySimTick]);

  // ── WebSocket: live health patches (real mode only) ────────────────────────
  const subscriptionsRef = useRef<number[]>([]);
  const positionKeys = fetchedPositions.map((p) => p.obligationPubkey).join(",");

  useEffect(() => {
    if (simulationMode || !publicKey || fetchedPositions.length === 0) return;

    subscriptionsRef.current.forEach((id) => {
      connection.removeAccountChangeListener(id).catch(() => {});
    });
    subscriptionsRef.current = [];

    const ids = fetchedPositions.map((pos) => {
      const obligationKey = new PublicKey(pos.obligationPubkey);
      return connection.onAccountChange(
        obligationKey,
        async () => {
          const updated = await fetchSingleObligation(obligationKey);
          if (!updated) return;
          queryClient.setQueryData<KaminoPosition[]>(
            ["positions", publicKey.toBase58()],
            (prev = []) =>
              prev.map((p) =>
                p.obligationPubkey === updated.obligationPubkey ? updated : p
              )
          );
        },
        "confirmed"
      );
    });

    subscriptionsRef.current = ids;
    return () => {
      ids.forEach((id) => connection.removeAccountChangeListener(id).catch(() => {}));
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [positionKeys, publicKey, connection, simulationMode, queryClient]);

  // ── Portfolio assembly ────────────────────────────────────────────────────
  // 1. Pick base set: simulated positions during sim tick, otherwise live fetch.
  // 2. Merge curated demo positions if there are too few, deduping by pubkey.
  // 3. Sort by health ascending — riskiest at the top so the eye lands on what matters.
  const basePositions = simulationMode ? simPositions : fetchedPositions;

  const portfolio: KaminoPosition[] = useMemo(() => {
    const seen = new Set<string>();
    const merged: KaminoPosition[] = [];
    for (const p of basePositions) {
      if (seen.has(p.obligationPubkey)) continue;
      seen.add(p.obligationPubkey);
      merged.push(p);
    }
    if (basePositions.length < DEMO_AUGMENT_THRESHOLD) {
      for (const p of demoPositions) {
        if (seen.has(p.obligationPubkey)) continue;
        seen.add(p.obligationPubkey);
        merged.push(p);
      }
    }
    // Risk-ascending: lowest health first.  Healthless (0) treated as max risk.
    return merged.slice().sort((a, b) => {
      const ha = a.healthRatio || 0;
      const hb = b.healthRatio || 0;
      // 0 means "no data / dust" — push to end, not front
      if (ha === 0 && hb === 0) return 0;
      if (ha === 0) return 1;
      if (hb === 0) return -1;
      return ha - hb;
    });
  }, [basePositions, demoPositions]);

  // ── Filter tabs ────────────────────────────────────────────────────────────
  const [filterTab, setFilterTab] = useState<FilterTab>("all");

  const isAtRisk = (p: KaminoPosition) =>
    p.healthRatio > 0 && p.healthRatio < 1.5;

  // ── Triggered detection ───────────────────────────────────────────────────
  // A position is "triggered" when it has an active protection config and the
  // current health ratio sits at or below the user-configured threshold.
  // Drives the alert badge, pulse border, banner, summary count, and auto-
  // expand of the per-card SimulatePanel.
  const isTriggered = (p: KaminoPosition): boolean => {
    const cfg = configMap.get(p.obligationPubkey);
    if (!cfg?.isActive) return false;
    if (p.healthRatio <= 0) return false;
    return p.healthRatio <= cfg.healthThreshold;
  };

  const triggeredKeys = useMemo(
    () => new Set(portfolio.filter(isTriggered).map((p) => p.obligationPubkey)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [portfolio, configMap]
  );

  // Sync triggered set with the store: stamp the timestamp on entry, clear on
  // recovery.  Effect — never write state during render.
  useEffect(() => {
    triggeredKeys.forEach((pk) => {
      if (!triggeredAt[pk]) recordTrigger(pk);
    });
    Object.keys(triggeredAt).forEach((pk) => {
      if (!triggeredKeys.has(pk)) clearTrigger(pk);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggeredKeys]);

  const triggeredCount = triggeredKeys.size;

  const filteredPositions: KaminoPosition[] = useMemo(() => {
    if (filterTab === "all") return portfolio;
    if (filterTab === "protected") {
      return portfolio.filter((p) => configMap.get(p.obligationPubkey)?.isActive);
    }
    return portfolio.filter(isAtRisk);
  }, [filterTab, portfolio, configMap]);

  // Backwards-compat alias used further down in render
  const displayPositions = filteredPositions;

  // ── Not active (no wallet, no sim) ────────────────────────────────────────
  if (!isActive) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-20 flex flex-col items-center text-center gap-6">
        <div className="w-16 h-16 rounded-2xl bg-aegis-green/10 border border-aegis-green/30 flex items-center justify-center text-3xl">
          🛡
        </div>
        <h2 className="text-2xl font-bold text-white">Connect your Solflare wallet</h2>
        <p className="text-aegis-muted max-w-sm">
          Connect to view your Kamino positions and activate automated liquidation
          protection — or try the demo without a wallet.
        </p>
        <div className="flex gap-3 flex-wrap justify-center">
          <button
            onClick={() => setVisible(true)}
            className="px-6 py-3 rounded-xl bg-aegis-green text-aegis-bg font-bold text-sm hover:opacity-90 transition-all"
          >
            Connect Solflare
          </button>
          <button
            onClick={() => setSimulationMode(true)}
            className="px-6 py-3 rounded-xl border border-aegis-border text-white text-sm hover:border-aegis-green/40 transition-all"
          >
            Try Demo Mode
          </button>
        </div>
      </div>
    );
  }

  // ── Derived summary stats (aggregated over the full portfolio, not filter) ─
  const totalCollateral = portfolio.reduce((s, p) => s + p.totalCollateralUsd, 0);
  const totalBorrowed   = portfolio.reduce((s, p) => s + p.totalBorrowedUsd,   0);
  const positionsWithHealth = portfolio.filter((p) => p.healthRatio > 0);
  const avgHealth =
    positionsWithHealth.length > 0
      ? positionsWithHealth.reduce((s, p) => s + p.healthRatio, 0) / positionsWithHealth.length
      : 0;
  const atRiskCount    = portfolio.filter(isAtRisk).length;
  const protectedCount = portfolio.filter(
    (p) => configMap.get(p.obligationPubkey)?.isActive
  ).length;
  const displayAddr = simulationMode
    ? SIMULATION_WALLET.toBase58()
    : (publicKey?.toBase58() ?? "");

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      {/* Simulation banner */}
      {simulationMode && (
        <div className="mb-6 flex items-center justify-between px-4 py-2.5 rounded-xl border border-aegis-amber/40 bg-aegis-amber/10">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-aegis-amber animate-pulse" />
            <span className="text-aegis-amber text-xs font-bold font-mono tracking-wide">
              SIMULATION MODE
            </span>
            <span className="text-aegis-muted text-xs">
              — real Kamino data · no transactions sent
            </span>
          </div>
          <button
            onClick={() => setSimulationMode(false)}
            className="text-aegis-muted text-xs hover:text-white transition-colors"
          >
            Exit
          </button>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-white font-bold text-xl">
            {simulationMode ? "Demo Positions" : "Your Positions"}
          </h1>
          <p className="text-aegis-muted text-xs font-mono mt-0.5">
            {displayAddr.slice(0, 8)}...{displayAddr.slice(-4)}
            {simulationMode && (
              <span className="ml-1.5 text-aegis-amber">[demo wallet]</span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-3">
          {!simulationMode && (
            <button
              onClick={() => setSimulationMode(true)}
              className="text-xs text-aegis-muted hover:text-aegis-amber border border-aegis-border hover:border-aegis-amber/40 px-2.5 py-1 rounded-lg transition-all"
            >
              Try Demo
            </button>
          )}
          <Link href="/activity" className="text-xs text-aegis-green hover:underline">
            View all activity
          </Link>
        </div>
      </div>

      {/* Portfolio risk summary — aggregated, debt-weighted */}
      <RiskSummary
        positions={portfolio}
        triggeredDebtUsd={computeTriggeredDebt(portfolio, configMap)}
      />

      {/* Summary bar — aggregated over full portfolio (filter does not affect totals) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-6">
        {[
          { label: "Total Collateral", value: formatUsd(totalCollateral), color: "text-white" },
          { label: "Total Borrowed",   value: formatUsd(totalBorrowed),   color: "text-white" },
          {
            label: "Avg Health",
            value: positionsWithHealth.length > 0 ? `${avgHealth.toFixed(2)}x` : "—",
            color:
              avgHealth >= 1.8 ? "text-aegis-green"
              : avgHealth >= 1.3 ? "text-aegis-amber"
              : "text-aegis-red",
          },
          {
            label: "At Risk",
            value: `${atRiskCount}`,
            color: atRiskCount > 0 ? "text-aegis-red" : "text-aegis-muted",
          },
          {
            label: "Triggered",
            value: `${triggeredCount}`,
            color: triggeredCount > 0 ? "text-aegis-red" : "text-aegis-muted",
          },
          {
            label: "Protected",
            value: `${protectedCount}/${portfolio.length}`,
            color: "text-aegis-green",
          },
        ].map((s) => (
          <div key={s.label} className="bg-aegis-card border border-aegis-border rounded-xl p-4">
            <p className={`font-mono font-bold text-lg ${s.color}`}>{s.value}</p>
            <p className="text-aegis-muted text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filter tabs + bulk action */}
      <div className="flex items-center justify-between gap-2 mb-6 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
        {([
          { id: "all" as FilterTab,       label: `All`,       count: portfolio.length },
          { id: "protected" as FilterTab, label: `Protected`, count: protectedCount },
          { id: "at_risk" as FilterTab,   label: `At Risk`,   count: atRiskCount },
        ]).map((t) => {
          const active = filterTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setFilterTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                active
                  ? "border-aegis-green bg-aegis-green/10 text-aegis-green"
                  : "border-aegis-border text-aegis-muted hover:border-aegis-green/40 hover:text-white"
              }`}
            >
              {t.label}
              <span className={`ml-1.5 font-mono ${active ? "text-aegis-green" : "text-aegis-muted"}`}>
                {t.count}
              </span>
            </button>
          );
        })}
        </div>

        {/* Bulk action — applies the Balanced preset locally to every at-risk
            position. In simulation mode these become ProtectionConfigs immediately;
            in real mode the button is disabled (multi-tx batch is roadmap). */}
        <button
          onClick={() => {
            const atRisk = portfolio.filter(isAtRisk);
            if (atRisk.length === 0) return;
            const balanced = STRATEGY_PRESETS.balanced;
            atRisk.forEach((p) => {
              const cfg: ProtCfg = {
                obligationPubkey: p.obligationPubkey,
                healthThreshold:  balanced.threshold,
                mode:             balanced.mode,
                repayPct:         balanced.repayPct,
                notificationOnly: false,
                isActive:         true,
                lastTriggered:    0,
                triggerCount:     0,
              };
              setProtectionConfig(cfg);
            });
          }}
          disabled={atRiskCount === 0 || !simulationMode}
          title={
            !simulationMode
              ? "Bulk protect requires individual signed transactions — only available in simulation mode."
              : atRiskCount === 0
              ? "No at-risk positions."
              : `Apply Balanced preset to ${atRiskCount} at-risk positions`
          }
          className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
            atRiskCount === 0 || !simulationMode
              ? "border-aegis-border text-aegis-muted opacity-50 cursor-not-allowed"
              : "border-aegis-amber bg-aegis-amber/10 text-aegis-amber hover:bg-aegis-amber/20"
          }`}
        >
          Protect All At-Risk
          {atRiskCount > 0 && (
            <span className="ml-1.5 font-mono">{atRiskCount}</span>
          )}
        </button>
      </div>

      {/* Position cards */}
      {displayPositions.length === 0 ? (
        <div className="text-center py-16">
          {portfolio.length > 0 ? (
            <>
              <p className="text-aegis-muted text-lg">
                No positions match the &ldquo;{filterTab === "at_risk" ? "At Risk" : "Protected"}&rdquo; filter.
              </p>
              <button
                onClick={() => setFilterTab("all")}
                className="mt-3 text-aegis-green text-sm hover:underline"
              >
                Show all positions →
              </button>
            </>
          ) : (
            <>
              <p className="text-aegis-muted text-lg">
                {simulationMode ? "Loading demo positions…" : "No Kamino positions found."}
              </p>
              {!simulationMode && (
                <p className="text-aegis-muted text-sm mt-2">
                  Deposit collateral on{" "}
                  <a
                    href="https://app.kamino.finance"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-aegis-green hover:underline"
                  >
                    Kamino Finance
                  </a>{" "}
                  to get started.
                </p>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {displayPositions.map((pos) => {
            const triggered = triggeredKeys.has(pos.obligationPubkey);
            return (
            <div key={pos.obligationPubkey} className="flex flex-col">
              <PositionCard
                position={pos}
                protectionConfig={configMap.get(pos.obligationPubkey) ?? null}
                isTriggered={triggered}
                triggeredAt={triggeredAt[pos.obligationPubkey]}
              />
              <SimulatePanel
                obligationPubkey={pos.obligationPubkey}
                health={pos.healthRatio}
                autoExpand={triggered}
              />
              <StressTestPanel position={pos} />
              <ProtectionTimeline obligationPubkey={pos.obligationPubkey} />
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
