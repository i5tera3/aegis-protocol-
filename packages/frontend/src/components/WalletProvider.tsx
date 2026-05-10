"use client";
/**
 * Solana wallet adapter provider stack for Aegis Protocol.
 *
 * Uses only the SolflareWalletAdapter — Aegis is Solflare-native.
 * The ConnectionProvider is configured with the Quicknode endpoint from env.
 *
 * Import:  import { AegisWalletProvider } from "@/components/WalletProvider";
 * Usage:   wrap the <body> in layout.tsx, inside AegisQueryProvider.
 */
import { useMemo } from "react";
import { ConnectionProvider, WalletProvider } from "@solana/wallet-adapter-react";
import { WalletModalProvider } from "@solana/wallet-adapter-react-ui";
import { SolflareWalletAdapter } from "@solana/wallet-adapter-wallets";
import { QUICKNODE_RPC_ENDPOINT } from "@/lib/constants";

// Import the default wallet-adapter UI styles.
// These are scoped and will not override Tailwind classes.
import "@solana/wallet-adapter-react-ui/styles.css";

interface Props {
  children: React.ReactNode;
}

export function AegisWalletProvider({ children }: Props) {
  // Memoize so the adapter instance is not recreated on every render.
  const wallets = useMemo(() => [new SolflareWalletAdapter()], []);

  return (
    <ConnectionProvider endpoint={QUICKNODE_RPC_ENDPOINT}>
      <WalletProvider wallets={wallets} autoConnect>
        <WalletModalProvider>{children}</WalletModalProvider>
      </WalletProvider>
    </ConnectionProvider>
  );
}
