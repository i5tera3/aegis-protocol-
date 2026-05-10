/**
 * Anchor client for Aegis Protocol on-chain interactions.
 *
 * Exports:
 *   - PDA helpers (sync, no network)
 *   - Read functions (connection only — no wallet required)
 *   - Write functions (wallet required — return tx signature strings)
 *   - TypeScript types for all decoded on-chain accounts
 */
import {
  Connection,
  PublicKey,
  SystemProgram,
} from "@solana/web3.js";
import {
  AnchorProvider,
  BN,
  Idl,
  Program,
} from "@coral-xyz/anchor";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import IDL from "./idl/aegis_protocol.json";
import {
  AEGIS_PROGRAM_ID,
  HEALTH_SCALE,
  USDC_DECIMALS,
} from "./constants";

// ─── Exported types ───────────────────────────────────────────────────────────

export type ProtectionMode = "notify" | "partial_repay";

export interface ProtectionConfig {
  /** Obligation pubkey this config applies to */
  obligationPubkey: string;
  /** Human-scale health ratio threshold (e.g. 1.4) */
  healthThreshold: number;
  mode: ProtectionMode;
  repayPct: number;
  /** true = Notify-Only flow; false = Auto-Repay flow */
  notificationOnly: boolean;
  isActive: boolean;
  /** Unix milliseconds of last protection execution (0 = never) */
  lastTriggered: number;
  triggerCount: number;
}

export interface GlobalStats {
  totalUsers: number;
  totalProtections: number;
  /** USD value in human units (already divided by 1e6) */
  totalValueProtectedUsd: number;
  feeBps: number;
  isPaused: boolean;
}

export interface ProtectionEvent {
  /** React list key — PDA pubkey */
  id: string;
  userShort: string;
  obligationPubkey: string;
  healthBefore: number;
  healthAfter: number;
  /** Amount repaid in USD */
  amountProtectedUsd: number;
  /** Execution-savings field in USD. Planned: delta between routed price
   *  (DFlow) and reference router (Jupiter). Currently always 0 — the
   *  routing layer is roadmap; the on-chain `dflow_savings_bps` field is
   *  preserved for forward compatibility. */
  dflowSavingsUsd: number;
  /** Unix milliseconds */
  timestamp: number;
  /** PDA pubkey — use as Solana Explorer account link */
  pdaPubkey: string;
}

// ─── PDA helpers (sync) ───────────────────────────────────────────────────────

export function getGlobalConfigPda(): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("global")],
    AEGIS_PROGRAM_ID
  );
  return pda;
}

export function getProtectionConfigPda(
  owner: PublicKey,
  obligationPubkey: PublicKey
): PublicKey {
  const [pda] = PublicKey.findProgramAddressSync(
    [Buffer.from("protection"), owner.toBuffer(), obligationPubkey.toBuffer()],
    AEGIS_PROGRAM_ID
  );
  return pda;
}

// ─── Program factories ────────────────────────────────────────────────────────

/**
 * Returns a write-capable Program instance for the connected wallet.
 * Use this for register / update / deactivate calls.
 */
export function getProgram(
  connection: Connection,
  wallet: AnchorWallet
): Program {
  const provider = new AnchorProvider(connection, wallet, {
    commitment: "confirmed",
    preflightCommitment: "confirmed",
  });
  return new Program(IDL as Idl, provider);
}

/**
 * Returns a read-only Program instance (no wallet required).
 * Use this for fetching accounts without a connected wallet.
 */
function getReadonlyProgram(connection: Connection): Program {
  // Anchor requires a wallet even for reads; use a no-op stub.
  const stub = {
    publicKey: PublicKey.default,
    signTransaction: async (tx: any) => tx,
    signAllTransactions: async (txs: any[]) => txs,
  };
  const provider = new AnchorProvider(connection, stub as AnchorWallet, {
    commitment: "confirmed",
  });
  return new Program(IDL as Idl, provider);
}

// ─── Read functions ───────────────────────────────────────────────────────────

/**
 * Fetch and decode the GlobalConfig PDA.
 * Returns null if the program has not been initialized yet.
 */
export async function fetchGlobalConfig(
  connection: Connection
): Promise<GlobalStats | null> {
  try {
    const program = getReadonlyProgram(connection);
    const pda = getGlobalConfigPda();
    const account = await (program.account as any).globalConfig.fetch(pda);

    return {
      totalUsers: account.totalUsers,
      totalProtections: (account.totalProtections as BN).toNumber(),
      totalValueProtectedUsd:
        (account.totalValueProtected as BN).toNumber() /
        Math.pow(10, USDC_DECIMALS),
      feeBps: account.feeBps,
      isPaused: account.isPaused,
    };
  } catch (err: any) {
    // Account not found = program not yet initialized; not an error in dev
    if (err?.message?.includes("Account does not exist")) return null;
    console.error("[anchorClient] fetchGlobalConfig error:", err);
    return null;
  }
}

