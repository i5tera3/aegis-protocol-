/**
 * GET /api/markets
 *
 * One-shot discovery: lists every Kamino LendingMarket account that the SDK
 * can actually decode, sorted by lamports (largest first — the real "main"
 * market is the top one in nearly every case).
 *
 * Returns: { count, rpc, markets: Array<{ address, lamports, owner, version, reserveCount }> }
 *
 * Each entry includes the on-chain "version" field and reserve count so the
 * canonical main market is unambiguous.
 */

import { NextResponse } from "next/server";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";
import { Connection, PublicKey } from "@solana/web3.js";
import { QUICKNODE_RPC_ENDPOINT, KLEND_PROGRAM_ID } from "@/lib/constants";

// Force dynamic — without this Next.js auto-static-generates this route at
// build time, freezing a snapshot of every Kamino market and hitting the RPC
// during build (which can fail or cache stale data).  Discovery routes must
// always run fresh.
export const dynamic = "force-dynamic";

// bs58 has no bundled types; require it dynamically
// eslint-disable-next-line @typescript-eslint/no-var-requires
const bs58 = require("bs58") as { encode: (b: Uint8Array) => string };

// LendingMarket account discriminator (first 8 bytes of every market account).
const LENDING_MARKET_DISCRIMINATOR = new Uint8Array([
  246, 114, 50, 98, 72, 157, 28, 120,
]);

export async function GET() {
  try {
    const connection = new Connection(QUICKNODE_RPC_ENDPOINT, "confirmed");
    const rpc        = createSolanaRpc(QUICKNODE_RPC_ENDPOINT);

    // 1. Find every account on chain owned by KLend with the matching discriminator
    const accounts = await connection.getProgramAccounts(
      new PublicKey(KLEND_PROGRAM_ID),
      {
        commitment: "confirmed",
        encoding: "base64",
        filters: [
          {
            memcmp: {
              offset: 0,
              bytes: bs58.encode(LENDING_MARKET_DISCRIMINATOR),
            },
          },
        ],
        dataSlice: { offset: 0, length: 0 },
      }
    );

    // 2. Sort candidates by lamports descending (heuristic: real markets fund deeper)
    const sorted = accounts
      .map((a) => ({ address: a.pubkey.toBase58(), lamports: a.account.lamports }))
      .sort((a, b) => b.lamports - a.lamports);

    // 3. Try to decode the top 30 with the SDK in parallel.  Anything that
    //    decodes successfully and reports a non-zero reserve count is a real
    //    market.  Cap at 30 to keep the response fast.
    const top = sorted.slice(0, 30);
    const decoded = await Promise.all(
      top.map(async (m) => {
        try {
          const market: any = await KaminoMarket.load(
            rpc,
            address(m.address),
            400,
            undefined,
            true
          );
          if (!market) return null;
          const reserveCount = market.reserves?.size ?? 0;
          const version =
            market.state?.version ??
            market.market?.version ??
            null;
          return {
            address: m.address,
            lamports: m.lamports,
            version: version === null ? null : Number(version),
            reserveCount,
          };
        } catch {
          return null;
        }
      })
    );

    const real = decoded.filter((m): m is NonNullable<typeof m> => m !== null);
    // Sort: most reserves first, then most lamports
    real.sort((a, b) => b.reserveCount - a.reserveCount || b.lamports - a.lamports);

    return NextResponse.json({
      rawDiscriminatorMatches: accounts.length,
      decodedCount: real.length,
      rpc: QUICKNODE_RPC_ENDPOINT,
      markets: real,
    });
  } catch (err: any) {
    console.error("[api/markets] error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}
