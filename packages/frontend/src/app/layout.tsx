import type { Metadata } from "next";
import "./globals.css";
import Navbar from "@/components/Navbar";
import { AegisWalletProvider } from "@/components/WalletProvider";
import { AegisQueryProvider } from "@/app/QueryProvider";
import { SolflareAppDetector } from "@/components/SolflareAppDetector";

export const metadata: Metadata = {
  title: "Aegis Protocol",
  description: "Automated liquidation protection for Kamino Finance on Solana",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-aegis-bg min-h-screen">
        {/*
         * Provider order:
         *   AegisQueryProvider  — outermost; no wallet dependency
         *   AegisWalletProvider — ConnectionProvider + WalletProvider + ModalProvider
         *   SolflareAppDetector — client-only UA sniff; adds .solflare-inapp to <body>
         *   Navbar              — uses useWallet() + useWalletModal()
         *   main                — page content
         */}
        <AegisQueryProvider>
          <AegisWalletProvider>
            <SolflareAppDetector />
            <Navbar />
            <main className="pt-14">{children}</main>
          </AegisWalletProvider>
        </AegisQueryProvider>
      </body>
    </html>
  );
}
