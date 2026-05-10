/**
 * GET /api/positions
 *
 * Server-side Kamino Finance integration.
 * @kamino-finance/klend-sdk is imported ONLY here — never in client bundles.
 *
 * Query params (one required):
 *   ?wallet=<base58>                          → KaminoPosition[]
 *   ?obligation=<base58>[&market=<base58>]    → KaminoPosition | null
 *
 * The market param defaults to KAMINO_MAIN_MARKET when omitted.
 * The market object is cached per (rpcEndpoint, marketAddress) pair for the
 * lifetime of the server process — loading reserves is expensive (~200 ms).
 */

import { NextRequest, NextResponse } from "next/server";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";
import type { KaminoPosition } from "@/lib/kamino";
import { QUICKNODE_RPC_ENDPOINT, KAMINO_MAIN_MARKET } from "@/lib/constants";

// ─── Server-process market cache ─────────────────────────────────────────────

const _marketCache = new Map<string, any>();

async function getMarket(rpc: any, marketAddrStr: string): Promise<any> {
  const key = `${QUICKNODE_RPC_ENDPOINT}:${marketAddrStr}`;
  if (!_marketCache.has(key)) {
    // Pre-flight: verify the market account exists and is owned by klend.
    // KaminoMarket.load returns null silently if the account doesn't exist;
    // checking first turns silent nulls into actionable errors.
    const acctResp: any = await (rpc.getAccountInfo(address(marketAddrStr), {
      encoding: "base64",
    }).send?.() ?? Promise.resolve(null));
    const acct = acctResp?.value ?? null;
    if (!acct) {
      throw new Error(
        `Market account ${marketAddrStr} does not exist on chain. ` +
        `RPC=${QUICKNODE_RPC_ENDPOINT}. ` +
        `The hardcoded KAMINO_MAIN_MARKET in src/lib/constants.ts is wrong or stale.`
      );
    }
    if (acct.owner && acct.owner !== "KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD") {
      throw new Error(
        `Market account ${marketAddrStr} exists but is owned by ${acct.owner}, ` +
        `not the klend program (KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD).`
      );
    }

    // Signature: load(rpc, marketAddress, recentSlotDurationMs, programId?, withReserves?, farmsProgramId?)
    const market = await KaminoMarket.load(
      rpc,
      address(marketAddrStr),
      /* recentSlotDurationMs */ 400,
      /* programId            */ undefined,
      /* withReserves         */ true
    );
    if (!market) {
      throw new Error(
        `KaminoMarket.load returned null for ${marketAddrStr} despite the ` +
        `account existing. Likely a klend-sdk discriminator/version mismatch.`
      );
    }
    _marketCache.set(key, market);
  }
  return _marketCache.get(key)!;
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const walletParam     = searchParams.get("wallet");
  const obligationParam = searchParams.get("obligation");
  const marketParam     = searchParams.get("market");

  const marketAddrStr = marketParam ?? KAMINO_MAIN_MARKET.toBase58();

  try {
    const rpc = createSolanaRpc(QUICKNODE_RPC_ENDPOINT);

    // ── Single obligation ───────────────────────────────────────────────────
    if (obligationParam) {
      const market     = await getMarket(rpc, marketAddrStr);
      const obligation = await market.getObligationByAddress(
        address(obligationParam)
      );
      if (!obligation) {
        return NextResponse.json(null);
      }
      return NextResponse.json(obligationToPosition(obligation, marketAddrStr));
    }

    // ── All positions for wallet ────────────────────────────────────────────
    if (walletParam) {
      const market      = await getMarket(rpc, marketAddrStr);
      // SDK renamed getObligationsByOwner → getAllUserObligations
      const obligations = await market.getAllUserObligations(
        address(walletParam)
      );
      const positions   = (obligations as any[])
        .map((ob) => obligationToPosition(ob, marketAddrStr))
        .filter((p): p is KaminoPosition => p !== null);
      return NextResponse.json(positions);
    }

    return NextResponse.json(
      { error: "wallet or obligation query param required" },
      { status: 400 }
    );
  } catch (err: any) {
    console.error("[api/positions] error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/**
 * Convert a Kamino SDK obligation object to a plain serialisable KaminoPosition.
 * All SDK-specific types (Decimal, BN, PublicKey) are reduced to primitives here
 * so the JSON response contains only numbers and strings.
 */
function obligationToPosition(
  obligation: any,
  marketAddr: string
): KaminoPosition | null {
  try {
    const stats = obligation.refreshedStats;

    // v2 SDK: deposits / borrows are Maps; v1 SDK: arrays.  Normalise.
    const depositList = toArray(obligation.deposits);
    const borrowList  = toArray(obligation.borrows);

    const deposits = depositList.map((d: any) => {
      const mint = pkStr(d.mintAddress);
      return {
        mint,
        symbol:   d.reserveInfo?.symbol ?? mint.slice(0, 6) ?? "?",
        decimals: d.reserveInfo?.decimals ?? d.reserveInfo?.mintDecimals ?? 9,
        amount:   safeNumber(d.amount),
        usdValue: safeNumber(d.marketValueRefreshed),
      };
    });

    const borrows = borrowList.map((b: any) => {
      const mint = pkStr(b.mintAddress);
      return {
        mint,
        symbol:   b.reserveInfo?.symbol ?? mint.slice(0, 6) ?? "?",
        decimals: b.reserveInfo?.decimals ?? b.reserveInfo?.mintDecimals ?? 6,
        amount:   safeNumber(b.amount),
        usdValue: safeNumber(b.marketValueRefreshed),
      };
    });

    const totalCollateralUsd = deposits.reduce((s: number, d: any) => s + d.usdValue, 0);
    const totalBorrowedUsd   = borrows.reduce((s: number, b: any) => s + b.usdValue, 0);
    const currentLtv =
      totalCollateralUsd > 0 ? totalBorrowedUsd / totalCollateralUsd : 0;
    const liqThreshold = safeNumber(stats?.liquidationLtv) || 0.8;

    // Health ratio.  Preferred source is the SDK-computed borrowUtilizationRate
    // (which matches the keeper formula exactly).  For obligations where the
    // SDK doesn't populate it (some non-vanilla obligations on devnet/mainnet),
    // we derive it from currentLtv vs the reserve liquidationLtv:
    //   health ≈ liqThreshold / currentLtv
    // This is the same ratio Kamino uses internally to decide liquidation.
    const utilizationRate = safeNumber(stats?.borrowUtilizationRate);
    let healthRatio = utilizationRate > 0 ? 1 / utilizationRate : 0;
    if (healthRatio === 0 && currentLtv > 0 && liqThreshold > 0) {
      healthRatio = liqThreshold / currentLtv;
    }

    const obligationPubkey: string =
      pkStr(obligation.obligationAddress) ||
      pkStr(obligation.address) ||
      "";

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
    };
  } catch (err: any) {
    console.error("[api/positions] obligationToPosition error:", err?.message ?? err);
    return null;
  }
}

/** Normalise an SDK collection that may be a Map<K,V>, V[], or undefined. */
function toArray(val: any): any[] {
  if (!val) return [];
  if (val instanceof Map) return Array.from(val.values());
  if (Array.isArray(val)) return val;
  if (typeof val[Symbol.iterator] === "function") return Array.from(val);
  return [];
}

/** Safely reduce any Kamino Decimal / BN / number to a JS primitive. */
function safeNumber(val: any): number {
  if (val === null || val === undefined) return 0;
  if (typeof val === "number")                  return val;
  if (typeof val.toNumber === "function")       return val.toNumber();
  if (typeof val.toFixed  === "function")       return parseFloat(val.toFixed(18));
  return parseFloat(String(val)) || 0;
}

/**
 * Extract a base58 string from any pubkey-shaped value.
 * Handles v1 PublicKey (toBase58), v2 Address (branded string), or raw string.
 */
function pkStr(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val.toBase58 === "function") return val.toBase58();
  if (typeof val.toString === "function") return val.toString();
  return "";
}
