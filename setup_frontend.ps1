$base = "D:\dApp\packages\frontend"

# ── Wipe and recreate src ──────────────────────────────────────────────────
Remove-Item -Recurse -Force "$base\src" -ErrorAction SilentlyContinue
Remove-Item -Recurse -Force "$base\node_modules" -ErrorAction SilentlyContinue
Remove-Item -Force "$base\package-lock.json" -ErrorAction SilentlyContinue

$dirs = @(
  "src\app\dashboard",
  "src\app\activity",
  "src\components",
  "src\lib",
  "src\store",
  "src\types",
  "public"
)
foreach ($d in $dirs) { New-Item -ItemType Directory -Force -Path "$base\$d" | Out-Null }

# ── package.json ──────────────────────────────────────────────────────────
@'
{
  "name": "aegis-frontend",
  "version": "0.1.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "lint": "next lint"
  },
  "dependencies": {
    "next": "14.2.25",
    "react": "18.3.1",
    "react-dom": "18.3.1",
    "zustand": "^4.5.2",
    "clsx": "^2.1.1",
    "tailwind-merge": "^2.6.0"
  },
  "devDependencies": {
    "@types/node": "^22.0.0",
    "@types/react": "^18.3.0",
    "@types/react-dom": "^18.3.0",
    "autoprefixer": "^10.4.20",
    "postcss": "^8.4.47",
    "tailwindcss": "^3.4.14",
    "typescript": "^5.6.3"
  }
}
'@ | Set-Content "$base\package.json" -Encoding UTF8

# ── next.config.js ────────────────────────────────────────────────────────
@'
/** @type {import("next").NextConfig} */
const nextConfig = {
  reactStrictMode: true,
};
module.exports = nextConfig;
'@ | Set-Content "$base\next.config.js" -Encoding UTF8

