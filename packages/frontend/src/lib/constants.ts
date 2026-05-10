import { PublicKey } from "@solana/web3.js";

// ─── RPC ──────────────────────────────────────────────────────────────────────

export const QUICKNODE_RPC_ENDPOINT =
  process.env.NEXT_PUBLIC_QUICKNODE_RPC_ENDPOINT ??
  "https://api.mainnet-beta.solana.com"; // fallback for local dev only

// ─── Program addresses ────────────────────────────────────────────────────────

export const AEGIS_PROGRAM_ID = new PublicKey(
  "6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y"
);

/** Kamino Lending Program — used to validate obligation ownership on-chain */
export const KLEND_PROGRAM_ID = new PublicKey(
  "KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD"
);

/**
 * Primary Kamino main market on Solana Mainnet.
 * Verified via /api/markets discovery: this is the LendingMarket with the
 * most reserves (55) owned by KLend2g3cP87fffoy8q1mQqGKjrxjC8boSyAYavgmjD.
 */
export const KAMINO_MAIN_MARKET = new PublicKey(
  "7u3HeHxYDLhnCoErrtycNokbQYbWGzLs6JSDqGAv5PfF"
);

/** USDC SPL mint */
export const USDC_MINT = new PublicKey(
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
);

// ─── On-chain encoding constants ──────────────────────────────────────────────

/**
 * All health ratios are stored on-chain multiplied by HEALTH_SCALE.
 * e.g. 1.4x health ratio → 14000 stored value.
 * Valid on-chain range: 11000 – 20000 (1.1x – 2.0x).
 */
export const HEALTH_SCALE = 10_000;

export const HEALTH_THRESHOLD_MIN = 1.1;
export const HEALTH_THRESHOLD_MAX = 2.0;
export const REPAY_PCT_MIN = 1;
export const REPAY_PCT_MAX = 50;

/** USDC has 6 decimal places */
export const USDC_DECIMALS = 6;

// ─── ProtectionEvent account discriminator ────────────────────────────────────
// Used by onProgramAccountChange filters to watch only ProtectionEvent accounts.
// Source: aegis_protocol IDL "accounts[2].discriminator"

export const PROTECTION_EVENT_DISCRIMINATOR = Buffer.from([
  54, 208, 166, 44, 14, 75, 62, 211,
]);

// ─── Polling / subscription ───────────────────────────────────────────────────

/** React Query refetch interval for position health */
export const REFRESH_INTERVAL_MS = 3_000;

/** React Query refetch interval for global stats / activity feed */
export const ACTIVITY_REFRESH_INTERVAL_MS = 10_000;

// ─── Simulation mode ──────────────────────────────────────────────────────────

/**
 * When true the dashboard fetches real Kamino positions from SIMULATION_WALLET
 * and runs a local health-degradation engine instead of sending transactions.
 * Set NEXT_PUBLIC_SIMULATION_MODE=true in .env.local to enable.
 * Can also be toggled at runtime via the store (useAegisStore.simulationMode).
 */
export const SIMULATION_MODE_DEFAULT =
  process.env.NEXT_PUBLIC_SIMULATION_MODE === "true";

/**
 * Hardcoded public wallet whose Kamino positions are used as simulation data.
 * Override with NEXT_PUBLIC_SIMULATION_WALLET= in .env.local.
 * Must be a real mainnet address that has at least one active Kamino obligation.
 */
export const SIMULATION_WALLET = new PublicKey(
  process.env.NEXT_PUBLIC_SIMULATION_WALLET ??
  "4FSCoLHMMSSfBqM9pC1ckHTGhDABHtH2CEfYdJnJtLJb"
);

/** How often the simulation engine ticks (ms). */
export const SIM_TICK_MS = 800;

/** Health ratio subtracted from each position on every tick. */
export const SIM_HEALTH_DROP_PER_TICK = 0.004;

/** Threshold used for positions that have no registered ProtectionConfig. */
export const SIM_DEFAULT_THRESHOLD = 1.35;

/** Repay percentage used when no ProtectionConfig is registered (1–50). */
export const SIM_DEFAULT_REPAY_PCT = 20;
