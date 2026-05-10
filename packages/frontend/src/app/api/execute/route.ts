/**
 * POST /api/execute
 *
 * REAL on-chain execution proof — devnet only.
 *
 * Body:    { obligationPubkey?: string }
 * Returns: { signature, explorer, payer, programId, eventPda, usedAirdrop }
 *
 * Flow (server-only, no user funds, no user signing):
 *   1. Resolve payer:
 *        - EXECUTOR_SECRET_KEY env var (persistent, recommended)  → skip airdrop
 *        - else                                                    → ephemeral + airdrop
 *   2. Build a real Aegis `demo_record_event` instruction targeting the
 *      deployed program on devnet.  Encodes obligation + health + amount
 *      into instruction data, creates a ProtectionEvent PDA, emits structured
 *      logs.  This is the real protocol's data shape — not a system transfer.
 *   3. Compile to VersionedTransaction (v0), sign, send, confirm.
 *   4. Return real signature + Explorer link + the new event PDA address.
 */

import { NextRequest, NextResponse } from "next/server";
import {
  clusterApiUrl,
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from "@solana/web3.js";

// ─── Config ───────────────────────────────────────────────────────────────────

const DEVNET_ENDPOINT =
  process.env.NEXT_PUBLIC_DEVNET_RPC_ENDPOINT ?? clusterApiUrl("devnet");

const AEGIS_PROGRAM_ID = new PublicKey(
  "6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y"
);

// sha256("global:demo_record_event")[0..8]
const DEMO_RECORD_EVENT_DISCRIMINATOR = Buffer.from([
  15, 73, 53, 217, 106, 194, 108, 63,
]);

const DEMO_EVENT_SEED = Buffer.from("demo-event");

// ─── Route handler ────────────────────────────────────────────────────────────

export async function POST(req: NextRequest) {
  let body: { obligationPubkey?: string } = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  // Default obligation = the program ID itself (any valid 32-byte key works
  // for the demo — it's stored in event data, not used as an account).
  const obligationStr = body?.obligationPubkey;
  let obligationKey: PublicKey;
  try {
    obligationKey = obligationStr
      ? new PublicKey(obligationStr)
      : AEGIS_PROGRAM_ID;
  } catch {
    return NextResponse.json(
      { error: "obligationPubkey is not a valid base58 PublicKey" },
      { status: 400 }
    );
  }

  try {
    const connection = new Connection(DEVNET_ENDPOINT, "confirmed");

    // 1. Resolve payer
    const persistent  = loadPersistentExecutor();
    const payer       = persistent ?? Keypair.generate();
    let   usedAirdrop = false;

    if (!persistent) {
      try {
        const airdropSig = await connection.requestAirdrop(
          payer.publicKey,
          1_000_000_000
        );
        const bh = await connection.getLatestBlockhash("confirmed");
        await connection.confirmTransaction(
          {
            signature:            airdropSig,
            blockhash:            bh.blockhash,
            lastValidBlockHeight: bh.lastValidBlockHeight,
          },
          "confirmed"
        );
        usedAirdrop = true;
      } catch (e: any) {
        throw new Error(
          `Devnet airdrop failed (${e?.message ?? e}). The public devnet faucet ` +
          `is heavily rate-limited. Fix: in packages/frontend/.env.local set ` +
          `EXECUTOR_SECRET_KEY to a JSON byte array from \`solana-keygen new -o key.json\` ` +
          `then fund the pubkey once at https://faucet.solana.com/.`
        );
      }
    } else {
      const balance = await connection.getBalance(payer.publicKey, "confirmed");
      if (balance < 10_000_000) {
        throw new Error(
          `Persistent executor ${payer.publicKey.toBase58()} balance is ${balance} lamports — ` +
          `not enough for rent + fee. Fund it at https://faucet.solana.com/ (devnet) and retry.`
        );
      }
    }

    // 2. Verify the program is actually deployed on devnet — surface a clear
    //    error if `anchor deploy` hasn't run yet.
    const programInfo = await connection.getAccountInfo(AEGIS_PROGRAM_ID, "confirmed");
    if (!programInfo) {
      throw new Error(
        `Aegis program ${AEGIS_PROGRAM_ID.toBase58()} is not deployed on devnet. ` +
        `Run from aegis_protocol/: \`solana program deploy target/deploy/aegis_protocol.so --url devnet --program-id target/deploy/aegis_protocol-keypair.json\`.`
      );
    }

    // 3. Derive the demo_event PDA. Seeds: [b"demo-event", signer, event_id]
    //    event_id is a client-generated u64 (here: ms timestamp ⊕ random).
    //    Both the off-chain PDA derivation and the on-chain seed check use
    //    this same value, eliminating the slot race that broke the previous
    //    `Clock::get()?.slot` design.
    const eventId  = BigInt(Date.now()) * BigInt(1000) + BigInt(Math.floor(Math.random() * 1000));
    const idBytes  = Buffer.alloc(8);
    idBytes.writeBigUInt64LE(eventId);

    const [eventPda] = PublicKey.findProgramAddressSync(
      [DEMO_EVENT_SEED, payer.publicKey.toBuffer(), idBytes],
      AEGIS_PROGRAM_ID
    );

    // 4. Build instruction data:
    //    [discriminator | event_id(u64) | obligation(32) | health_before(u64) | health_after(u64) | amount(u64)]
    const data = Buffer.concat([
      DEMO_RECORD_EVENT_DISCRIMINATOR,
      u64LE(eventId),
      obligationKey.toBuffer(),
      u64LE(BigInt(13_500)),    // health_before scaled 1e4 → 1.35x (below threshold)
      u64LE(BigInt(17_500)),    // health_after  scaled 1e4 → 1.75x (recovered)
      u64LE(BigInt(1_710_000)), // amount_protected micro-USDC → $1.71
    ]);

    const ix = new TransactionInstruction({
      programId: AEGIS_PROGRAM_ID,
      keys: [
        { pubkey: eventPda,                isSigner: false, isWritable: true  },
        { pubkey: payer.publicKey,         isSigner: true,  isWritable: true  },
        { pubkey: SystemProgram.programId, isSigner: false, isWritable: false },
      ],
      data,
    });

    // 5. Compile + sign + send + confirm — single attempt, deterministic PDA.
    const { blockhash, lastValidBlockHeight } =
      await connection.getLatestBlockhash("confirmed");

    const message = new TransactionMessage({
      payerKey:        payer.publicKey,
      recentBlockhash: blockhash,
      instructions:    [ix],
    }).compileToV0Message();

    const tx = new VersionedTransaction(message);
    tx.sign([payer]);

    const signature = await connection.sendTransaction(tx, { skipPreflight: false });
    await connection.confirmTransaction(
      { signature, blockhash, lastValidBlockHeight },
      "confirmed"
    );

    return NextResponse.json({
      signature,
      explorer: `https://explorer.solana.com/tx/${signature}?cluster=devnet`,
      payer:    payer.publicKey.toBase58(),
      programId: AEGIS_PROGRAM_ID.toBase58(),
      eventPda: eventPda.toBase58(),
      usedAirdrop,
    });
  } catch (err: any) {
    console.error("[api/execute] error:", err?.message ?? err);
    return NextResponse.json(
      { error: err?.message ?? "Internal server error" },
      { status: 500 }
    );
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function u64LE(value: bigint): Buffer {
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64LE(value);
  return buf;
}

function loadPersistentExecutor(): Keypair | null {
  const raw = process.env.EXECUTOR_SECRET_KEY;
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length !== 64) return null;
    return Keypair.fromSecretKey(Uint8Array.from(parsed));
  } catch {
    return null;
  }
}
