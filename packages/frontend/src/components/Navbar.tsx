"use client";
import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";

export default function Navbar() {
  const { connected, publicKey, disconnect } = useWallet();
  const { setVisible } = useWalletModal();

  const addr = publicKey?.toBase58() ?? "";

  return (
    <nav className="fixed top-0 left-0 right-0 z-50 h-14 bg-aegis-bg border-b border-aegis-border flex items-center px-6 gap-6">
      <Link href="/" className="flex items-center gap-2 mr-4">
        <span className="text-aegis-green font-mono font-bold text-lg tracking-tight">AEGIS</span>
        <span className="text-aegis-muted text-xs font-mono">PROTOCOL</span>
      </Link>

      <Link href="/dashboard" className="text-sm text-aegis-muted hover:text-white transition-colors">
        Dashboard
      </Link>
      <Link href="/activity" className="text-sm text-aegis-muted hover:text-white transition-colors">
        Activity
      </Link>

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
            {addr.slice(0, 4)}...{addr.slice(-4)}
          </button>
        ) : (
          <button
            onClick={() => setVisible(true)}
            className="px-4 py-1.5 rounded-lg bg-aegis-green text-aegis-bg text-xs font-bold hover:opacity-90 transition-all"
          >
            Connect Solflare
          </button>
        )}
      </div>
    </nav>
  );
}
