# Aegis Protocol

**Portfolio risk monitoring and liquidation-protection system for Kamino borrowers on Solana.**

Frontier / Eitherway Hackathon submission · Track: **Kamino**

---

## Overview

Aegis is a portfolio dashboard and protection-config layer purpose-built for Kamino lending obligations. It reads real on-chain positions from the Kamino main market, computes per-position risk and recommended actions, lets users register protection configurations on a custom Anchor program, and provides a real `simulateTransaction` preview path plus a real on-chain devnet execution path — every artifact in the UI is verifiable against Solana mainnet or devnet.

## Problem

Kamino borrowers face liquidation when collateral prices fall and obligation health crosses a reserve-defined threshold. Today this requires:

- Manually monitoring `borrowUtilizationRate` across multiple positions
- Reacting fast enough to add collateral or repay debt before the keeper liquidates
- Doing this 24/7 across markets and assets you may not always be watching

Existing tooling is largely read-only: dashboards show health, but offer no execution path, no preview surface, and no portfolio-wide risk view.

## Solution

Aegis treats a borrower's set of Kamino obligations as a **portfolio**, not a list of unrelated accounts:

- **Real Kamino reads** — `KaminoMarket.load` against mainnet via klend-sdk, server-side only
- **Per-position recommendation engine** — computes the cheapest path back to a 1.5x health target (Add collateral / Partial repay / Repay debt / High-risk override)
- **Stress test** — `−5% / −10% / −20%` collateral-drop projections per position
- **Portfolio risk score** — debt-weighted 0–100 score, capital at risk, triggered debt total
- **Protection configurations** — Conservative / Balanced / Aggressive presets, threshold + repay-percentage stored on the Aegis Anchor program
- **Real preview** — every simulate run is a real `connection.simulateTransaction` against mainnet and returns real cluster logs and CU
- **Real execution** — every demo execution is a real signed `VersionedTransaction` on devnet, calling the deployed Aegis program

Nothing in the UI is a fabricated number. Every value comes from a real RPC response or a derived calculation over real `KaminoPosition` data.

## Features

- Solflare wallet connect via `@solana/wallet-adapter-react`
- Live Kamino positions for any wallet (or curated demo positions when a wallet has fewer than three obligations)
- Risk-ascending sort, filter tabs (`All` / `Protected` / `At Risk`)
- Per-position cards: health gauge, real LTV / liquidation LTV, risk badge (Critical / Warning / Safe / Alert), recommendation strip, stress-test panel, simulate panel, protection-history timeline
- Triggered-position monitoring: alert badge, pulsing red border, "Protection recommended now" banner, auto-expanding simulate panel, store-tracked `triggeredAt` timestamp
- Portfolio risk summary panel (risk score, capital at risk, triggered debt, action count)
- Bulk "Protect all at-risk" action (simulation mode)
- Preview Protection → real `simulateTransaction` → inspectable raw cluster logs
- Execute Protection (Devnet) → real signed transaction on the deployed Aegis program → Solana Explorer link
- Persistent per-position protection history (preview + execute entries with timestamps and signatures, localStorage-backed)

## Architecture

```
┌────────────────────────────────────────────────────────────────────────┐
│                         CLIENT (Next.js App Router)                    │
│  Solflare wallet adapter · Zustand store · React Query                 │
│  No klend-sdk import on the client                                     │
└────────────────────────────────────────────────────────────────────────┘
                                 │
                                 ▼
┌────────────────────────────────────────────────────────────────────────┐
│                      SERVER ROUTES (Next.js /api)                      │
│  /api/positions          KaminoMarket.load + getAllUserObligations     │
│  /api/demo-positions     curated obligations from Kamino main market   │
│  /api/simulate           builds VersionedTx → simulateTransaction      │
│  /api/execute            signs + sends real tx on devnet               │
│  /api/markets            klend market discovery (one-shot)             │
│  /api/sample-obligations debugging / discovery                         │
│  /api/find-demo-wallet   discovery of wallets w/ vanilla obligations   │
└────────────────────────────────────────────────────────────────────────┘
                                 │
                ┌────────────────┴───────────────┐
                ▼                                ▼
       ┌────────────────┐              ┌────────────────┐
       │  MAINNET RPC   │              │   DEVNET RPC   │
       │  (Helius)      │              │  (clusterApi)  │
       │                │              │                │
       │ Kamino reads   │              │ Aegis program  │
       │ simulateTx     │              │ sendTx         │
       └────────────────┘              └────────────────┘
                                                │
                                                ▼
                                       ┌────────────────┐
                                       │ Aegis Program  │
                                       │ (Anchor 0.31)  │
                                       │ deployed devnet│
                                       └────────────────┘
```

