"use client";
import { useState, useEffect } from "react";
import { PublicKey } from "@solana/web3.js";
import { useConnection, useAnchorWallet, useWallet } from "@solana/wallet-adapter-react";
import { useQueryClient } from "@tanstack/react-query";
import type { KaminoPosition, ProtectionConfig } from "@/types";
import HealthGauge from "./HealthGauge";
import { formatUsd } from "@/lib/utils";
import {
  registerProtection,
  updateProtection,
  deactivateProtection,
  anchorErrorMessage,
} from "@/lib/anchorClient";
import { REPAY_PCT_MIN, REPAY_PCT_MAX } from "@/lib/constants";
import { useAegisStore } from "@/store/useAegisStore";
import { STRATEGY_PRESETS, type StrategyPreset } from "@/lib/recommendation";

// ─── Props ────────────────────────────────────────────────────────────────────

interface Props {
  position: KaminoPosition;
  protectionConfig: ProtectionConfig | null;
  open: boolean;
  onClose: () => void;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function ProtectionModal({
  position: pos,
  protectionConfig: cfg,
  open,
  onClose,
}: Props) {
  const { connection } = useConnection();
  const wallet         = useAnchorWallet();
  const { publicKey }  = useWallet();
  const queryClient    = useQueryClient();

  const {
    simulationMode,
    setProtectionConfig,
    removeProtectionConfig,
  } = useAegisStore();

  // ── Form state ─────────────────────────────────────────────────────────────
  const [threshold,  setThreshold ] = useState(cfg?.healthThreshold ?? 1.4);
  const [mode,       setMode      ] = useState<"notify" | "partial_repay">(cfg?.mode ?? "partial_repay");
  const [repayPct,   setRepayPct  ] = useState(cfg?.repayPct ?? 20);

  // ── UI state ───────────────────────────────────────────────────────────────
  const [loading,         setLoading        ] = useState(false);
  const [done,            setDone           ] = useState(false);
  const [error,           setError          ] = useState<string | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);

  // Sync form + reset transient state whenever the modal opens/closes
  useEffect(() => {
    if (!open) {
      setError(null);
      setDone(false);
      setConfirmingRemove(false);
    } else {
      setThreshold(cfg?.healthThreshold ?? 1.4);
      setMode(cfg?.mode ?? "partial_repay");
      setRepayPct(cfg?.repayPct ?? 20);
    }
  }, [open, cfg]);

  if (!open) return null;

  // ── Derived display values ─────────────────────────────────────────────────
  const collateralSymbol = pos.deposits[0]?.symbol ?? "?";
  const debtSymbol       = pos.borrows[0]?.symbol  ?? "?";
  const estimatedRepay   = (pos.totalBorrowedUsd * repayPct) / 100;
  const projectedHealth  = pos.healthRatio * (1 + (repayPct / 100) * 0.6);
  const walletKey        = publicKey?.toBase58() ?? "";

  // ── Simulation helpers ─────────────────────────────────────────────────────

  /** Build a local ProtectionConfig without sending any transaction. */
  function saveSimConfig() {
    const simCfg: ProtectionConfig = {
      obligationPubkey: pos.obligationPubkey,
      healthThreshold:  threshold,
      mode,
      repayPct,
      notificationOnly: mode === "notify",
      isActive:         true,
      lastTriggered:    0,
      triggerCount:     0,
    };
    setProtectionConfig(simCfg);
    setDone(true);
    setTimeout(() => { setDone(false); onClose(); }, 1200);
  }

  // ── Handlers ───────────────────────────────────────────────────────────────

