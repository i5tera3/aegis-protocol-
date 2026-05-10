/**
 * GET /api/sample-obligations?limit=5
 *
 * One-shot discovery: returns N real, active obligations from the Kamino main
 * market.  Use one of the returned obligationPubkeys to test /api/simulate.
 *
 * Returns: { count, sampled, obligations: [{ obligationPubkey, owner, depositCount, borrowCount }] }
 *
 * Picks obligations that have at least one borrow (so simulate has something
 * meaningful to operate on).
 */

import { NextRequest, NextResponse } from "next/server";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";
import { QUICKNODE_RPC_ENDPOINT, KAMINO_MAIN_MARKET } from "@/lib/constants";

// One-shot discovery utility — heavy memory footprint, never invoked from
// production traffic.  Force-dynamic so it never runs at build time.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const limit = Math.min(
    Math.max(parseInt(req.nextUrl.searchParams.get("limit") ?? "5", 10), 1),
    25
  );

  try {
    const rpc = createSolanaRpc(QUICKNODE_RPC_ENDPOINT);

    const market: any = await KaminoMarket.load(
      rpc,
      address(KAMINO_MAIN_MARKET.toBase58()),
      400,
      undefined,
      true
    );
    if (!market) {
      throw new Error("KaminoMarket.load returned null for main market");
    }

    // Fetch every obligation on the main market.  Heavy call (Kamino has
    // thousands of obligations) — fine for one-shot discovery, not for
    // production traffic.
    const all: any[] = await market.getAllObligationsForMarket();

    // Filter: has at least one borrow (so simulation does meaningful work).
    const active = all.filter((ob) => {
      const borrowsList = ob?.borrows ?? ob?.state?.borrows ?? [];
      const arr = borrowsList instanceof Map
        ? Array.from(borrowsList.values())
        : Array.isArray(borrowsList)
        ? borrowsList
        : [];
      return arr.some((b: any) => {
        const amt = b?.borrowedAmount ?? b?.amount ?? 0;
        const n   = typeof amt === "number" ? amt : Number(amt?.toString?.() ?? 0);
        return n > 0;
      });
    });

    const sampled = active.slice(0, limit).map((ob) => {
      const obligationPubkey: string = pkStr(ob?.obligationAddress) || pkStr(ob?.address);
      const owner: string =
        pkStr(ob?.state?.owner) ||
        pkStr(ob?.obligation?.owner) ||
        pkStr(ob?.owner);

      const deposits = ob?.deposits;
      const borrows  = ob?.borrows;
      const depositCount =
        deposits instanceof Map ? deposits.size :
        Array.isArray(deposits) ? deposits.length : 0;
      const borrowCount =
        borrows instanceof Map ? borrows.size :
        Array.isArray(borrows) ? borrows.length : 0;

      return { obligationPubkey, owner, depositCount, borrowCount };
    });

    return NextResponse.json({
      totalOnMarket: all.length,
      activeWithBorrows: active.length,
      sampled: sampled.length,
      obligations: sampled,
    });
  } catch (err: any) {
    console.error("[api/sample-obligations] error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}

function pkStr(val: any): string {
  if (!val) return "";
  if (typeof val === "string") return val;
  if (typeof val.toBase58 === "function") return val.toBase58();
  if (typeof val.toString === "function") return val.toString();
  return "";
}
