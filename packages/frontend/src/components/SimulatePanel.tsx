"use client";
import { useState, useRef, useEffect } from "react";
import { useAegisStore } from "@/store/useAegisStore";

interface SimulatePanelProps {
  obligationPubkey: string;
  health?: number;
  /** When true, auto-open the panel one time (e.g. position became triggered). */
  autoExpand?: boolean;
}

interface SimulateResponse {
  obligationPubkey: string;
  pickedAutomatically: boolean;
  payer: string;
  unitsConsumed: number;
  err: any;
  logs: string[];
}

interface ExecuteResponse {
  signature: string;
  explorer: string;
  payer: string;
  programId?: string;
  eventPda?: string;
  usedAirdrop?: boolean;
}

function shorten(pk: string): string {
  if (!pk || pk.length < 12) return pk ?? "";
  return `${pk.slice(0, 6)}…${pk.slice(-4)}`;
}

function newId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function SimulatePanel({ obligationPubkey, health, autoExpand }: SimulatePanelProps) {
  const [expanded, setExpanded]       = useState(false);
  // Auto-expand exactly once when the parent flips autoExpand → true.
  // After that the user is in control; we don't fight them re-closing it.
  const hasAutoExpanded = useRef(false);
  useEffect(() => {
    if (autoExpand && !hasAutoExpanded.current) {
      setExpanded(true);
      hasAutoExpanded.current = true;
    }
  }, [autoExpand]);
  const [loading, setLoading]         = useState(false);
  const [result, setResult]           = useState<SimulateResponse | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [inspectOpen, setInspectOpen] = useState(false);

  const appendProtectionHistory = useAegisStore((s) => s.appendProtectionHistory);

  // ── Devnet execution state ─────────────────────────────────────────────────
  const [executing, setExecuting]         = useState(false);
  const [execResult, setExecResult]       = useState<ExecuteResponse | null>(null);
  const [execError, setExecError]         = useState<string | null>(null);

  const resultRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (result && resultRef.current) {
      resultRef.current.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [result]);

  async function runExecute() {
    setExecuting(true);
    setExecError(null);
    try {
      const res = await fetch("/api/execute", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ obligationPubkey }),
      });

      const text = await res.text();
      let json: any;
      try { json = JSON.parse(text); }
      catch { throw new Error(`Non-JSON response (${res.status}): ${text.slice(0, 200)}`); }

      if (!res.ok) {
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      }

      const data = json as ExecuteResponse;
      setExecResult(data);

      // Persist to per-position timeline
      appendProtectionHistory(obligationPubkey, {
        id:         newId(),
        time:       Date.now(),
        kind:       "execute",
        status:     "success",
        txSignature: data.signature,
        explorerUrl: data.explorer,
      });
    } catch (e: any) {
      const msg = e?.message ?? "Execution failed";
      setExecError(msg);
      setExecResult(null);
      appendProtectionHistory(obligationPubkey, {
        id:        newId(),
        time:      Date.now(),
        kind:      "execute",
        status:    "failed",
        errMessage: msg,
      });
    } finally {
      setExecuting(false);
    }
  }

  async function runSimulate() {
    setLoading(true);
    setError(null);
    setExecResult(null);
    setExecError(null);
    try {
      const res = await fetch("/api/simulate", {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify({ obligationPubkey }),
      });

      const text = await res.text();
      let json: any;
      try { json = JSON.parse(text); }
      catch { throw new Error(`Non-JSON response (${res.status}): ${text.slice(0, 200)}`); }

      if (!res.ok) {
        throw new Error(json?.error ?? `HTTP ${res.status}`);
      }

      const data = json as SimulateResponse;
      setResult(data);

      // Persist to per-position timeline
      appendProtectionHistory(obligationPubkey, {
        id:            newId(),
        time:          Date.now(),
        kind:          "preview",
        status:        data.err ? "failed" : "success",
        unitsConsumed: data.unitsConsumed,
        errMessage:    data.err ? JSON.stringify(data.err) : undefined,
      });
    } catch (e: any) {
      const msg = e?.message ?? "Request failed";
      setError(msg);
      setResult(null);
      appendProtectionHistory(obligationPubkey, {
        id:        newId(),
        time:      Date.now(),
        kind:      "preview",
        status:    "failed",
        errMessage: msg,
      });
    } finally {
      setLoading(false);
    }
  }

  const status: "success" | "failed" | null = result
    ? (result.err ? "failed" : "success")
    : null;

  if (!expanded) {
    return (
      <button
        onClick={() => setExpanded(true)}
        className="w-full mt-2 py-2 rounded-lg border border-aegis-green/40 text-aegis-green text-xs font-bold hover:bg-aegis-green/10 transition-all"
      >
        Preview Protection
      </button>
    );
  }

  return (
    <div className="mt-3 bg-aegis-card border border-aegis-border rounded-xl p-4">
      {/* Context header */}
      <div className="flex items-start justify-between mb-3">
        <div>
          <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono">
            Simulating for
          </p>
          <p className="text-white text-xs font-mono mt-0.5 break-all">
            {shorten(obligationPubkey)}
          </p>
          {typeof health === "number" && (
            <p className="text-aegis-muted text-xs font-mono mt-0.5">
              Health: <span className="text-white font-bold">{health.toFixed(2)}x</span>
            </p>
          )}
        </div>
        <button
          onClick={() => { setExpanded(false); setResult(null); setError(null); }}
          className="text-aegis-muted hover:text-white text-xl leading-none"
          aria-label="Close"
        >
          &times;
        </button>
      </div>

      {/* Action button */}
      <button
        onClick={runSimulate}
        disabled={loading}
        className={`w-full py-2 rounded-lg text-sm font-bold transition-all ${
          loading
            ? "bg-aegis-green/40 text-aegis-bg cursor-not-allowed"
            : "bg-aegis-green text-aegis-bg hover:opacity-90"
        }`}
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <span className="inline-block w-3 h-3 border-2 border-aegis-bg border-t-transparent rounded-full animate-spin" />
            Simulating…
          </span>
        ) : (
          "Preview Protection"
        )}
      </button>

      {/* Error */}
      {error && (
        <div className="mt-3 px-3 py-2 rounded-lg border border-aegis-red/40 bg-aegis-red/10 text-aegis-red text-xs font-mono break-all">
          {error}
        </div>
      )}

      {/* Result panel */}
      {result && (
        <div ref={resultRef} className="mt-3 border border-aegis-border rounded-lg p-3 bg-aegis-bg">
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs font-mono mb-3">
            <div>
              <p className="text-aegis-muted">obligation</p>
              <p className="text-white break-all">{result.obligationPubkey}</p>
            </div>
            <div>
              <p className="text-aegis-muted">payer</p>
              <p className="text-white break-all">{result.payer}</p>
            </div>
            <div>
              <p className="text-aegis-muted">unitsConsumed</p>
              <p className="text-aegis-green font-bold">{result.unitsConsumed}</p>
            </div>
            <div>
              <p className="text-aegis-muted">status</p>
              <p className={`font-bold ${
                status === "success" ? "text-aegis-green" : "text-aegis-red"
              }`}>
                {status === "success" ? "Success" : `Failed: ${JSON.stringify(result.err)}`}
              </p>
            </div>
          </div>

          {/* Impact block */}
          <div className="border-t border-aegis-border pt-3 mb-3">
            <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono mb-1.5">
              If executed now
            </p>
            {status === "success" ? (
              <div className="text-xs font-mono space-y-0.5">
                <p className="text-aegis-green">✓ Transaction succeeds</p>
                <p className="text-aegis-green">✓ {result.unitsConsumed} compute units used</p>
              </div>
            ) : (
              <div className="text-xs font-mono space-y-0.5">
                <p className="text-aegis-red">✗ Execution failed</p>
                <p className="text-aegis-muted break-all">
                  {JSON.stringify(result.err)}
                </p>
              </div>
            )}
          </div>

          {/* Execution proof */}
          <p className="text-[10px] font-mono text-aegis-muted border-t border-aegis-border pt-2 mb-3">
            Executed via simulateTransaction on Solana mainnet RPC
          </p>

          {/* Log preview */}
          <div className="border-t border-aegis-border pt-3">
            <p className="text-aegis-muted text-xs mb-1.5 font-mono">
              logs (first 3 of {result.logs.length})
            </p>
            <pre className="text-xs font-mono text-aegis-muted whitespace-pre-wrap break-all">
{result.logs.slice(0, 3).join("\n") || "(no logs)"}
            </pre>
          </div>

          <button
            onClick={() => setInspectOpen(true)}
            className="mt-3 text-xs font-mono text-aegis-green hover:underline"
          >
            Inspect Transaction →
          </button>

          {/* ── Devnet execution section ── */}
          {status === "success" && (
            <div className="mt-4 pt-3 border-t border-aegis-border">
              {!execResult && (
                <button
                  onClick={runExecute}
                  disabled={executing}
                  className={`w-full py-2 rounded-lg text-sm font-bold transition-all ${
                    executing
                      ? "bg-aegis-amber/40 text-aegis-bg cursor-not-allowed"
                      : "bg-aegis-amber text-aegis-bg hover:opacity-90"
                  }`}
                >
                  {executing ? (
                    <span className="flex items-center justify-center gap-2">
                      <span className="inline-block w-3 h-3 border-2 border-aegis-bg border-t-transparent rounded-full animate-spin" />
                      Executing on devnet…
                    </span>
                  ) : (
                    "Execute Protection (Devnet)"
                  )}
                </button>
              )}

              {execError && (
                <div className="mt-3 px-3 py-2 rounded-lg border border-aegis-red/40 bg-aegis-red/10 text-aegis-red text-xs font-mono break-all">
                  {execError}
                </div>
              )}

              {execResult && (
                <div className="mt-1 border border-aegis-green/40 bg-aegis-green/5 rounded-lg p-3">
                  <p className="text-aegis-green text-xs font-mono font-bold mb-2">
                    ✓ Protection event recorded on-chain
                  </p>

                  <div className="space-y-2 mb-3">
                    {execResult.programId && (
                      <div>
                        <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono mb-0.5">
                          program
                        </p>
                        <p className="text-white text-[11px] font-mono break-all">
                          {execResult.programId}
                        </p>
                      </div>
                    )}
                    <div>
                      <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono mb-0.5">
                        signature
                      </p>
                      <p className="text-white text-[11px] font-mono break-all">
                        {shorten(execResult.signature)}
                      </p>
                    </div>
                    {execResult.eventPda && (
                      <div>
                        <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono mb-0.5">
                          event PDA
                        </p>
                        <p className="text-white text-[11px] font-mono break-all">
                          {execResult.eventPda}
                        </p>
                      </div>
                    )}
                    <div>
                      <p className="text-aegis-muted text-[10px] uppercase tracking-wide font-mono mb-0.5">
                        signer
                      </p>
                      <p className="text-white text-[11px] font-mono break-all">
                        {shorten(execResult.payer)}
                      </p>
                    </div>
                  </div>

                  <a
                    href={execResult.explorer}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-mono text-aegis-green hover:underline"
                  >
                    View on Explorer →
                  </a>
                  <p className="text-[10px] font-mono text-aegis-muted border-t border-aegis-border pt-2 mt-3">
                    Aegis program invoked · Solana devnet · real transaction
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Persistent timeline lives outside this panel — see ProtectionTimeline */}

      {/* Inspect drawer */}
      {inspectOpen && result && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => setInspectOpen(false)}
        >
          <div
            className="bg-aegis-card border border-aegis-border rounded-2xl p-6 w-full max-w-3xl mx-4 shadow-2xl flex flex-col"
            style={{ maxHeight: "85vh" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-white font-bold text-base">Transaction Inspect</h3>
              <button
                onClick={() => setInspectOpen(false)}
                className="text-aegis-muted hover:text-white text-xl leading-none"
              >
                &times;
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4 text-xs font-mono">
              <div className="border border-aegis-border rounded-lg p-3">
                <p className="text-aegis-muted">obligationPubkey</p>
                <p className="text-white break-all">{result.obligationPubkey}</p>
              </div>
              <div className="border border-aegis-border rounded-lg p-3">
                <p className="text-aegis-muted">payer</p>
                <p className="text-white break-all">{result.payer}</p>
              </div>
              <div className="border border-aegis-border rounded-lg p-3">
                <p className="text-aegis-muted">unitsConsumed</p>
                <p className="text-aegis-green font-bold">{result.unitsConsumed}</p>
              </div>
              <div className="border border-aegis-border rounded-lg p-3">
                <p className="text-aegis-muted">err</p>
                <p className={`font-bold ${result.err ? "text-aegis-red" : "text-aegis-green"}`}>
                  {result.err ? JSON.stringify(result.err) : "null"}
                </p>
              </div>
            </div>

            <p className="text-aegis-muted text-xs font-mono mb-1.5">
              logs ({result.logs.length})
            </p>
            <pre
              className="flex-1 overflow-auto bg-aegis-bg border border-aegis-border rounded-lg p-3 text-xs font-mono text-white whitespace-pre-wrap break-all"
              style={{ minHeight: "200px" }}
            >
{result.logs.length > 0 ? result.logs.join("\n") : "(no logs)"}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
