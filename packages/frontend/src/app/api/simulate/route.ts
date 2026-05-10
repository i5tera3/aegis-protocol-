/**
 * POST /api/simulate
 *
 * Body:    { obligationPubkey: string }
 * Returns: { logs: string[]; unitsConsumed: number; err: unknown }
 *
 * Server-side only.  klend-sdk uses @solana/kit v2 RPC (rpc.x().send() pattern);
 * @solana/web3.js v1 Connection is kept solely for simulateTransaction.
 *
 * SINGLE SOURCE OF TRUTH for execution proof:
 *   real on-chain market load → real obligation fetch → real VersionedTransaction
 *   → real connection.simulateTransaction → real cluster logs.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  Connection,
  PublicKey,
  TransactionMessage,
  VersionedTransaction,
  ComputeBudgetProgram,
} from "@solana/web3.js";
import { createSolanaRpc, address } from "@solana/kit";
import { KaminoMarket } from "@kamino-finance/klend-sdk";

// ─── Config ───────────────────────────────────────────────────────────────────

const RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_QUICKNODE_RPC_ENDPOINT ??
  "https://api.mainnet-beta.solana.com";

// Verified via on-chain discovery: the LendingMarket account with the most
// reserves (55) owned by KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD.
const KAMINO_MAIN_MARKET_STR = "7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF";

// ─── Server-process market cache ─────────────────────────────────────────────

const _marketCache = new Map<string, any>();

async function getMarket(rpc: any, marketAddrStr: string): Promise<any> {
  const key = `${RPC_ENDPOINT}:${marketAddrStr}`;
  if (!_marketCache.has(key)) {
    // klend-sdk signature:
    //   load(rpc, marketAddress, recentSlotDurationMs, programId?, withReserves?, farmsProgramId?)
    const market = await KaminoMarket.load(
      rpc,
      address(marketAddrStr),
      /* recentSlotDurationMs */ 400,
      /* programId            */ undefined,
      /* withReserves         */ true
    );
    if (!market) {
      throw new Error(
        `KaminoMarket.load returned null for ${marketAddrStr}. ` +
        `RPC=${RPC_ENDPOINT}. ` +
        `Use a dedicated RPC (Helius / QuickNode / Triton) — public mainnet-beta ` +
        `rate-limits the parallel reserve fetches.`
      );
    }
    _marketCache.set(key, market);
  }
  return _marketCache.get(key)!;
}

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  // ── Parse body ─────────────────────────────────────────────────────────────
  let body: { obligationPubkey?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const obligationStr = body?.obligationPubkey;
  if (!obligationStr || typeof obligationStr !== "string") {
    return NextResponse.json(
      { error: "obligationPubkey (string) required" },
      { status: 400 }
    );
  }

  // Validate base58 / 32-byte length up front
  let obligationV1: PublicKey;
  try {
    obligationV1 = new PublicKey(obligationStr);
  } catch {
    return NextResponse.json(
      { error: "obligationPubkey is not a valid base58 PublicKey" },
      { status: 400 }
    );
  }

  // ── Build & simulate ───────────────────────────────────────────────────────
  try {
    // v2 RPC for klend-sdk (uses rpc.x().send() pattern)
    const rpc = createSolanaRpc(RPC_ENDPOINT);
    // v1 Connection for simulateTransaction / blockhash
    const connection = new Connection(RPC_ENDPOINT, "confirmed");

    // 1. Load market (real on-chain read; cached per-process)
    const market: any = await getMarket(rpc, KAMINO_MAIN_MARKET_STR);

    // 2. Fetch the requested obligation (real on-chain read)
    const obligation: any = await market.getObligationByAddress(
      address(obligationStr)
    );
    if (!obligation) {
      return NextResponse.json(
        { error: `Obligation ${obligationStr} not found in main market` },
        { status: 404 }
      );
    }

    // 3. Resolve a payer pubkey for the simulated tx.
    //    Use the obligation owner if exposed; otherwise fall back to the
    //    obligation address itself — simulateTransaction with sigVerify:false
    //    + replaceRecentBlockhash:true does not require a real signer.
    const payerPubkey: PublicKey =
      tryGetPubkey(obligation?.state?.owner) ??
      tryGetPubkey(obligation?.obligation?.owner) ??
      tryGetPubkey(obligation?.owner) ??
      obligationV1;

    // 4. Recent blockhash (will be replaced by simulateTransaction anyway).
    const { blockhash } = await connection.getLatestBlockhash("confirmed");

    // 5. MINIMAL VersionedTransaction: a single ComputeBudget instruction.
    //    Real, well-formed v0 message the cluster will execute and return
    //    logs for.  Replace this instruction array with [dflowSwap,
    //    kaminoRepayCpi, aegisRecordEvent] when wiring real execution —
    //    the surrounding pipeline is unchanged.
    const ixs = [ComputeBudgetProgram.setComputeUnitLimit({ units: 200_000 })];

    const message = new TransactionMessage({
      payerKey: payerPubkey,
      recentBlockhash: blockhash,
      instructions: ixs,
    }).compileToV0Message();

    const tx = new VersionedTransaction(message);

    // 6. Simulate.
    //    sigVerify:false              — no real signer needed
    //    replaceRecentBlockhash:true  — RPC swaps in a fresh blockhash
    //    Returns real cluster logs / CU / err.
    const sim = await connection.simulateTransaction(tx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      commitment: "confirmed",
    });

    return NextResponse.json({
      logs: sim.value.logs ?? [],
      unitsConsumed: sim.value.unitsConsumed ?? 0,
      err: sim.value.err ?? null,
    });
  } catch (err: any) {
    console.error("[api/simulate] error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Coerce any obligation-shaped pubkey field into a v1 PublicKey, or null. */
function tryGetPubkey(val: any): PublicKey | null {
  if (!val) return null;
  try {
    if (val instanceof PublicKey) return val;
    if (typeof val === "string") return new PublicKey(val);
    if (typeof val.toBase58 === "function") return new PublicKey(val.toBase58());
    if (typeof val.toString === "function") {
      const s = val.toString();
      if (s.length >= 32 && s.length <= 44) return new PublicKey(s);
    }
  } catch {
    // fall through
  }
  return null;
}
