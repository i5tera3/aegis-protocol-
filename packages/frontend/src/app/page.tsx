"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useConnection } from "@solana/wallet-adapter-react";
import { useQuery } from "@tanstack/react-query";
import { fetchGlobalConfig } from "@/lib/anchorClient";
import type { GlobalStats } from "@/types";
import { ACTIVITY_REFRESH_INTERVAL_MS } from "@/lib/constants";
import { formatUsd } from "@/lib/utils";

// ─── Static feature list ──────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: "🏦",
    title: "Kamino Deep Integration",
    desc: "Reads ObligationState live from mainnet via klend-sdk. Real positions, real health, real liquidation thresholds.",
  },
  {
    icon: "🛡",
    title: "Liquidation Protection Configs",
    desc: "Per-position threshold + repay-percentage config stored on the Aegis Anchor program. Conservative / Balanced / Aggressive presets.",
  },
  {
    icon: "🧪",
    title: "Real Transaction Preview",
    desc: "Every protection action is built as a real VersionedTransaction and run through simulateTransaction on mainnet. No fake numbers — the cluster returns the logs.",
  },
  {
    icon: "🔗",
    title: "On-Chain Execution Proof",
    desc: "Devnet-deployed Aegis program. Each demo execution emits a ProtectionEvent PDA with a verifiable Solana Explorer signature.",
  },
];

// ─── Hero gauge (animated, self-contained) ────────────────────────────────────

function healthColor(h: number) {
  return h >= 1.8 ? "#00C27B" : h >= 1.3 ? "#E8A020" : "#E84040";
}

function HeroGauge({ health }: { health: number }) {
  const R = 80, cx = 100, cy = 100;
  const startAngle = -220, endAngle = 40, sweep = endAngle - startAngle;
  const fraction = Math.min(Math.max(health, 0), 2.5) / 2.5;
  const col = healthColor(health);

  function polar(deg: number) {
    const rad = ((deg - 90) * Math.PI) / 180;
    return { x: cx + R * Math.cos(rad), y: cy + R * Math.sin(rad) };
  }
  function arc(s: number, e: number) {
    const sp = polar(s), ep = polar(e);
    return `M ${sp.x} ${sp.y} A ${R} ${R} 0 ${e - s > 180 ? 1 : 0} 1 ${ep.x} ${ep.y}`;
  }

  return (
    <svg width="200" height="200" viewBox="0 0 200 200">
      <path d={arc(startAngle, endAngle)} fill="none" stroke="#21262D" strokeWidth="10" strokeLinecap="round" />
      <path
        d={arc(startAngle, startAngle + sweep * fraction)}
        fill="none" stroke={col} strokeWidth="10" strokeLinecap="round"
        style={{ transition: "all 0.15s", filter: `drop-shadow(0 0 12px ${col}88)` }}
      />
      <text x={cx} y={cy + 8} textAnchor="middle" fill={col} fontSize="26" fontWeight="800"
        fontFamily="monospace" style={{ transition: "fill 0.15s" }}>
        {health.toFixed(2)}x
      </text>
      <text x={cx} y={cy + 26} textAnchor="middle" fill="#8B949E" fontSize="11" fontFamily="sans-serif">
        HEALTH RATIO
      </text>
    </svg>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const EMPTY_STATS: GlobalStats = {
  totalUsers: 0,
  totalProtections: 0,
  totalValueProtectedUsd: 0,
  feeBps: 0,
  isPaused: false,
};

export default function LandingPage() {
  const { connection } = useConnection();

  // Animated demo health ratio for the hero gauge
  const [health, setHealth] = useState(1.72);
  useEffect(() => {
    const id = setInterval(() => {
      setHealth((prev) => {
        const next = prev - 0.015;
        return next < 1.1 ? 1.92 : next;
      });
    }, 120);
    return () => clearInterval(id);
  }, []);

  // Live global stats from on-chain GlobalConfig PDA
  const { data: stats = EMPTY_STATS } = useQuery<GlobalStats>({
    queryKey: ["globalStats"],
    queryFn: async () => (await fetchGlobalConfig(connection)) ?? EMPTY_STATS,
    refetchInterval: ACTIVITY_REFRESH_INTERVAL_MS,
    staleTime: 8_000,
  });

  const color = healthColor(health);

  // Format stat values — show live on-chain data, fall back to zeros while loading
  const statCards = [
    { label: "Total Value Protected", value: formatUsd(stats.totalValueProtectedUsd) },
    { label: "Protection Events",     value: stats.totalProtections.toLocaleString() },
    { label: "Active Users",          value: stats.totalUsers.toLocaleString() },
    { label: "Protocol Fee",          value: `${(stats.feeBps / 100).toFixed(2)}%` },
  ];

  return (
    <div className="max-w-5xl mx-auto px-6">
      {/* Hero section */}
      <div className="flex flex-col items-center text-center py-20 gap-8">
        <div className="inline-flex items-center gap-2 bg-aegis-green/10 border border-aegis-green/30 rounded-full px-4 py-1.5 text-xs text-aegis-green font-mono">
          <span className="w-1.5 h-1.5 rounded-full bg-aegis-green animate-pulse" />
          Live on Solana Mainnet
        </div>

        <div className="relative">
          <div
            className="absolute inset-0 rounded-full blur-3xl opacity-20 pointer-events-none"
            style={{ background: color }}
          />
          <HeroGauge health={health} />
        </div>

        <h1 className="text-4xl md:text-5xl font-bold text-white leading-tight max-w-2xl">
          Your Kamino positions,<br />
          <span className="text-aegis-green">protected while you sleep</span>
        </h1>
        <p className="text-aegis-muted text-lg max-w-xl">
          Portfolio risk monitoring and liquidation-protection tooling for Kamino borrowers.
          Set per-position thresholds, preview the exact protective transaction,
          and inspect real on-chain receipts.
        </p>
        <div className="flex gap-3 flex-wrap justify-center">
          <Link
            href="/dashboard"
            className="px-6 py-3 rounded-xl bg-aegis-green text-aegis-bg font-bold text-sm hover:opacity-90 transition-all"
          >
            Launch App
          </Link>
          <Link
            href="/activity"
            className="px-6 py-3 rounded-xl border border-aegis-border text-white text-sm hover:border-aegis-green/40 transition-all"
          >
            View Activity
          </Link>
        </div>
      </div>

      {/* Live stats bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-16">
        {statCards.map((s) => (
          <div key={s.label} className="bg-aegis-card border border-aegis-border rounded-xl p-4 text-center">
            <p className="text-aegis-green font-mono font-bold text-xl">{s.value}</p>
            <p className="text-aegis-muted text-xs mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Feature grid */}
      <div className="grid md:grid-cols-2 gap-4 mb-20">
        {FEATURES.map((f) => (
          <div
            key={f.title}
            className="bg-aegis-card border border-aegis-border rounded-xl p-5 hover:border-aegis-green/30 transition-all"
          >
            <div className="text-2xl mb-3">{f.icon}</div>
            <h3 className="text-white font-bold text-sm mb-1">{f.title}</h3>
            <p className="text-aegis-muted text-sm leading-relaxed">{f.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
