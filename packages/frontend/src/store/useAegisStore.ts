/**
 * Aegis Protocol Zustand store.
 *
 * Split into two logical sections:
 *
 * ① Persisted wallet state
 *     protectionConfigs  — on-chain UserProtectionConfig cache, keyed by
 *                          obligationPubkey.  Written by ProtectionModal after
 *                          a successful registerProtection / updateProtection tx,
 *                          and in simulation mode (no tx).
 *
 * ② Ephemeral simulation state  (never persisted)
 *     simulationMode     — toggled by the dashboard toolbar.
 *     simPositions       — real Kamino positions seeded from SIMULATION_WALLET,
 *                          then mutated each tick by the simulation engine.
 *     localEvents        — ProtectionEvents emitted by the simulation engine,
 *                          displayed alongside real on-chain events.
 */
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { KaminoPosition, ProtectionConfig, ProtectionEvent } from "@/types";
import { SIMULATION_MODE_DEFAULT } from "@/lib/constants";
import type { SimTickResult } from "@/lib/simulation";

// ─── Store shape ──────────────────────────────────────────────────────────────

interface AegisStore {
  // ── Persisted ──────────────────────────────────────────────────────────────
  /** obligationPubkey → ProtectionConfig */
  protectionConfigs: Record<string, ProtectionConfig>;

  setProtectionConfig:    (cfg: ProtectionConfig) => void;
  removeProtectionConfig: (obligationPubkey: string) => void;
  /** Call on wallet disconnect to wipe per-wallet state. */
  clearWalletState:       () => void;

  // ── Simulation (ephemeral) ─────────────────────────────────────────────────
  simulationMode: boolean;
  /** Real positions seeded from SIMULATION_WALLET, health-modified each tick. */
  simPositions:   KaminoPosition[];
  /** Simulation-generated ProtectionEvents (shown in activity feed). */
  localEvents:    ProtectionEvent[];

  setSimulationMode: (enabled: boolean) => void;
  /** Seed the simulation from freshly fetched real positions. */
  initSimPositions:  (positions: KaminoPosition[]) => void;
  /** Apply one tick result from the simulation engine. */
  applySimTick:      (result: SimTickResult) => void;
  /** Reset all simulation state and turn the mode off. */
  clearSimulation:   () => void;

  // ── Alert tracking (ephemeral) ─────────────────────────────────────────────
  /** Map obligationPubkey → ms timestamp when the position first crossed below
   *  its protection threshold and entered triggered state.  Cleared when the
   *  position recovers above threshold. */
  triggeredAt: Record<string, number>;

  /** Mark a position as triggered (no-op if already marked). */
  recordTrigger: (obligationPubkey: string) => void;
  /** Clear a position's triggered state when it recovers. */
  clearTrigger:  (obligationPubkey: string) => void;

  // ── Per-position protection history (persisted) ───────────────────────────
  /** obligationPubkey → newest-first list of HistoryEntry (capped at 50). */
  protectionHistory: Record<string, HistoryEntry[]>;

  appendProtectionHistory: (obligationPubkey: string, entry: HistoryEntry) => void;
  clearProtectionHistory:  (obligationPubkey: string) => void;
}

/** A single timeline entry for a position — preview (sim) or execute (devnet). */
export interface HistoryEntry {
  id: string;
  time: number;
  kind: "preview" | "execute";
  status: "success" | "failed";
  /** present on preview entries (from simulateTransaction) */
  unitsConsumed?: number;
  /** present on execute entries (real signed tx on devnet) */
  txSignature?: string;
  explorerUrl?: string;
  /** human-readable error message, if status is failed */
  errMessage?: string;
}

// ─── Store ────────────────────────────────────────────────────────────────────

export const useAegisStore = create<AegisStore>()(
  persist(
    (set) => ({
      // ── Persisted defaults ────────────────────────────────────────────────
      protectionConfigs: {},

      setProtectionConfig: (cfg) =>
        set((s) => ({
          protectionConfigs: {
            ...s.protectionConfigs,
            [cfg.obligationPubkey]: cfg,
          },
        })),

      removeProtectionConfig: (obligationPubkey) =>
        set((s) => {
          const next = { ...s.protectionConfigs };
          delete next[obligationPubkey];
          return { protectionConfigs: next };
        }),

      clearWalletState: () => set({ protectionConfigs: {} }),

      // ── Simulation defaults (ephemeral) ───────────────────────────────────
      simulationMode: SIMULATION_MODE_DEFAULT,
      simPositions:   [],
      localEvents:    [],

      setSimulationMode: (enabled) =>
        set(enabled
          ? { simulationMode: true }
          : { simulationMode: false, simPositions: [], localEvents: [] }
        ),

      initSimPositions: (positions) =>
        set({ simPositions: positions }),

      applySimTick: ({ positions, newEvents }) =>
        set((s) => ({
          simPositions: positions,
          localEvents:
            newEvents.length > 0
              // Prepend new events; cap the list at 50
              ? [...newEvents, ...s.localEvents].slice(0, 50)
              : s.localEvents,
        })),

      clearSimulation: () =>
        set({ simulationMode: false, simPositions: [], localEvents: [] }),

      // ── Alert tracking ────────────────────────────────────────────────────
      triggeredAt: {},

      recordTrigger: (obligationPubkey) =>
        set((s) => {
          if (s.triggeredAt[obligationPubkey]) return s; // preserve original ts
          return {
            triggeredAt: { ...s.triggeredAt, [obligationPubkey]: Date.now() },
          };
        }),

      clearTrigger: (obligationPubkey) =>
        set((s) => {
          if (!s.triggeredAt[obligationPubkey]) return s;
          const next = { ...s.triggeredAt };
          delete next[obligationPubkey];
          return { triggeredAt: next };
        }),

      // ── Protection history (persisted) ────────────────────────────────────
      protectionHistory: {},

      appendProtectionHistory: (obligationPubkey, entry) =>
        set((s) => {
          const prev = s.protectionHistory[obligationPubkey] ?? [];
          // Newest first, cap at 50 to keep localStorage bounded
          const next = [entry, ...prev].slice(0, 50);
          return {
            protectionHistory: {
              ...s.protectionHistory,
              [obligationPubkey]: next,
            },
          };
        }),

      clearProtectionHistory: (obligationPubkey) =>
        set((s) => {
          if (!s.protectionHistory[obligationPubkey]) return s;
          const next = { ...s.protectionHistory };
          delete next[obligationPubkey];
          return { protectionHistory: next };
        }),
    }),
    {
      name: "aegis-store-v1",
      // Persist protection configs + protection history.  Everything else
      // (sim positions, live health, triggered timestamps, local sim events)
      // is ephemeral by design.
      partialize: (s) => ({
        protectionConfigs: s.protectionConfigs,
        protectionHistory: s.protectionHistory,
      }),
    }
  )
);