/**
 * Fetch the UserProtectionConfig for a specific (owner, obligation) pair.
 * Returns null if the account does not exist (no protection registered).
 */
export async function fetchUserProtectionConfig(
  connection: Connection,
  owner: PublicKey,
  obligationPubkey: PublicKey
): Promise<ProtectionConfig | null> {
  try {
    const program = getReadonlyProgram(connection);
    const pda = getProtectionConfigPda(owner, obligationPubkey);
    const account = await (program.account as any).userProtectionConfig.fetch(pda);
    return decodeProtectionConfig(account);
  } catch (err: any) {
    if (err?.message?.includes("Account does not exist")) return null;
    console.error("[anchorClient] fetchUserProtectionConfig error:", err);
    return null;
  }
}

/**
 * Fetch all UserProtectionConfig accounts owned by `owner`.
 * Applies a memcmp filter at offset 8 (after discriminator) matching the
 * owner pubkey — efficient even with many global accounts.
 */
export async function fetchAllUserProtectionConfigs(
  connection: Connection,
  owner: PublicKey
): Promise<ProtectionConfig[]> {
  try {
    const program = getReadonlyProgram(connection);
    const accounts = await (program.account as any).userProtectionConfig.all([
      { memcmp: { offset: 8, bytes: owner.toBase58() } },
    ]);
    return accounts
      .map(({ account }: { account: any }) => decodeProtectionConfig(account))
      .filter((c: ProtectionConfig | null): c is ProtectionConfig => c !== null);
  } catch (err) {
    console.error("[anchorClient] fetchAllUserProtectionConfigs error:", err);
    return [];
  }
}

/**
 * Fetch the most recent ProtectionEvent accounts globally (all users).
 * Sorted newest-first. Used by the activity feed.
 *
 * `txSignature` is set to the PDA pubkey — use it to build a Solana Explorer
 * account link (explorer.solana.com/address/<pdaPubkey>) which shows the full
 * transaction history for that account.
 */
export async function fetchProtectionEvents(
  connection: Connection,
  limit = 50
): Promise<ProtectionEvent[]> {
  try {
    const program = getReadonlyProgram(connection);
    const raw = await (program.account as any).protectionEvent.all([]);

    return raw
      .sort(
        (
          a: { account: any },
          b: { account: any }
        ) =>
          (b.account.timestamp as BN).toNumber() -
          (a.account.timestamp as BN).toNumber()
      )
      .slice(0, limit)
      .map(({ publicKey, account }: { publicKey: PublicKey; account: any }) => {
        const pdaPubkey = publicKey.toBase58();
        const userPubkey: string = account.user?.toBase58() ?? "";
        const amountProtectedUsd =
          (account.amountProtected as BN).toNumber() /
          Math.pow(10, USDC_DECIMALS);
        const dflowSavingsUsd =
          amountProtectedUsd * (account.dflowSavingsBps / 10_000);

        return {
          id: pdaPubkey,
          userShort:
            userPubkey.slice(0, 4) + "..." + userPubkey.slice(-4),
          obligationPubkey: account.obligation?.toBase58() ?? "",
          healthBefore:
            (account.healthBefore as BN).toNumber() / HEALTH_SCALE,
          healthAfter:
            (account.healthAfter as BN).toNumber() / HEALTH_SCALE,
          amountProtectedUsd,
          dflowSavingsUsd,
          // timestamp on-chain is i64 Unix seconds → JS ms
          timestamp: (account.timestamp as BN).toNumber() * 1_000,
          pdaPubkey,
        } satisfies ProtectionEvent;
      });
  } catch (err) {
    console.error("[anchorClient] fetchProtectionEvents error:", err);
    return [];
  }
}

// ─── Write functions ──────────────────────────────────────────────────────────

/**
 * Register a new UserProtectionConfig for `obligationPubkey`.
 * The `obligationPubkey` must be a live Kamino obligation owned by the signer.
 * Returns the confirmed transaction signature.
 */