# ── tsconfig.json ─────────────────────────────────────────────────────────
@'
{
  "compilerOptions": {
    "target": "es5",
    "lib": ["dom", "dom.iterable", "esnext"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "paths": { "@/*": ["./src/*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx"],
  "exclude": ["node_modules"]
}
'@ | Set-Content "$base\tsconfig.json" -Encoding UTF8

# ── tailwind.config.js ────────────────────────────────────────────────────
@'
/** @type {import("tailwindcss").Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        aegis: {
          bg:      "#0D1117",
          card:    "#161B22",
          border:  "#21262D",
          green:   "#00C27B",
          amber:   "#E8A020",
          red:     "#E84040",
          blue:    "#1E9BE8",
          muted:   "#8B949E",
        },
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "fade-in":    "fadeIn 0.4s ease-out",
        "count-up":   "countUp 1s ease-out",
      },
      keyframes: {
        fadeIn:  { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        countUp: { from: { opacity: "0" }, to: { opacity: "1" } },
      },
    },
  },
  plugins: [],
};
'@ | Set-Content "$base\tailwind.config.js" -Encoding UTF8

# ── postcss.config.js ─────────────────────────────────────────────────────
@'
module.exports = { plugins: { tailwindcss: {}, autoprefixer: {} } };
'@ | Set-Content "$base\postcss.config.js" -Encoding UTF8

# ── src/types/index.ts ────────────────────────────────────────────────────
@'
export interface Position {
  id: string;
  obligationPubkey: string;
  collateralSymbol: string;
  collateralAmount: number;
  collateralValueUsd: number;
  debtSymbol: string;
  debtAmount: number;
  debtValueUsd: number;
  healthRatio: number;
  liquidationPrice: number;
  ltv: number;
  isProtected: boolean;
  protectionThreshold?: number;
  protectionMode?: "notify" | "partial_repay";
  repayPct?: number;
}

export interface ProtectionEvent {
  id: string;
  userShort: string;
  collateralSymbol: string;
  debtSymbol: string;
  healthBefore: number;
  healthAfter: number;
  amountProtectedUsd: number;
  dflowSavingsUsd: number;
  timestamp: number;
  txSignature: string;
}

export interface GlobalStats {
  totalUsers: number;
  totalProtections: number;
  totalValueProtectedUsd: number;
  totalDflowSavingsUsd: number;
}
'@ | Set-Content "$base\src\types\index.ts" -Encoding UTF8

# ── src/lib/mockData.ts ───────────────────────────────────────────────────
@'
import type { Position, ProtectionEvent, GlobalStats } from "@/types";

export const MOCK_POSITIONS: Position[] = [
  {
    id: "1",
    obligationPubkey: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    collateralSymbol: "SOL",
    collateralAmount: 142.5,
    collateralValueUsd: 21090,
    debtSymbol: "USDC",
    debtAmount: 10840,
    debtValueUsd: 10840,
    healthRatio: 1.65,
    liquidationPrice: 118.4,
    ltv: 51.4,
    isProtected: true,
    protectionThreshold: 1.4,
    protectionMode: "partial_repay",
    repayPct: 20,
  },
  {
    id: "2",
    obligationPubkey: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
    collateralSymbol: "JitoSOL",
    collateralAmount: 88.2,
    collateralValueUsd: 13888,
    debtSymbol: "USDC",
    debtAmount: 5200,
    debtValueUsd: 5200,
    healthRatio: 2.14,
    liquidationPrice: 89.2,
    ltv: 37.4,
    isProtected: false,
  },
  {
    id: "3",
    obligationPubkey: "3HRxGbqHVBFMEFQsGRuGFcFhBVmSxPn1VFhSHFVNrYjP",
    collateralSymbol: "mSOL",
    collateralAmount: 210.0,
    collateralValueUsd: 31920,
    debtSymbol: "USDT",
    debtAmount: 18400,
    debtValueUsd: 18400,
    healthRatio: 1.32,
    liquidationPrice: 102.1,
    ltv: 57.6,
    isProtected: true,
    protectionThreshold: 1.3,
    protectionMode: "notify",
    repayPct: 15,
  },
];

export const MOCK_EVENTS: ProtectionEvent[] = [
  {
    id: "e1",
    userShort: "7xKX...AsU",
    collateralSymbol: "SOL",
    debtSymbol: "USDC",
    healthBefore: 1.37,
    healthAfter: 1.68,
    amountProtectedUsd: 1240,
    dflowSavingsUsd: 18.4,
    timestamp: Date.now() - 1000 * 60 * 14,
    txSignature: "5Gk3mNpQ9WxR...8hJd",
  },
  {
    id: "e2",
    userShort: "3HRx...YjP",
    collateralSymbol: "mSOL",
    debtSymbol: "USDT",
    healthBefore: 1.29,
    healthAfter: 1.61,
    amountProtectedUsd: 3800,
    dflowSavingsUsd: 54.2,
    timestamp: Date.now() - 1000 * 60 * 47,
    txSignature: "2Kp8vLmT4XqN...6fRc",
  },
  {
    id: "e3",
    userShort: "9WzD...WWM",
    collateralSymbol: "JitoSOL",
    debtSymbol: "USDC",
    healthBefore: 1.41,
    healthAfter: 1.74,
    amountProtectedUsd: 920,
    dflowSavingsUsd: 11.8,
    timestamp: Date.now() - 1000 * 60 * 90,
    txSignature: "4Rn7jKsP2MxV...3wEt",
  },
  {
    id: "e4",
    userShort: "BqMn...Lw2",
    collateralSymbol: "SOL",
    debtSymbol: "USDT",
    healthBefore: 1.33,
    healthAfter: 1.59,
    amountProtectedUsd: 2140,
    dflowSavingsUsd: 29.6,
    timestamp: Date.now() - 1000 * 60 * 180,
    txSignature: "7Hx2wQpB9LmK...5sTy",
  },
  {
    id: "e5",
    userShort: "Fk9R...Np3",
    collateralSymbol: "mSOL",
    debtSymbol: "USDC",
    healthBefore: 1.28,
    healthAfter: 1.55,
    amountProtectedUsd: 5600,
    dflowSavingsUsd: 83.1,
    timestamp: Date.now() - 1000 * 60 * 320,
    txSignature: "9Pm4xZrJ7KnT...1aCv",
  },
];

export const MOCK_STATS: GlobalStats = {
  totalUsers: 284,
  totalProtections: 1847,
  totalValueProtectedUsd: 4_820_000,
  totalDflowSavingsUsd: 68_400,
};
'@ | Set-Content "$base\src\lib\mockData.ts" -Encoding UTF8

# ── src/lib/utils.ts ──────────────────────────────────────────────────────
@'
export function cn(...classes: (string | undefined | false | null)[]) {
  return classes.filter(Boolean).join(" ");
}

export function formatUsd(value: number): string {
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}K`;
  return `$${value.toFixed(2)}`;
}

export function formatTime(ts: number): string {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}

export function healthColor(ratio: number): string {
  if (ratio >= 1.8) return "#00C27B";
  if (ratio >= 1.3) return "#E8A020";
  return "#E84040";
}

export function healthLabel(ratio: number): "safe" | "warning" | "danger" {
  if (ratio >= 1.8) return "safe";
  if (ratio >= 1.3) return "warning";
  return "danger";
}
'@ | Set-Content "$base\src\lib\utils.ts" -Encoding UTF8

# ── src/store/useAegisStore.ts ────────────────────────────────────────────
@'
import { create } from "zustand";
import type { Position } from "@/types";
import { MOCK_POSITIONS } from "@/lib/mockData";

interface AegisStore {
  walletAddress: string | null;
  connected: boolean;
  positions: Position[];
  connect: () => void;
  disconnect: () => void;
  activateProtection: (id: string, threshold: number, mode: "notify" | "partial_repay", repayPct: number) => void;
  deactivateProtection: (id: string) => void;
  updateHealth: (id: string, newHealth: number) => void;
}

export const useAegisStore = create<AegisStore>((set) => ({
  walletAddress: null,
  connected: false,
  positions: MOCK_POSITIONS,

  connect: () =>
    set({
      connected: true,
      walletAddress: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
    }),

  disconnect: () => set({ connected: false, walletAddress: null }),

  activateProtection: (id, threshold, mode, repayPct) =>
    set((state) => ({
      positions: state.positions.map((p) =>
        p.id === id ? { ...p, isProtected: true, protectionThreshold: threshold, protectionMode: mode, repayPct } : p
      ),
    })),

  deactivateProtection: (id) =>
    set((state) => ({
      positions: state.positions.map((p) =>
        p.id === id ? { ...p, isProtected: false, protectionThreshold: undefined, protectionMode: undefined } : p
      ),
    })),

  updateHealth: (id, newHealth) =>
    set((state) => ({
      positions: state.positions.map((p) =>
        p.id === id ? { ...p, healthRatio: newHealth } : p
      ),
    })),
}));
'@ | Set-Content "$base\src\store\useAegisStore.ts" -Encoding UTF8

# ── src/components/HealthGauge.tsx ────────────────────────────────────────
@'
"use client";
import { useEffect, useRef } from "react";
import { healthColor } from "@/lib/utils";

interface Props {
  value: number;
  threshold?: number;
  size?: number;
}

export default function HealthGauge({ value, threshold, size = 120 }: Props) {
  const prevRef = useRef(value);
  const displayRef = useRef<SVGTextElement>(null);

  const clamped  = Math.min(Math.max(value, 0), 2.5);
  const fraction = clamped / 2.5;
  const R        = 44;
  const cx = size / 2, cy = size / 2;
  const startAngle = -220, endAngle = 40;
  const sweep = endAngle - startAngle;

  function polarToXY(angleDeg: number, r: number) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function arcPath(startDeg: number, endDeg: number, r: number) {
    const s = polarToXY(startDeg, r);
    const e = polarToXY(endDeg, r);
    const large = endDeg - startDeg > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  }

  const fillEnd  = startAngle + sweep * fraction;
  const col      = healthColor(value);

  const thresholdAngle = threshold
    ? startAngle + sweep * Math.min(threshold / 2.5, 1)
    : null;

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      {/* Track */}
      <path
        d={arcPath(startAngle, endAngle, R)}
        fill="none"
        stroke="#21262D"
        strokeWidth="8"
        strokeLinecap="round"
      />
      {/* Fill */}
      <path
        d={arcPath(startAngle, fillEnd, R)}
        fill="none"
        stroke={col}
        strokeWidth="8"
        strokeLinecap="round"
        style={{ transition: "all 0.6s cubic-bezier(0.4,0,0.2,1)", filter: `drop-shadow(0 0 6px ${col}88)` }}
      />
      {/* Threshold marker */}
      {thresholdAngle && (
        <path
          d={arcPath(thresholdAngle - 1, thresholdAngle + 1, R)}
          fill="none"
          stroke="#E8A020"
          strokeWidth="4"
          strokeLinecap="round"
        />
      )}
      {/* Value text */}
      <text
        ref={displayRef}
        x={cx}
        y={cy + 5}
        textAnchor="middle"
        dominantBaseline="middle"
        fill={col}
        fontSize="16"
        fontWeight="700"
        fontFamily="monospace"
        style={{ transition: "fill 0.6s" }}
      >
        {value.toFixed(2)}x
      </text>
      {/* Label */}
      <text x={cx} y={cy + 20} textAnchor="middle" fill="#8B949E" fontSize="8" fontFamily="sans-serif">
        HEALTH
      </text>
    </svg>
  );
}
'@ | Set-Content "$base\src\components\HealthGauge.tsx" -Encoding UTF8

