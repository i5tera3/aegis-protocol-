/**
 * GET /api/demo-positions?limit=6
 *
 * Returns up to N curated public demo obligations from the Kamino main market
 * as full KaminoPosition objects (same shape as /api/positions).  Used by the
 * dashboard in portfolio mode when the connected/demo wallet has fewer than
 * a handful of obligations of its own.
 *
 * Filters:
 *   - obligation has at least one borrow (otherwise nothing to "protect")
 *   - obligation decodes successfully (skipped if reserve metadata missing)
 *
 * Responses are real on-chain data; the SDK's `getAllObligationsForMarket`
 * is called server-side and decoded here.  No mocks.
 */

import { NextRequest, NextResponse } from "next/server";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";
import type { KaminoPosition, AssetPosition } from "@/lib/kamino";
import { QUICKNODE_RPC_ENDPOINT, KAMINO_MAIN_MARKET } from "@/lib/constants";

// ─── Server-process market cache ─────────────────────────────────────────────

const _marketCache = new Map<string, any>();

async function getMarket(rpc: any, marketAddrStr: string): Promise<any> {
  const key = `${QUICKNODE_RPC_ENDPOINT}:${marketAddrStr}`;
  if (!_marketCache.has(key)) {
    const market = await KaminoMarket.load(
      rpc,
      address(marketAddrStr),
      400,
      undefined,
      true
    );
    if (!market) {
      throw new Error(`KaminoMarket.load returned null for ${marketAddrStr}`);
    }
    _marketCache.set(key, market);
  }
  return _marketCache.get(key)!;
}

// Force dynamic — this route reads on-chain data and must not be statically
// generated at build time.
export const dynamic = "force-dynamic";

/**
 * Curated demo wallets — each owns at least one vanilla Kamino obligation
 * with active borrows.  Discovered via /api/find-demo-wallet and verified to
 * decode through getAllUserObligations.
 *
 * Why a hardcoded list instead of getAllObligationsForMarket?
 *   - getAllObligationsForMarket loads thousands of obligations into memory
 *     and OOMs Node at 4GB locally / 1GB on Vercel default.
 *   - Per-wallet fetches return ~1 obligation each — negligible memory.
 */
const DEMO_WALLETS: string[] = [
  "BAVoXSR2Pcv6W4HswwFetVhwZy5ATrDqw9mUETPQ1eWY",
  "EvUq1EjkCSM3x5vETG7rA4qooVD16qgxMDx2Zyu1d835",
];

/**
 * Curated demo obligations fetched directly by address.  Used for non-vanilla
 * obligations that getAllUserObligations(owner) does not return — e.g.
 * Multiply or Leverage tags.  Verified to decode and return non-dust values.
 */
const DEMO_OBLIGATIONS: string[] = [
  "JEJvqMqwyk2XGonDNfX4pPLNtKZCgxDJZP83YDWrxmjM",
];

/** Skip positions whose total borrowed USD is below this floor. */
const DUST_FLOOR_USD = 0.05;

