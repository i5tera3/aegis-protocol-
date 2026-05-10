"use client";
import { useState } from "react";
import { useAegisStore } from "@/store/useAegisStore";
import type { HistoryEntry } from "@/store/useAegisStore";

interface Props {
  obligationPubkey: string;
}

/**
 * Collapsible per-position protection history.
 * Reads from `useAegisStore.protectionHistory[obligationPubkey]` (persisted to
 * localStorage).  Each entry is written by SimulatePanel after a real
 * /api/simulate or /api/execute call — never synthesized.
 */
export default function ProtectionTimeline({ obligationPubkey }: Props) {
  const entries  = useAegisStore((s) => s.protectionHistory[obligationPubkey] ?? []);
  const clearAll = useAegisStore((s) => s.clearProtectionHistory);

  const [open, setOpen] = useState(false);

  if (entries.length === 0 && !open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="w-full mt-2 py-1.5 rounded-lg border border-aegis-border text-aegis-muted text-[11px] font-mono hover:border-aegis-green/40 hover:text-white transition-all"
      >
        Protection History (0)
      </button>
    );
  }

  const previewCount = entries.filter((e) => e.kind === "preview").length;
  const executeCount = entries.filter((e) => e.kind === "execute").length;

  return (
    <div className="mt-2 bg-aegis-card border border-aegis-border rounded-xl">
      {/* Header / toggle */}
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-aegis-bg/40 rounded-xl transition-all"
      >
        <span className="text-xs font-mono">
          <span className="text-white font-bold">Protection History</span>
          <span className="text-aegis-muted ml-1.5">({entries.length})</span>
          {entries.length > 0 && (
            <span className="text-aegis-muted ml-2 text-[10px]">
              · {previewCount} previews · {executeCount} executes
            </span>
          )}
        </span>
        <span className="text-aegis-muted text-xs font-mono">
          {open ? "▾" : "▸"}
        </span>
      </button>

      {/* Body */}
      {open && (
        <div className="px-3 pb-3 border-t border-aegis-border">
          {entries.length === 0 ? (
            <p className="text-aegis-muted text-xs font-mono text-center py-4">
              No history yet — preview or execute to start.
            </p>
          ) : (
            <>
              <div className="flex flex-col gap-1.5 mt-3">
                {entries.map((e) => (
                  <TimelineRow key={e.id} entry={e} />
                ))}
              </div>
              <button
                onClick={() => clearAll(obligationPubkey)}
                className="mt-3 text-[10px] font-mono text-aegis-muted hover:text-aegis-red transition-colors"
              >
                Clear history
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function TimelineRow({ entry }: { entry: HistoryEntry }) {
  const isPreview = entry.kind === "preview";
  const isSuccess = entry.status === "success";

  const kindBadge = isPreview
    ? { text: "PREVIEW", cls: "text-aegis-muted border-aegis-border" }
    : { text: "EXECUTE", cls: "text-aegis-amber border-aegis-amber/40" };

  const statusCls = isSuccess ? "text-aegis-green" : "text-aegis-red";

  return (
    <div className="flex items-start gap-2 text-[11px] font-mono py-1 border-b border-aegis-border last:border-0">
      <span className="text-aegis-muted whitespace-nowrap w-[64px]">
        {relativeTime(entry.time)}
      </span>
      <span className={`text-[9px] font-bold border px-1 py-0.5 rounded ${kindBadge.cls} flex-shrink-0`}>
        {kindBadge.text}
      </span>
      <span className={`font-bold ${statusCls} flex-shrink-0`}>
        {isSuccess ? "OK" : "FAIL"}
      </span>
      <div className="flex-1 min-w-0">
        {isPreview && entry.unitsConsumed !== undefined && (
          <span className="text-white">{entry.unitsConsumed} CU</span>
        )}
        {entry.txSignature && (
          <span className="text-white break-all">
            {shorten(entry.txSignature)}
            {entry.explorerUrl && (
              <>
                {" "}
                <a
                  href={entry.explorerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-aegis-green hover:underline"
                >
                  Explorer →
                </a>
              </>
            )}
          </span>
        )}
        {!isSuccess && entry.errMessage && (
          <span className="text-aegis-red break-all">{entry.errMessage}</span>
        )}
      </div>
    </div>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function shorten(s: string): string {
  if (!s || s.length < 12) return s ?? "";
  return `${s.slice(0, 6)}…${s.slice(-4)}`;
}

function relativeTime(ts: number): string {
  const diff = Date.now() - ts;
  const s = Math.max(0, Math.floor(diff / 1000));
  if (s < 60)   return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60)   return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24)   return `${h}h ago`;
  return new Date(ts).toLocaleDateString();
}
