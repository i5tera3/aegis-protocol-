# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**Aegis Protocol** is real-time liquidation protection infrastructure for Kamino Finance on Solana Mainnet. It monitors lending/borrowing positions 24/7 via Quicknode Streams, detects health ratio deterioration before liquidation, and executes MEV-protected atomic protective transactions or delivers one-tap Solflare push notifications.

---

## Repository Layout

```
/aegis_protocol/          Anchor/Rust on-chain program
  programs/aegis_protocol/src/
    lib.rs                Program entrypoint — all 7 instructions
    state.rs              3 PDA account structs
    errors.rs             AegisError enum
    instructions/         One file per instruction
  tests/aegis_protocol.ts Anchor integration tests (mocha)
  target/idl/             Generated IDL (also copied to frontend)

/packages/frontend/       Next.js 14 (App Router) dApp
  src/
    app/                  Pages + API routes
    components/           HealthGauge, PositionCard, ProtectionModal, ActivityFeed, Navbar
    lib/                  anchorClient, kamino, dflow, quicknode, solflare, constants
    store/                Zustand store (useAegisStore)
    types/                Shared TypeScript types

/packages/keeper/         Node.js 20 keeper service (Railway.app)
  src/
    index.ts              Entry point
    AegisKeeper.ts        Core monitoring + execution engine
    dflow.ts              DFlow swap integration
    kamino.ts             Kamino SDK helpers
    config.ts             Env-var config with validation
    webhookServer.ts      Express server for internal price/obligation webhooks
```

---

## Commands

### Solana Program (Anchor/Rust)
```bash
cd aegis_protocol
cargo build-sbf                          # Compile (works without solana-test-validator)
anchor test                              # Run TS integration tests against localnet
anchor deploy --provider.cluster devnet  # Deploy to devnet
```

### Frontend
```bash
cd packages/frontend
npm install
npm run dev          # Dev server (localhost:3000)
npm run build        # Production build
npm run type-check   # tsc --noEmit
```

### Keeper
```bash
cd packages/keeper
npm install
npm run dev          # Run with ts-node (requires .env)
npm run build        # Compile to dist/
npm start            # Run compiled output
```

### Root shortcuts
```bash
npm run install:all        # Install all workspaces
npm run program:test       # Run Anchor tests
npm run frontend:dev       # Start Next.js
npm run keeper:dev         # Start keeper
```

---

## Architecture

### System Flow
```
Quicknode Streams (price/obligation webhooks)
  → POST /api/webhooks/price|obligation  (Vercel Edge — forwards via QStash)
      → keeper /internal/price|obligation  (Railway.app)
          → AegisKeeper.checkAndProtect()
              → DFlow quote + swap tx
              → Kamino repay CPI (in swap tx)
              → Aegis record_protection_event (on-chain)
```

### On-Chain PDAs

| Account | Seeds | Purpose |
|---|---|---|
| `GlobalConfig` | `[b"global"]` | Keeper pubkey, fee config, cumulative stats, pause flag |
| `UserProtectionConfig` | `[b"protection", owner, obligation]` | Per-user threshold/mode/repay_pct. One per (owner, obligation) pair. |
| `ProtectionEvent` | `[b"event", owner, slot_bytes]` | Immutable log per execution. Slot in seeds prevents replay. |

### Health Ratio Encoding
All on-chain values are scaled by `1e4` (e.g. `14000 = 1.4x`). Bounds enforced: `11000–20000`. See `HEALTH_SCALE` in `packages/frontend/src/lib/constants.ts`.

### The Atomic Protection Transaction
The keeper builds a single transaction containing:
1. **DFlow swap instruction** — collateral → USDC (MEV-protected)
2. **Kamino `repay_obligation_liquidity` CPI** — reduces borrow, raises health
3. **Aegis `record_protection_event`** — creates `ProtectionEvent` PDA on-chain

All three are atomic. If any fails the transaction rolls back.

### Keeper Deduplication
`AegisKeeper.pendingProtections: Set<string>` — checked before and cleared in `finally` after every execution. `activeExecutions` counter enforces `MAX_CONCURRENT_EXECUTIONS`.

---

## Critical Invariants

- **Non-custodial**: The program never holds tokens. It is a registry + event log only. Never add token accounts owned by the program.
- **DFlow is the only swap path**: No silent Jupiter fallback. If DFlow fails, protection throws — this is intentional.
- **Keeper authorization**: `GlobalConfig.keeper` is the only pubkey that can call `record_protection_event`. This is enforced on-chain via a `constraint` in the Anchor accounts struct.
- **Notify mode**: When `notification_only = true`, the keeper builds the tx, encodes it as a `solflare://ul/v1/tx?transaction=<base64>` Blink URL, and sends a Solflare push notification. No on-chain state changes until the user signs.

---

## Key Files

| File | Purpose |
|---|---|
| `aegis_protocol/programs/aegis_protocol/src/lib.rs` | All instruction entrypoints |
| `aegis_protocol/programs/aegis_protocol/src/instructions/record_protection_event.rs` | Keeper-only instruction; creates `ProtectionEvent` PDA |
| `packages/keeper/src/AegisKeeper.ts` | Main keeper loop — `checkAndProtect`, `executeProtection`, `sendBlinkNotification` |
| `packages/frontend/src/components/HealthGauge.tsx` | Animated SVG arc gauge; hero visual |
| `packages/frontend/src/lib/anchorClient.ts` | PDA derivation, tx builders, account fetchers |
| `packages/frontend/src/store/useAegisStore.ts` | Zustand store; central state for wallet, positions, configs, events |

---

## Partner Integrations

| Partner | Where used | Notes |
|---|---|---|
| **Kamino** (`@kamino-finance/klend-sdk`) | `packages/frontend/src/lib/kamino.ts`, `packages/keeper/src/kamino.ts` | Reads `ObligationState`; keeper issues `repay_obligation_liquidity` CPI |
| **Quicknode** | RPC in all three packages; Streams webhooks → `/api/webhooks/*` | Premium RPC required for sub-50ms reads; Streams for <1s price detection |
| **DFlow** | `packages/frontend/src/lib/dflow.ts`, `packages/keeper/src/dflow.ts` | Only swap path; `savingsBps` recorded per event |
| **Solflare** | `packages/frontend/src/lib/solflare.ts`, `packages/keeper/src/AegisKeeper.ts` | Wallet adapter; Blink deep-links; push notifications |

---

## Environment Variables

Copy `.env.example` to `.env` in each package directory. Required vars:

```
QUICKNODE_RPC_ENDPOINT      # keeper + frontend
KEEPER_KEYPAIR              # keeper only — JSON array or base58
DFLOW_API_KEY               # keeper + frontend (NEXT_PUBLIC_ prefix for frontend)
AEGIS_PROGRAM_ID            # all packages
SOLFLARE_API_KEY            # keeper only (for push notifications)
```

See `.env.example` for the full list.