// ─── Route ────────────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const limit = Math.min(
    Math.max(parseInt(req.nextUrl.searchParams.get("limit") ?? "6", 10), 1),
    25
  );
  const marketAddrStr = KAMINO_MAIN_MARKET.toBase58();

  try {
    const rpc = createSolanaRpc(QUICKNODE_RPC_ENDPOINT);
    const market: any = await getMarket(rpc, marketAddrStr);

    // Fetch each curated wallet's obligations + each curated obligation in
    // parallel.  Each call returns a tiny payload — memory bounded by the
    // count of curated entries, not by the global obligation set.
    const [perWallet, perObligation] = await Promise.all([
      Promise.all(
        DEMO_WALLETS.map(async (w) => {
          try {
            return (await market.getAllUserObligations(address(w))) as any[];
          } catch {
            return [];
          }
        })
      ),
      Promise.all(
        DEMO_OBLIGATIONS.map(async (o) => {
          try {
            const ob = await market.getObligationByAddress(address(o));
            return ob ? [ob] : [];
          } catch {
            return [];
          }
        })
      ),
    ]);

    // Flatten + decode + filter (dedupe by obligationPubkey)
    const positions: KaminoPosition[] = [];
    const seen = new Set<string>();
    const candidates = [...perWallet.flat(), ...perObligation.flat()];
    for (const ob of candidates) {
      if (positions.length >= limit) break;
      const pos = obligationToPosition(ob, marketAddrStr);
      if (!pos) continue;
      if (seen.has(pos.obligationPubkey)) continue;
      if (pos.deposits.length === 0) continue;
      if (pos.totalBorrowedUsd < DUST_FLOOR_USD) continue;
      seen.add(pos.obligationPubkey);
      positions.push(pos);
    }

    return NextResponse.json(positions);
  } catch (err: any) {
    console.error("[api/demo-positions] error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}

// ─── Internal decoder (mirrors /api/positions) ────────────────────────────────

function obligationToPosition(
  obligation: any,
  marketAddr: string
): KaminoPosition | null {
  try {
    const stats = obligation.refreshedStats;

    const depositList = toArray(obligation.deposits);
    const borrowList  = toArray(obligation.borrows);

    const deposits: AssetPosition[] = depositList.map((d: any) => {
      const mint = pkStr(d.mintAddress);
      return {
        mint,
        symbol:   d.reserveInfo?.symbol ?? mint.slice(0, 6) ?? "?",
        decimals: d.reserveInfo?.decimals ?? d.reserveInfo?.mintDecimals ?? 9,
        amount:   safeNumber(d.amount),
        usdValue: safeNumber(d.marketValueRefreshed),
      };
    });

    const borrows: AssetPosition[] = borrowList.map((b: any) => {
      const mint = pkStr(b.mintAddress);
      return {
        mint,
        symbol:   b.reserveInfo?.symbol ?? mint.slice(0, 6) ?? "?",
        decimals: b.reserveInfo?.decimals ?? b.reserveInfo?.mintDecimals ?? 6,
        amount:   safeNumber(b.amount),
        usdValue: safeNumber(b.marketValueRefreshed),
      };
    });

    const totalCollateralUsd = deposits.reduce((s, d) => s + d.usdValue, 0);
    const totalBorrowedUsd   = borrows.reduce((s, b) => s + b.usdValue, 0);
    const currentLtv =
      totalCollateralUsd > 0 ? totalBorrowedUsd / totalCollateralUsd : 0;
    const liqThreshold = safeNumber(stats?.liquidationLtv) || 0.8;

    // Health ratio with the same fallback logic used by /api/positions —
    // derive from currentLtv vs liqThreshold when borrowUtilizationRate is
    // unavailable for non-vanilla obligation types.
    const utilizationRate = safeNumber(stats?.borrowUtilizationRate);
    let healthRatio = utilizationRate > 0 ? 1 / utilizationRate : 0;
    if (healthRatio === 0 && currentLtv > 0 && liqThreshold > 0) {
      healthRatio = liqThreshold / currentLtv;
    }

    const obligationPubkey: string =
      pkStr(obligation.obligationAddress) ||
      pkStr(obligation.address) ||
      "";

    if (!obligationPubkey) return null;

    return {
      obligationPubkey,
      marketPubkey: marketAddr,
      deposits,
      borrows,
      healthRatio: parseFloat(healthRatio.toFixed(4)),
      totalCollateralUsd,
      totalBorrowedUsd,
      currentLtv,
      liqThreshold,
      isDemo: true,
    };
  } catch {
    return null;
  }
}

function toArray(val: any): any[] {
  if (!val) return [];
  if (val instanceof Map) return Array.from(val.values());
  if (Array.isArray(val)) return val;
  if (typeof val[Symbol.iterator] === "function") return Array.from(val);
  return [];
}

function safeNumber(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number")            return val;
  if (typeof val.toNumber === "function") return val.toNumber();
  if (typeof val.toFixed  === "function") return parseFloat(val.toFixed(18));
  return parseFloat(String(val)) || 0;
}

function pkStr(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val.toBase58 === "function") return val.toBase58();
  if (typeof val.toString === "function") return val.toString();
  return "";
}