# ── src/components/Navbar.tsx ─────────────────────────────────────────────
@'
"use client";
import Link from "next/link";
import { useAegisStore } from "@/store/useAegisStore";

export default function Navbar() {
  const { connected, walletAddress, connect, disconnect } = useAegisStore();

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 h-14 bg-aegis-bg border-b border-aegis-border flex items-center px-6 gap-6">
      <Link href="/" className="flex items-center gap-2 mr-4">
        <span className="text-aegis-green font-mono font-bold text-lg tracking-tight">AEGIS</span>
        <span className="text-aegis-muted text-xs font-mono">PROTOCOL</span>
      </Link>
      <Link href="/dashboard" className="text-sm text-aegis-muted hover:text-white transition-colors">Dashboard</Link>
      <Link href="/activity"  className="text-sm text-aegis-muted hover:text-white transition-colors">Activity</Link>

      <div className="ml-auto flex items-center gap-3">
        <span className="flex items-center gap-1.5 text-xs text-aegis-muted">
          <span className="w-1.5 h-1.5 rounded-full bg-aegis-green animate-pulse" />
          Mainnet
        </span>
        {connected ? (
          <button
            onClick={disconnect}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border border-aegis-border text-xs font-mono text-aegis-muted hover:border-aegis-green hover:text-aegis-green transition-all"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-aegis-green" />
            {walletAddress?.slice(0, 4)}...{walletAddress?.slice(-4)}
          </button>
        ) : (
          <button
            onClick={connect}
            className="px-4 py-1.5 rounded-lg bg-aegis-green text-aegis-bg text-xs font-bold hover:bg-opacity-90 transition-all"
          >
            Connect Solflare
          </button>
        )}
      </div>
    </nav>
  );
}
'@ | Set-Content "$base\src\components\Navbar.tsx" -Encoding UTF8