**Server-only isolation**: `@kamino-finance/klend-sdk` and `@solana/kit` are imported exclusively from `app/api/*` routes. `next.config.js` lists klend-sdk under `experimental.serverComponentsExternalPackages` so the client bundle never sees it.

**v2 RPC compatibility**: klend-sdk targets `@solana/kit` (v2 RPC, `rpc.x().send()` pattern). The simulate route keeps a v1 `Connection` only for `simulateTransaction` and `getLatestBlockhash`; everything else flows through `createSolanaRpc()`.

## How it works

**Read flow.**
Client requests `/api/positions?wallet=…`. The server loads the Kamino main market via `KaminoMarket.load` (cached per server process), calls `market.getAllUserObligations(addr)`, decodes each obligation through a defensive `obligationToPosition()` (handles both `Map` and array shapes returned by the SDK), and returns plain JSON `KaminoPosition[]`. The client renders cards.

**Preview flow.**
User clicks **Preview Protection** on a position. `POST /api/simulate` with `{ obligationPubkey }`. Server fetches the obligation, builds a real `VersionedTransaction` (currently a `ComputeBudget.setComputeUnitLimit` placeholder; the real DFlow + Kamino repay + Aegis record bundle is the next instruction-set swap). It calls `connection.simulateTransaction(tx, { sigVerify: false, replaceRecentBlockhash: true })` against mainnet RPC and returns `{ logs, unitsConsumed, err }`. The dashboard renders the actual cluster output.

**Execute flow.**
User clicks **Execute Protection (Devnet)**. `POST /api/execute` resolves a persistent payer keypair from `EXECUTOR_SECRET_KEY` (or, fallback, generates ephemeral + airdrops), verifies the Aegis program is deployed, derives an event PDA from `[b"demo-event", signer, event_id_le_bytes]`, builds the `demo_record_event` instruction with structured args, signs, sends, confirms. Returns the real signature, Explorer URL, and event PDA.

**Trigger detection.**
Pure derived state — every render the dashboard checks each position's `healthRatio` against its registered `protectionConfig.healthThreshold`. Entry-into-triggered records `Date.now()` to the store; recovery clears it. No backend cron, no client polling — it's a function of the data already on screen.

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 (App Router), React 18, TypeScript, Tailwind |
| State | Zustand (with `persist` middleware) + React Query |
| Wallet | `@solana/wallet-adapter-react` + `@solana/wallet-adapter-react-ui` (Solflare) |
| RPC v1 | `@solana/web3.js` (transaction construction + simulate/send) |
| RPC v2 | `@solana/kit` (Kamino SDK fetches) |
| Kamino | `@kamino-finance/klend-sdk` (server-only) |
| On-chain | Anchor 0.31, Rust |
| Hosting target | Vercel (frontend) + on-chain program on devnet |

## On-chain verification artifacts

All three artifacts below are independently verifiable on Solana Explorer.