  async function handleSave() {
    // ── Simulation path ──────────────────────────────────────────────────────
    if (simulationMode) {
      saveSimConfig();
      return;
    }

    // ── Real transaction path ────────────────────────────────────────────────
    if (!wallet) { setError("Wallet not connected."); return; }
    setLoading(true);
    setError(null);
    try {
      const obligationPk    = new PublicKey(pos.obligationPubkey);
      const notificationOnly = mode === "notify";

      if (cfg?.isActive) {
        await updateProtection(connection, wallet, obligationPk, threshold, mode, repayPct, notificationOnly);
      } else {
        await registerProtection(connection, wallet, obligationPk, threshold, mode, repayPct, notificationOnly);
      }

      await queryClient.invalidateQueries({ queryKey: ["protectionConfigs", walletKey] });
      setDone(true);
      setTimeout(() => { setDone(false); onClose(); }, 1200);
    } catch (err) {
      setError(anchorErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }

  async function handleDeactivate() {
    // ── Simulation path ──────────────────────────────────────────────────────
    if (simulationMode) {
      removeProtectionConfig(pos.obligationPubkey);
      onClose();
      return;
    }

    // ── Real transaction path ────────────────────────────────────────────────
    if (!wallet) { setError("Wallet not connected."); return; }
    setLoading(true);
    setError(null);
    try {
      await deactivateProtection(connection, wallet, new PublicKey(pos.obligationPubkey));
      await queryClient.invalidateQueries({ queryKey: ["protectionConfigs", walletKey] });
      onClose();
    } catch (err) {
      setError(anchorErrorMessage(err));
    } finally {
      setLoading(false);
      setConfirmingRemove(false);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-aegis-card border border-aegis-border rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Title */}
        <div className="flex items-center justify-between mb-5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-white font-bold text-base">
                {collateralSymbol}/{debtSymbol} Protection
              </h2>
              {simulationMode && (
                <span className="text-[10px] font-bold font-mono text-aegis-amber border border-aegis-amber/40 bg-aegis-amber/10 px-1.5 py-0.5 rounded">
                  SIM
                </span>
              )}
            </div>
            <p className="text-aegis-muted text-xs mt-0.5 font-mono">
              {pos.obligationPubkey.slice(0, 12)}...
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-aegis-muted hover:text-white text-xl leading-none"
          >
            &times;
          </button>
        </div>

        {/* Health gauge preview */}
        <div className="flex justify-center mb-5">
          <HealthGauge value={pos.healthRatio} threshold={threshold} size={130} />
        </div>

        {/* Strategy presets */}
        <div className="mb-4">
          <p className="text-xs text-aegis-muted mb-2">Strategy preset</p>
          <div className="grid grid-cols-3 gap-2">
            {(Object.keys(STRATEGY_PRESETS) as StrategyPreset[]).map((key) => {
              const preset = STRATEGY_PRESETS[key];
              const matches =
                Math.abs(threshold - preset.threshold) < 0.005 &&
                mode === preset.mode &&
                repayPct === preset.repayPct;
              return (
                <button
                  key={key}
                  onClick={() => {
                    setThreshold(preset.threshold);
                    setMode(preset.mode);
                    setRepayPct(preset.repayPct);
                  }}
                  title={preset.description}
                  className={`py-2 px-2 rounded-lg text-[11px] font-bold border transition-all capitalize ${
                    matches
                      ? "border-aegis-green bg-aegis-green/10 text-aegis-green"
                      : "border-aegis-border text-aegis-muted hover:border-aegis-green/40 hover:text-white"
                  }`}
                >
                  {key}
                  <span className="block font-mono text-[10px] opacity-75 mt-0.5">
                    {preset.threshold.toFixed(2)}x · {preset.repayPct}%
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Threshold slider */}
        <div className="mb-4">
          <div className="flex justify-between mb-1">
            <span className="text-xs text-aegis-muted">Protection Threshold</span>
            <span className="text-xs font-mono text-aegis-green font-bold">
              {threshold.toFixed(2)}x
            </span>
          </div>
          <input
            type="range" min="110" max="200" value={Math.round(threshold * 100)}
            onChange={(e) => setThreshold(Number(e.target.value) / 100)}
            className="w-full accent-[#00C27B]"
          />
          <div className="flex justify-between text-xs text-aegis-muted mt-0.5">
            <span>1.10x</span><span>2.00x</span>
          </div>
        </div>

        {/* Mode selector */}
        <div className="mb-4">
          <p className="text-xs text-aegis-muted mb-2">Protection Mode</p>
          <div className="grid grid-cols-2 gap-2">
            {(["notify", "partial_repay"] as const).map((m) => (
              <button
                key={m} onClick={() => setMode(m)}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                  mode === m
                    ? "border-aegis-green bg-aegis-green/10 text-aegis-green"
                    : "border-aegis-border text-aegis-muted hover:border-aegis-green/40"
                }`}
              >
                {m === "notify" ? "Notify Only" : "Partial Repay"}
              </button>
            ))}
          </div>
        </div>

        {/* Repay slider */}
        {mode === "partial_repay" && (
          <div className="mb-4">
            <div className="flex justify-between mb-1">
              <span className="text-xs text-aegis-muted">Repay Amount</span>
              <span className="text-xs font-mono text-aegis-amber font-bold">
                {repayPct}%&nbsp;&middot;&nbsp;{formatUsd(estimatedRepay)}
              </span>
            </div>
            <input
              type="range" min={REPAY_PCT_MIN} max={REPAY_PCT_MAX} step="1"
              value={repayPct}
              onChange={(e) => setRepayPct(Number(e.target.value))}
              className="w-full accent-[#E8A020]"
            />
            <div className="flex justify-between text-xs text-aegis-muted mt-0.5">
              <span>{REPAY_PCT_MIN}%</span><span>{REPAY_PCT_MAX}%</span>
            </div>
          </div>
        )}

        {/* Projection */}
        {mode === "partial_repay" && (
          <div className="bg-aegis-bg rounded-lg p-3 mb-4 flex justify-between text-xs">
            <div>
              <p className="text-aegis-muted">Health after protection</p>
              <p className="text-aegis-green font-mono font-bold">{projectedHealth.toFixed(2)}x</p>
            </div>
            <div className="text-right">
              <p className="text-aegis-muted">Repay amount</p>
              <p className="text-aegis-amber font-mono font-bold">
                ~{formatUsd(estimatedRepay)}
              </p>
            </div>
          </div>
        )}

        {/* Inline error */}
        {error && <p className="text-aegis-red text-xs mb-3 text-center">{error}</p>}

        {/* Action buttons */}
        <div className="flex gap-2">
          {cfg?.isActive && !confirmingRemove && (
            <button
              onClick={() => setConfirmingRemove(true)}
              className="flex-1 py-2.5 rounded-lg border border-aegis-red/40 text-aegis-red text-sm font-bold hover:bg-aegis-red/10 transition-all"
            >
              Remove
            </button>
          )}

          {cfg?.isActive && confirmingRemove && (
            <>
              <button
                onClick={handleDeactivate} disabled={loading}
                className="flex-1 py-2.5 rounded-lg bg-aegis-red/20 border border-aegis-red text-aegis-red text-sm font-bold hover:bg-aegis-red/30 transition-all disabled:opacity-50"
              >
                {loading ? "Removing…" : "Confirm Remove"}
              </button>
              <button
                onClick={() => setConfirmingRemove(false)}
                className="flex-1 py-2.5 rounded-lg border border-aegis-border text-aegis-muted text-sm font-bold hover:border-aegis-green/40 transition-all"
              >
                Cancel
              </button>
            </>
          )}

          {!confirmingRemove && (
            <button
              onClick={handleSave} disabled={loading || done}
              className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${
                done    ? "bg-aegis-green/20 text-aegis-green border border-aegis-green"
                : loading ? "bg-aegis-green/50 text-aegis-bg cursor-not-allowed"
                : "bg-aegis-green text-aegis-bg hover:opacity-90"
              }`}
            >
              {done    ? "✓ Saved"
               : loading ? "Signing in Solflare…"
               : simulationMode ? (cfg?.isActive ? "Update [SIM]" : "Activate [SIM]")
               : cfg?.isActive ? "Update Protection"
               : "Activate Protection"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