# ── src/components/PositionCard.tsx ──────────────────────────────────────
@'
"use client";
import { useState } from "react";
import type { Position } from "@/types";
import HealthGauge from "./HealthGauge";
import ProtectionModal from "./ProtectionModal";
import { formatUsd, healthLabel } from "@/lib/utils";

interface Props { position: Position; }

export default function PositionCard({ position: p }: Props) {
  const [open, setOpen] = useState(false);
  const label = healthLabel(p.healthRatio);

  return (
    <>
      <div className={`relative bg-aegis-card border rounded-xl p-5 flex flex-col gap-4 transition-all hover:border-aegis-green/40 animate-fade-in ${
        label === "danger"  ? "border-aegis-red/60 shadow-[0_0_20px_#E8404022]" :
        label === "warning" ? "border-aegis-amber/40" :
        "border-aegis-border"
      }`}>
        {/* Header */}
        <div className="flex items-start justify-between">
          <div>
            <p className="text-white font-bold text-base">{p.collateralSymbol} / {p.debtSymbol}</p>
            <p className="text-aegis-muted text-xs font-mono mt-0.5">{p.obligationPubkey.slice(0, 8)}...{p.obligationPubkey.slice(-4)}</p>
          </div>
          {p.isProtected ? (
            <span className="flex items-center gap-1 text-xs font-bold text-aegis-green bg-aegis-green/10 border border-aegis-green/30 px-2 py-1 rounded-full">
              <svg width="8" height="8" viewBox="0 0 8 8"><circle cx="4" cy="4" r="4" fill="#00C27B"/></svg>
              Protected
            </span>
          ) : (
            <span className="text-xs text-aegis-muted border border-aegis-border px-2 py-1 rounded-full">Unprotected</span>
          )}
        </div>

        {/* Gauge + Metrics */}
        <div className="flex items-center gap-6">
          <HealthGauge value={p.healthRatio} threshold={p.protectionThreshold} size={110} />
          <div className="flex flex-col gap-2 flex-1">
            <div className="flex justify-between">
              <span className="text-aegis-muted text-xs">Collateral</span>
              <span className="text-white text-xs font-mono font-bold">{formatUsd(p.collateralValueUsd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-aegis-muted text-xs">Borrowed</span>
              <span className="text-white text-xs font-mono font-bold">{formatUsd(p.debtValueUsd)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-aegis-muted text-xs">LTV</span>
              <span className="text-white text-xs font-mono font-bold">{p.ltv.toFixed(1)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-aegis-muted text-xs">Liq. Price</span>
              <span className={`text-xs font-mono font-bold ${label === "danger" ? "text-aegis-red" : label === "warning" ? "text-aegis-amber" : "text-aegis-muted"}`}>
                ${p.liquidationPrice.toFixed(2)}
              </span>
            </div>
          </div>
        </div>

        {/* Action */}
        <button
          onClick={() => setOpen(true)}
          className={`w-full py-2 rounded-lg text-sm font-bold transition-all ${
            p.isProtected
              ? "border border-aegis-green/40 text-aegis-green hover:bg-aegis-green/10"
              : "bg-aegis-green text-aegis-bg hover:bg-opacity-90"
          }`}
        >
          {p.isProtected ? "Modify Protection" : "Set Protection"}
        </button>
      </div>

      <ProtectionModal position={p} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
'@ | Set-Content "$base\src\components\PositionCard.tsx" -Encoding UTF8

# ── src/components/ProtectionModal.tsx ───────────────────────────────────
@'
"use client";
import { useState } from "react";
import type { Position } from "@/types";
import HealthGauge from "./HealthGauge";
import { useAegisStore } from "@/store/useAegisStore";
import { formatUsd } from "@/lib/utils";

interface Props { position: Position; open: boolean; onClose: () => void; }

export default function ProtectionModal({ position: p, open, onClose }: Props) {
  const { activateProtection, deactivateProtection } = useAegisStore();
  const [threshold, setThreshold] = useState(p.protectionThreshold ?? 1.4);
  const [mode, setMode]           = useState<"notify"|"partial_repay">(p.protectionMode ?? "partial_repay");
  const [repayPct, setRepayPct]   = useState(p.repayPct ?? 20);
  const [loading, setLoading]     = useState(false);
  const [done, setDone]           = useState(false);

  if (!open) return null;

  const estimatedRepay = (p.debtValueUsd * repayPct) / 100;
  const projectedHealth = p.healthRatio * (1 + repayPct / 100 * 0.6);

  async function handleActivate() {
    setLoading(true);
    await new Promise(r => setTimeout(r, 1800));
    activateProtection(p.id, threshold, mode, repayPct);
    setLoading(false);
    setDone(true);
    setTimeout(() => { setDone(false); onClose(); }, 1200);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-aegis-card border border-aegis-border rounded-2xl p-6 w-full max-w-md mx-4 shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-5">
          <div>
            <h2 className="text-white font-bold text-base">{p.collateralSymbol}/{p.debtSymbol} Protection</h2>
            <p className="text-aegis-muted text-xs mt-0.5 font-mono">{p.obligationPubkey.slice(0,12)}...</p>
          </div>
          <button onClick={onClose} className="text-aegis-muted hover:text-white text-xl leading-none">&times;</button>
        </div>

        {/* Live gauge preview */}
        <div className="flex justify-center mb-5">
          <HealthGauge value={p.healthRatio} threshold={threshold} size={130} />
        </div>

        {/* Threshold slider */}
        <div className="mb-4">
          <div className="flex justify-between mb-1">
            <span className="text-xs text-aegis-muted">Protection Threshold</span>
            <span className="text-xs font-mono text-aegis-green font-bold">{threshold.toFixed(2)}x</span>
          </div>
          <input type="range" min="110" max="200" value={Math.round(threshold * 100)}
            onChange={e => setThreshold(Number(e.target.value) / 100)}
            className="w-full accent-[#00C27B]" />
          <div className="flex justify-between text-xs text-aegis-muted mt-0.5">
            <span>1.10x</span><span>2.00x</span>
          </div>
        </div>

        {/* Mode selector */}
        <div className="mb-4">
          <p className="text-xs text-aegis-muted mb-2">Protection Mode</p>
          <div className="grid grid-cols-2 gap-2">
            {(["notify", "partial_repay"] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all ${
                  mode === m ? "border-aegis-green bg-aegis-green/10 text-aegis-green" : "border-aegis-border text-aegis-muted hover:border-aegis-green/40"
                }`}>
                {m === "notify" ? "📱 Notify Only" : "⚡ Partial Repay"}
              </button>
            ))}
          </div>
        </div>

        {/* Repay % (shown only for partial_repay) */}
        {mode === "partial_repay" && (
          <div className="mb-4">
            <div className="flex justify-between mb-1">
              <span className="text-xs text-aegis-muted">Repay Amount</span>
              <span className="text-xs font-mono text-aegis-amber font-bold">{repayPct}% · {formatUsd(estimatedRepay)}</span>
            </div>
            <input type="range" min="10" max="50" step="5" value={repayPct}
              onChange={e => setRepayPct(Number(e.target.value))}
              className="w-full accent-[#E8A020]" />
            <div className="flex justify-between text-xs text-aegis-muted mt-0.5">
              <span>10%</span><span>50%</span>
            </div>
          </div>
        )}

        {/* Projection */}
        {mode === "partial_repay" && (
          <div className="bg-aegis-bg rounded-lg p-3 mb-4 flex justify-between text-xs">
            <div><p className="text-aegis-muted">Health after protection</p>
              <p className="text-aegis-green font-mono font-bold">{projectedHealth.toFixed(2)}x</p></div>
            <div className="text-right"><p className="text-aegis-muted">DFlow savings est.</p>
              <p className="text-aegis-green font-mono font-bold">~${(estimatedRepay * 0.0015).toFixed(2)}</p></div>
          </div>
        )}

        {/* Buttons */}
        <div className="flex gap-2">
          {p.isProtected && (
            <button onClick={() => { deactivateProtection(p.id); onClose(); }}
              className="flex-1 py-2.5 rounded-lg border border-aegis-red/40 text-aegis-red text-sm font-bold hover:bg-aegis-red/10 transition-all">
              Remove
            </button>
          )}
          <button onClick={handleActivate} disabled={loading || done}
            className={`flex-1 py-2.5 rounded-lg text-sm font-bold transition-all ${
              done    ? "bg-aegis-green/20 text-aegis-green border border-aegis-green" :
              loading ? "bg-aegis-green/50 text-aegis-bg cursor-not-allowed" :
                        "bg-aegis-green text-aegis-bg hover:bg-opacity-90"
            }`}>
            {done ? "✓ Protected" : loading ? "Signing in Solflare..." : "Activate Protection"}
          </button>
        </div>
      </div>
    </div>
  );
}
'@ | Set-Content "$base\src\components\ProtectionModal.tsx" -Encoding UTF8

# ── src/components/ActivityFeed.tsx ──────────────────────────────────────
@'
"use client";
import { MOCK_EVENTS } from "@/lib/mockData";
import { formatUsd, formatTime } from "@/lib/utils";

export default function ActivityFeed() {
  return (
    <div className="flex flex-col gap-2">
      {MOCK_EVENTS.map(ev => (
        <div key={ev.id} className="bg-aegis-card border border-aegis-border rounded-xl p-4 flex items-center gap-4 hover:border-aegis-green/30 transition-all animate-fade-in">
          <div className="w-8 h-8 rounded-full bg-aegis-green/10 border border-aegis-green/30 flex items-center justify-center text-aegis-green text-sm flex-shrink-0">⚡</div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-white text-sm font-bold">{ev.collateralSymbol}/{ev.debtSymbol}</span>
              <span className="text-aegis-muted text-xs font-mono">{ev.userShort}</span>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-aegis-red text-xs font-mono">{ev.healthBefore.toFixed(2)}x</span>
              <span className="text-aegis-muted text-xs">→</span>
              <span className="text-aegis-green text-xs font-mono font-bold">{ev.healthAfter.toFixed(2)}x</span>
              <span className="text-aegis-muted text-xs">·</span>
              <span className="text-aegis-muted text-xs">Protected {formatUsd(ev.amountProtectedUsd)}</span>
            </div>
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-aegis-green text-xs font-mono font-bold">+{formatUsd(ev.dflowSavingsUsd)} saved</p>
            <p className="text-aegis-muted text-xs mt-0.5">{formatTime(ev.timestamp)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
'@ | Set-Content "$base\src\components\ActivityFeed.tsx" -Encoding UTF8

# ── src/app/globals.css ───────────────────────────────────────────────────
@'
@tailwind base;
@tailwind components;
@tailwind utilities;

* { box-sizing: border-box; margin: 0; padding: 0; }
body { background: #0D1117; color: #E6EDF3; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
::-webkit-scrollbar { width: 4px; }
::-webkit-scrollbar-track { background: #0D1117; }
::-webkit-scrollbar-thumb { background: #21262D; border-radius: 2px; }
input[type=range] { height: 4px; border-radius: 2px; cursor: pointer; }
'@ | Set-Content "$base\src\app\globals.css" -Encoding UTF8

# ── src/app/layout.tsx ────────────────────────────────────────────────────
@'
import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";

export const metadata: Metadata = {
  title: "Aegis Protocol — Liquidation Protection for Kamino",
  description: "Automated 24/7 liquidation protection for Kamino Finance positions on Solana",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-aegis-bg min-h-screen">
        <Navbar />
        <main className="pt-14">{children}</main>
      </body>
    </html>
  );
}
'@ | Set-Content "$base\src\app\layout.tsx" -Encoding UTF8

# ── src/app/page.tsx (Landing) ────────────────────────────────────────────
@'
"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
const STATS = [
  { label: "Total Value Protected", value: "$4.82M", suffix: "" },
  { label: "Protection Events",     value: "1,847",  suffix: "" },
  { label: "Active Users",          value: "284",    suffix: "" },
  { label: "DFlow Savings",         value: "$68.4K", suffix: "" },
];

const FEATURES = [
  { icon: "⚡", title: "Sub-Second Detection", desc: "Quicknode Streams monitor price feeds in real-time. Protection fires before cascade liquidations begin." },
  { icon: "🛡️", title: "MEV-Protected Execution", desc: "All protective swaps route through DFlow for MEV-resistant execution. We show you exactly how much you saved vs standard AMMs." },
  { icon: "📱", title: "Solflare Native Alerts", desc: "Receive Solflare push notifications with one-tap pre-built transactions. Set it and sleep — Aegis watches for you." },
  { icon: "🏦", title: "Kamino Deep Integration", desc: "Reads your ObligationState directly. Executes RepayObligationLiquidity atomically. Your positions, fully protected." },
];

export default function LandingPage() {
  const [health, setHealth] = useState(1.72);

  useEffect(() => {
    const id = setInterval(() => {
      setHealth(prev => {
        const next = prev - 0.015;
        return next < 1.1 ? 1.92 : next;
      });
    }, 120);
    return () => clearInterval(id);
  }, []);

  const color = health >= 1.8 ? "#00C27B" : health >= 1.3 ? "#E8A020" : "#E84040";

  return (
    <div className="max-w-5xl mx-auto px-6">
      {/* Hero */}
      <div className="flex flex-col items-center text-center py-20 gap-8">
        <div className="inline-flex items-center gap-2 bg-aegis-green/10 border border-aegis-green/30 rounded-full px-4 py-1.5 text-xs text-aegis-green font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-aegis-green animate-pulse" />
          Live on Solana Mainnet
        </div>

        {/* Live animated gauge hero */}
        <div className="relative">
          <div className="absolute inset-0 rounded-full blur-3xl opacity-20" style={{ background: color }} />
          <svg width="200" height="200" viewBox="0 0 200 200" className="relative">
            {(() => {
              const R = 80, cx = 100, cy = 100;
              const startAngle = -220, endAngle = 40, sweep = endAngle - startAngle;
              const fraction = Math.min(Math.max(health, 0), 2.5) / 2.5;
              function polar(deg: number) {
                const rad = ((deg - 90) * Math.PI) / 180;
                return { x: cx + R * Math.cos(rad), y: cy + R * Math.sin(rad) };
              }
              function arc(s: number, e: number) {
                const sp = polar(s), ep = polar(e);
                return `M ${sp.x} ${sp.y} A ${R} ${R} 0 ${e - s > 180 ? 1 : 0} 1 ${ep.x} ${ep.y}`;
              }
              return (
                <>
                  <path d={arc(startAngle, endAngle)} fill="none" stroke="#21262D" strokeWidth="10" strokeLinecap="round" />
                  <path d={arc(startAngle, startAngle + sweep * fraction)} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round"
                    style={{ transition: "all 0.15s", filter: `drop-shadow(0 0 12px ${color}88)` }} />
                  <text x={cx} y={cy + 8} textAnchor="middle" fill={color} fontSize="26" fontWeight="800" fontFamily="monospace"
                    style={{ transition: "fill 0.15s" }}>{health.toFixed(2)}x</text>
                  <text x={cx} y={cy + 26} textAnchor="middle" fill="#8B949E" fontSize="11" fontFamily="sans-serif">HEALTH RATIO</text>
                </>
              );
            })()}
          </svg>
        </div>

        <h1 className="text-4xl md:text-5xl font-bold text-white leading-tight max-w-2xl">
          Your Kamino positions,<br />
          <span className="text-aegis-green">protected while you sleep</span>
        </h1>
        <p className="text-aegis-muted text-lg max-w-xl">
          Aegis monitors your lending positions 24/7. When health drops below your threshold, it fires a protective transaction — automatically, atomically, with MEV-protected execution.
        </p>
        <div className="flex gap-3 flex-wrap justify-center">
          <Link href="/dashboard" className="px-6 py-3 rounded-xl bg-aegis-green text-aegis-bg font-bold text-sm hover:bg-opacity-90 transition-all">
            Launch App
          </Link>
          <Link href="/activity" className="px-6 py-3 rounded-xl border border-aegis-border text-white text-sm hover:border-aegis-green/40 transition-all">
            View Activity →
          </Link>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-16">
        {STATS.map(s => (
          <div key={s.label} className="bg-aegis-card border border-aegis-border rounded-xl p-4 text-center">
            <p className="text-aegis-green font-mono font-bold text-xl">{s.value}</p>
            <p className="text-aegis-muted text-xs mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Features */}
      <div className="grid md:grid-cols-2 gap-4 mb-20">
        {FEATURES.map(f => (
          <div key={f.title} className="bg-aegis-card border border-aegis-border rounded-xl p-5 hover:border-aegis-green/30 transition-all">
            <div className="text-2xl mb-3">{f.icon}</div>
            <h3 className="text-white font-bold text-sm mb-1">{f.title}</h3>
            <p className="text-aegis-muted text-sm leading-relaxed">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
'@ | Set-Content "$base\src\app\page.tsx" -Encoding UTF8

# ── src/app/dashboard/page.tsx ────────────────────────────────────────────
@'
"use client";
import { useAegisStore } from "@/store/useAegisStore";
import PositionCard from "@/components/PositionCard";
import { formatUsd } from "@/lib/utils";
import Link from "next/link";

export default function DashboardPage() {
  const { connected, connect, positions, walletAddress } = useAegisStore();

  if (!connected) {
    return (
      <div className="max-w-5xl mx-auto px-6 py-20 flex flex-col items-center text-center gap-6">
        <div className="w-16 h-16 rounded-2xl bg-aegis-green/10 border border-aegis-green/30 flex items-center justify-center text-3xl">🛡️</div>
        <h2 className="text-2xl font-bold text-white">Connect your Solflare wallet</h2>
        <p className="text-aegis-muted max-w-sm">Connect to view your Kamino positions and activate automated liquidation protection.</p>
        <button onClick={connect} className="px-6 py-3 rounded-xl bg-aegis-green text-aegis-bg font-bold text-sm hover:bg-opacity-90 transition-all">
          Connect Solflare
        </button>
      </div>
    );
  }

  const totalCollateral = positions.reduce((s, p) => s + p.collateralValueUsd, 0);
  const totalBorrowed   = positions.reduce((s, p) => s + p.debtValueUsd, 0);
  const avgHealth       = positions.reduce((s, p) => s + p.healthRatio, 0) / positions.length;
  const protected_count = positions.filter(p => p.isProtected).length;

  return (
    <div className="max-w-5xl mx-auto px-6 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-white font-bold text-xl">Your Positions</h1>
          <p className="text-aegis-muted text-xs font-mono mt-0.5">{walletAddress?.slice(0,8)}...{walletAddress?.slice(-4)}</p>
        </div>
        <Link href="/activity" className="text-xs text-aegis-green hover:underline">View all activity →</Link>
      </div>

      {/* Portfolio summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        {[
          { label: "Total Collateral", value: formatUsd(totalCollateral), color: "text-white" },
          { label: "Total Borrowed",   value: formatUsd(totalBorrowed),   color: "text-white" },
          { label: "Avg Health",       value: `${avgHealth.toFixed(2)}x`, color: avgHealth >= 1.8 ? "text-aegis-green" : avgHealth >= 1.3 ? "text-aegis-amber" : "text-aegis-red" },
          { label: "Protected",        value: `${protected_count}/${positions.length}`, color: "text-aegis-green" },
        ].map(s => (
          <div key={s.label} className="bg-aegis-card border border-aegis-border rounded-xl p-4">
            <p className={`font-mono font-bold text-lg ${s.color}`}>{s.value}</p>
            <p className="text-aegis-muted text-xs mt-0.5">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Position cards */}
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {positions.map(p => <PositionCard key={p.id} position={p} />)}
      </div>
    </div>
  );
}
'@ | Set-Content "$base\src\app\dashboard\page.tsx" -Encoding UTF8

# ── src/app/activity/page.tsx ─────────────────────────────────────────────
@'
"use client";
import ActivityFeed from "@/components/ActivityFeed";
import { MOCK_STATS } from "@/lib/mockData";
import { formatUsd } from "@/lib/utils";

export default function ActivityPage() {
  const s = MOCK_STATS;
  return (
    <div className="max-w-3xl mx-auto px-6 py-8">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-white font-bold text-xl">Global Activity</h1>
        <span className="flex items-center gap-1.5 text-xs text-aegis-green font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-aegis-green animate-pulse" />
          Live
        </span>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
        {[
          { label: "Active Users",    value: s.totalUsers.toLocaleString() },
          { label: "Protection Events", value: s.totalProtections.toLocaleString() },
          { label: "Value Protected", value: formatUsd(s.totalValueProtectedUsd) },
          { label: "DFlow Savings",   value: formatUsd(s.totalDflowSavingsUsd) },
        ].map(item => (
          <div key={item.label} className="bg-aegis-card border border-aegis-border rounded-xl p-4 text-center">
            <p className="text-aegis-green font-mono font-bold text-lg">{item.value}</p>
            <p className="text-aegis-muted text-xs mt-1">{item.label}</p>
          </div>
        ))}
      </div>

      <ActivityFeed />
    </div>
  );
}
'@ | Set-Content "$base\src\app\activity\page.tsx" -Encoding UTF8

Write-Host ""
Write-Host "✓ All files created successfully!" -ForegroundColor Green
Write-Host ""
Write-Host "Now run:" -ForegroundColor Cyan
Write-Host "  cd D:\dApp\packages\frontend" -ForegroundColor White
Write-Host "  npm install --legacy-peer-deps" -ForegroundColor White
Write-Host "  npm run dev" -ForegroundColor White
Write-Host ""
Write-Host "Then open: http://localhost:3000" -ForegroundColor Green