| Artifact | Value |
|---|---|
| **Aegis program ID (devnet)** | [`6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y`](https://explorer.solana.com/address/6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y?cluster=devnet) |
| **Deploy transaction** | [`25myztYyM3pDjc6UDPJg8cyPhnRgsN4jVWRUHM5DRfTzfPH9EB6Y4DBFKXH5LgStB9vqTPBrpCqLBjqiNFjTmtmb`](https://explorer.solana.com/tx/25myztYyM3pDjc6UDPJg8cyPhnRgsN4jVWRUHM5DRfTzfPH9EB6Y4DBFKXH5LgStB9vqTPBrpCqLBjqiNFjTmtmb?cluster=devnet) |
| **Reference protection transaction** | [`4o25YXD3eJuf7ndPwNVYHRkFLAWdqJqNYgLnHfxA1zKc9EidUtPssJtyaSkeKeqQghDTVL5dHJaBJafffprib1bR`](https://explorer.solana.com/tx/4o25YXD3eJuf7ndPwNVYHRkFLAWdqJqNYgLnHfxA1zKc9EidUtPssJtyaSkeKeqQghDTVL5dHJaBJafffprib1bR?cluster=devnet) |

The reference transaction is a real call to the Aegis program's `demo_record_event` instruction, emitting structured logs and creating a `ProtectionEvent` PDA on devnet — generated end-to-end through the dashboard's **Execute Protection** flow.

## Demo flow

1. Open the live URL → landing page with animated health gauge.
2. Click **Launch App** → dashboard with real Kamino portfolio.
3. Inspect summary panels: **Portfolio Risk**, **Capital at Risk**, **Triggered Debt**, **Need Action**.
4. Pick a position with a Critical or Warning badge.
5. Click **Set Protection** → choose preset (Conservative / Balanced / Aggressive) → activate.
6. The card immediately flips to **Alert** with a pulsing red border ("Protection recommended now") and the SimulatePanel auto-expands.
7. Click **Preview Protection** → real `simulateTransaction` returns real logs + CU.
8. Click **Inspect Transaction →** to see raw cluster output.
9. Click **Execute Protection (Devnet)** → real signed transaction.
10. Click **View on Explorer →** to verify on chain.
11. The **Protection History** timeline below the card now shows both entries with timestamps, persisted across reloads.

## Local development

```bash
git clone <repo>
cd dApp
npm install --legacy-peer-deps
cd packages/frontend
cp .env.local.example .env.local   # see Environment Variables
npm run dev
```

### Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `NEXT_PUBLIC_QUICKNODE_RPC_ENDPOINT` | yes | Mainnet RPC. Helius / QuickNode / Triton — public mainnet-beta cannot load Kamino reserves. |
| `NEXT_PUBLIC_SIMULATION_WALLET` | yes | Hardcoded wallet pubkey used when no Solflare wallet is connected. Must have at least one vanilla Kamino obligation. |
| `EXECUTOR_SECRET_KEY` | recommended | JSON byte-array (output of `solana-keygen new -o key.json`) used to sign devnet `/api/execute` transactions. Without this the route falls back to the rate-limited public devnet faucet. |
| `NEXT_PUBLIC_DEVNET_RPC_ENDPOINT` | optional | Override `clusterApiUrl("devnet")` with a dedicated devnet RPC. |
| `NEXT_PUBLIC_SIMULATION_MODE` | optional | `"true"` to start in simulation mode by default. |

### Anchor program

```bash
cd aegis_protocol
cargo build-sbf
solana program deploy \
  target/deploy/aegis_protocol.so \
  --program-id target/deploy/aegis_protocol-keypair.json \
  --url devnet
```

The keypair already in `target/deploy/` matches the `declare_id!` in `lib.rs` (`6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y`). Re-deploys upgrade the existing program in place.

## Roadmap (architecture-ready, not in current build)

The following are deliberately scoped out of the current submission. The codebase is structured to absorb them with minimal surface change:

- **DFlow swap routing** for the protective transaction — `/api/simulate` and `/api/execute` already build a `VersionedTransaction` whose instruction array is the only thing that needs to change.
- **Quicknode Streams** webhook subscriptions for sub-second price detection.
- **Solflare push notifications** + Blink one-tap pre-built transaction flow for "Notify Only" mode.
- **Off-chain keeper service** running the production protection loop against mainnet — the `record_protection_event` instruction in the Aegis program is already gated to a `GlobalConfig.keeper` signer for this purpose.
- **Mainnet program deployment + initialization** — the program is mainnet-ready; current submission demonstrates the path on devnet.

## License

MIT
