/**
 * GET /api/find-demo-wallet?count=5
 *
 * Discovers wallets that satisfy ALL of:
 *   1. Own at least one obligation on the Kamino main market.
 *   2. That obligation has at least one borrow position.
 *   3. KaminoMarket.getAllUserObligations(wallet) actually returns it
 *      (i.e. correct obligation tag — vanilla).
 *
 * The third filter is the important one: many wallets own Multiply / Leverage
 * obligations that getAllUserObligations does NOT return.  Those make the
 * dashboard show $0.00 even though the chain says otherwise.
 *
 * Returns: { tested, valid, demoWallets: Array<{ wallet, obligationCount, totalBorrowedUsd }> }
 *
 * Use any returned wallet as NEXT_PUBLIC_SIMULATION_WALLET in .env.local.
 */

import { NextRequest, NextResponse } from "next/server";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";
import { QUICKNODE_RPC_ENDPOINT, KAMINO_MAIN_MARKET } from "@/lib/constants";

// One-shot discovery utility — heavy memory footprint, never invoked from
// production traffic.  Force-dynamic so it never runs at build time.
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const want = Math.min(
    Math.max(parseInt(req.nextUrl.searchParams.get("count") ?? "5", 10), 1),
    10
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
    if (!market) throw new Error("KaminoMarket.load returned null");

    // Pull all obligations on the main market.  Heavy one-time call.
    const all: any[] = await market.getAllObligationsForMarket();

    // Walk obligations, group by owner, pick owners whose vanilla list is non-empty.
    const seen = new Set<string>();
    const demoWallets: Array<{
      wallet: string;
      obligationCount: number;
      totalBorrowedUsd: number;
    }> = [];

    let tested = 0;
    for (const ob of all) {
      if (demoWallets.length >= want) break;
      const owner = pkStr(ob?.state?.owner) || pkStr(ob?.obligation?.owner) || pkStr(ob?.owner);
      if (!owner || seen.has(owner)) continue;
      seen.add(owner);

      // Quick reject: this obligation must have a borrow.
      const borrowsList = ob?.borrows;
      const arr = borrowsList instanceof Map
        ? Array.from(borrowsList.values())
        : Array.isArray(borrowsList) ? borrowsList : [];
      const hasBorrow = arr.some((b: any) => {
        const amt = b?.borrowedAmount ?? b?.amount ?? 0;
        const n = typeof amt === "number" ? amt : Number(amt?.toString?.() ?? 0);
        return n > 0;
      });
      if (!hasBorrow) continue;

      // The real test: does getAllUserObligations actually return something?
      tested++;
      try {
        const userObs: any[] = await market.getAllUserObligations(address(owner));
        if (userObs && userObs.length > 0) {
          const totalBorrowedUsd = userObs.reduce((sum: number, o: any) => {
            const stats = o?.refreshedStats;
            const total = stats?.userTotalBorrow ?? stats?.totalBorrowed ?? 0;
            const n = typeof total === "number"
              ? total
              : Number(total?.toString?.() ?? 0);
            return sum + n;
          }, 0);
          demoWallets.push({
            wallet: owner,
            obligationCount: userObs.length,
            totalBorrowedUsd,
          });
        }
      } catch {
        // skip this owner
      }
    }

    return NextResponse.json({
      totalObligationsOnMarket: all.length,
      ownersTested: tested,
      validDemoWallets: demoWallets.length,
      demoWallets,
    });
  } catch (err: any) {
    console.error("[api/find-demo-wallet] error:", err?.message ?? err);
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