export async function registerProtection(
  connection: Connection,
  wallet: AnchorWallet,
  obligationPubkey: PublicKey,
  healthThreshold: number,
  mode: ProtectionMode,
  repayPct: number,
  notificationOnly: boolean
): Promise<string> {
  const program = getProgram(connection, wallet);
  const owner = wallet.publicKey;

  const globalConfigPda = getGlobalConfigPda();
  const protectionConfigPda = getProtectionConfigPda(owner, obligationPubkey);
  const thresholdScaled = new BN(Math.round(healthThreshold * HEALTH_SCALE));
  const modeVariant = encodeModeVariant(mode);

  const sig = await (program.methods as any)
    .registerProtection(
      obligationPubkey,   // kamino_obligation argument (PublicKey)
      thresholdScaled,
      modeVariant,
      repayPct,
      notificationOnly
    )
    .accounts({
      globalConfig: globalConfigPda,
      protectionConfig: protectionConfigPda,
      owner,
      // kamino_obligation_account added by FIX-O2; its key must equal the
      // kamino_obligation arg and its owner must be the Kamino lending program.
      kaminoObligationAccount: obligationPubkey,
      systemProgram: SystemProgram.programId,
    })
    .rpc();

  return sig as string;
}

/**
 * Update an existing UserProtectionConfig in place (same PDA, new values).
 * Returns the confirmed transaction signature.
 */
export async function updateProtection(
  connection: Connection,
  wallet: AnchorWallet,
  obligationPubkey: PublicKey,
  healthThreshold: number,
  mode: ProtectionMode,
  repayPct: number,
  notificationOnly: boolean
): Promise<string> {
  const program = getProgram(connection, wallet);
  const owner = wallet.publicKey;

  const globalConfigPda = getGlobalConfigPda();
  const protectionConfigPda = getProtectionConfigPda(owner, obligationPubkey);
  const thresholdScaled = new BN(Math.round(healthThreshold * HEALTH_SCALE));
  const modeVariant = encodeModeVariant(mode);

  const sig = await (program.methods as any)
    .updateProtection(thresholdScaled, modeVariant, repayPct, notificationOnly)
    .accounts({
      globalConfig: globalConfigPda,
      protectionConfig: protectionConfigPda,
      owner,
    })
    .rpc();

  return sig as string;
}

/**
 * Set UserProtectionConfig.is_active = false.
 * The keeper will drop this obligation from its monitor set on its next reload.
 * Returns the confirmed transaction signature.
 */
export async function deactivateProtection(
  connection: Connection,
  wallet: AnchorWallet,
  obligationPubkey: PublicKey
): Promise<string> {
  const program = getProgram(connection, wallet);
  const owner = wallet.publicKey;

  const globalConfigPda = getGlobalConfigPda();
  const protectionConfigPda = getProtectionConfigPda(owner, obligationPubkey);

  const sig = await (program.methods as any)
    .deactivateProtection()
    .accounts({
      globalConfig: globalConfigPda,
      protectionConfig: protectionConfigPda,
      owner,
    })
    .rpc();

  return sig as string;
}

// ─── Internal helpers ─────────────────────────────────────────────────────────

/** Decode a raw Anchor-deserialized UserProtectionConfig account. */
function decodeProtectionConfig(account: any): ProtectionConfig | null {
  try {
    const mode: ProtectionMode =
      "notifyOnly" in account.protectionMode ? "notify" : "partial_repay";

    return {
      obligationPubkey: (account.kaminoObligation as PublicKey).toBase58(),
      healthThreshold: (account.healthThreshold as BN).toNumber() / HEALTH_SCALE,
      mode,
      repayPct: account.repayPct as number,
      notificationOnly: account.notificationOnly as boolean,
      isActive: account.isActive as boolean,
      lastTriggered: (account.lastTriggered as BN).toNumber() * 1_000, // s → ms
      triggerCount: account.triggerCount as number,
    };
  } catch (err) {
    console.error("[anchorClient] decodeProtectionConfig error:", err);
    return null;
  }
}

/** Convert the UI mode string to the Anchor enum variant object. */
function encodeModeVariant(mode: ProtectionMode): object {
  return mode === "notify" ? { notifyOnly: {} } : { partialRepay: {} };
}

/**
 * Map an Anchor error code from a failed `.rpc()` call to a human-readable
 * message for display in the ProtectionModal.
 */
export function anchorErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (msg.includes("ThresholdOutOfRange"))
      return "Health threshold must be between 1.1x and 2.0x.";
    if (msg.includes("RepayPctOutOfRange"))
      return "Repay percentage must be between 1% and 50%.";
    if (msg.includes("ProtectionAlreadyActive"))
      return "Protection is already active for this position.";
    if (msg.includes("ProtectionNotActive"))
      return "No active protection found for this position.";
    if (msg.includes("ProtocolPaused"))
      return "Aegis Protocol is temporarily paused.";
    if (msg.includes("InvalidObligation"))
      return "This account is not a valid Kamino obligation.";
    if (msg.includes("User rejected"))
      return "Transaction cancelled.";
    return msg.length > 120 ? msg.slice(0, 120) + "…" : msg;
  }
  return "Unknown error. Check your wallet and try again.";
}
