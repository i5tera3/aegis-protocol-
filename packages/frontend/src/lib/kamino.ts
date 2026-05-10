/**
 * Kamino Finance — client-side module.
 *
 * @kamino-finance/klend-sdk is NOT imported here.
 * All SDK calls run server-side inside /api/positions (route.ts).
 * This file contains only:
 *   - Shared TypeScript types (KaminoPosition, AssetPosition)
 *   - Thin fetch() wrappers that call the API route
 *
 * The types are the source-of-truth for the shape of the JSON returned by
 * the API route, so both sides of the wire agree on the structure.
 */
import { PublicKey } from "@solana/web3.js";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface AssetPosition {
  mint: string;
  symbol: string;
  /** Native mint decimal count (e.g. 9 for SOL, 6 for USDC) */
  decimals: number;
  /** Token amount in human-readable units */
  amount: number;
  /** USD market value, refreshed from oracle */
  usdValue: number;
}

export interface KaminoPosition {
  obligationPubkey: string;
  /** Market address this obligation belongs to */
  marketPubkey: string;
  deposits: AssetPosition[];
  borrows: AssetPosition[];
  /**
   * Health ratio: 1 / borrowUtilizationRate.
   * Matches the keeper calculation exactly.
   * 0 means either no borrows or data unavailable.
   */
  healthRatio: number;
  totalCollateralUsd: number;
  totalBorrowedUsd: number;
  /** Current LTV as a fraction (e.g. 0.514 = 51.4%) */
  currentLtv: number;
  /** Liquidation LTV threshold as a fraction */
  liqThreshold: number;
  /** True if this is a curated public demo obligation (not user-owned). */
  isDemo?: boolean;
}

// ─── Fetch wrappers ───────────────────────────────────────────────────────────

/**
 * Fetch all Kamino obligations owned by `walletPubkey` via the positions API.
 * Returns an empty array on error.
 */
export async function fetchKaminoPositions(
  walletPubkey: PublicKey
): Promise<KaminoPosition[]> {
  try {
    const res = await fetch(
      `/api/positions?wallet=${walletPubkey.toBase58()}`
    );
    if (!res.ok) {
      console.error("[kamino] fetchKaminoPositions HTTP", res.status);
      return [];
    }
    return (await res.json()) as KaminoPosition[];
  } catch (err) {
    console.error("[kamino] fetchKaminoPositions error:", err);
    return [];
  }
}

/**
 * Fetch curated demo positions from the Kamino main market via /api/demo-positions.
 * Used in the dashboard when the connected/demo wallet has few obligations of
 * its own — gives the portfolio view multiple real positions to render.
 * Each returned position carries `isDemo: true`.
 */
export async function fetchDemoPositions(
  limit: number = 6
): Promise<KaminoPosition[]> {
  try {
    const res = await fetch(`/api/demo-positions?limit=${limit}`);
    if (!res.ok) {
      console.error("[kamino] fetchDemoPositions HTTP", res.status);
      return [];
    }
    const json = (await res.json()) as KaminoPosition[];
    return json.map((p) => ({ ...p, isDemo: true }));
  } catch (err) {
    console.error("[kamino] fetchDemoPositions error:", err);
    return [];
  }
}

/**
 * Fetch a single obligation by address. Called on each WebSocket account-change
 * notification to get an updated health ratio without reloading all positions.
 * Returns null on error or when the obligation is not found.
 */
export async function fetchSingleObligation(
  obligationPubkey: PublicKey,
  marketPubkey?: PublicKey
): Promise<KaminoPosition | null> {
  try {
    const params = new URLSearchParams({
      obligation: obligationPubkey.toBase58(),
    });
    if (marketPubkey) params.set("market", marketPubkey.toBase58());

    const res = await fetch(`/api/positions?${params.toString()}`);
    if (!res.ok) {
      console.error("[kamino] fetchSingleObligation HTTP", res.status);
      return null;
    }
    return (await res.json()) as KaminoPosition | null;
  } catch (err) {
    console.error("[kamino] fetchSingleObligation error:", err);
    return null;
  }
}
