# Deployment — Vercel Production Checklist

Production target: **Vercel** (Next.js 14 App Router, Node 20.x runtime).

The frontend at `packages/frontend/` is a self-contained Next.js project; deploy that directory as the project root in Vercel.

---

## 1. Pre-flight code audit

| Concern | Status | Notes |
|---|---|---|
| `klend-sdk` server-only | ✅ | `next.config.js` lists it under `experimental.serverComponentsExternalPackages` |
| `pino-pretty` Webpack warning | ✅ | externalised in `next.config.js` |
| `@solana/kit` v2 RPC vs v1 Connection | ✅ | server routes use both correctly; client never imports either Kamino package |
| `EXECUTOR_SECRET_KEY` on client? | ✅ | only consumed by `/api/execute/route.ts` (server-only by Next.js convention — no `NEXT_PUBLIC_` prefix) |
| `simulateTransaction` blockhash race | ✅ | `replaceRecentBlockhash: true` flag set |
| Aegis program PDA seed race | ✅ | client-supplied `event_id` u64 (was `Clock::get()?.slot` — fixed) |
| `target: es5` BigInt literals | ✅ | all use `BigInt(...)` constructors, never `123n` literals |
| Large bundle from klend-sdk leak | ✅ | grep `src/lib`, `src/components`, `src/store`, `src/app` (excluding `app/api`) for `klend-sdk` → only `src/lib/kamino.ts` (types-only file, no runtime import) |

Run before push:

```bash
cd packages/frontend
npx tsc --noEmit         # must exit 0
npm run build            # must complete without errors
```

---

## 2. Vercel project setup

1. Sign in at https://vercel.com → **Add New Project**.
2. Import the GitHub repo.
3. **Root Directory:** `packages/frontend`. (Critical — without this Vercel will try to build the monorepo root and fail on the Anchor crate.)
4. **Framework Preset:** Next.js (auto-detected).
5. **Build Command:** leave default (`npm run build`).
6. **Install Command:** `npm install --legacy-peer-deps` (Solana wallet adapter peer-dep mismatches require this).
7. **Output Directory:** `.next` (default).
8. **Node Version:** 20.x (set in **Project Settings → General → Node.js Version**).

---

## 3. Environment variables

Set the following under **Project Settings → Environment Variables**. All apply to **Production**, **Preview**, and **Development** unless noted.

| Name | Type | Value source | Required |
|---|---|---|---|
| `NEXT_PUBLIC_QUICKNODE_RPC_ENDPOINT` | Plain | Helius mainnet URL — `https://mainnet.helius-rpc.com/?api-key=…` | **Yes** |
| `NEXT_PUBLIC_SIMULATION_WALLET` | Plain | Wallet pubkey with vanilla Kamino obligation. Discovered via `/api/find-demo-wallet` locally. | **Yes** |
| `NEXT_PUBLIC_SIMULATION_MODE` | Plain | `false` (or `true` to land users in demo mode by default) | optional |
| `NEXT_PUBLIC_DEVNET_RPC_ENDPOINT` | Plain | Helius devnet URL — `https://devnet.helius-rpc.com/?api-key=…`. Falls back to `clusterApiUrl("devnet")` if unset. | optional but recommended |
| `EXECUTOR_SECRET_KEY` | **Sensitive** | JSON array string of the funded devnet keypair. **Do NOT** prefix with `NEXT_PUBLIC_` — must stay server-only. | **Yes** |

**Sensitive variable:** mark `EXECUTOR_SECRET_KEY` as **Sensitive** in Vercel so it isn't shown in the dashboard or logs after creation.

**Devnet faucet for the executor:** generate one keypair, fund once at https://faucet.solana.com (devnet), paste the secret-key JSON array into `EXECUTOR_SECRET_KEY`. Each `/api/execute` call costs ~5 000 lamports; 1 SOL ≈ 200 000 demo runs.

---

## 4. Build configuration

`packages/frontend/next.config.js` already has:

```js
{
  reactStrictMode: true,
  experimental: {
    serverComponentsExternalPackages: ["@kamino-finance/klend-sdk"],
  },
  webpack: (config) => {
    config.externals = config.externals || [];
    config.externals.push("pino-pretty");
    return config;
  },
}
```

No further build configuration required.

---

## 5. RPC + cost considerations

- The Helius free tier handles `KaminoMarket.load` (parallel reserve fetches) reliably — verified in this build.
- `/api/positions` and `/api/demo-positions` cache the loaded market per server process; cold deploys take ~3–5 s on first request, sub-second after.
- `/api/simulate` does **not** persist the market — uses the same cache and a fresh blockhash per call.
- `/api/execute` posts a real devnet transaction; cost ~5 000 lamports per call. Budget the executor wallet accordingly.

---

## 6. Domain + analytics

1. **Project Settings → Domains** — add custom domain or accept the Vercel-assigned `*.vercel.app` URL.
2. Disable Vercel Analytics if your hackathon submission requires the URL to stay anonymous.
3. Set the production URL on the Superteam Earn submission form.

---

## 7. Post-deploy smoke test

In Production browser tab:

| Step | Expected |
|---|---|
| `/` | Landing page renders, gauge animates. |
| `/dashboard` | Cards populate within 5 s. Real numbers, real obligation pubkeys. |
| Click **Preview Protection** | 2–6 s wait → status `Success`, `unitsConsumed` ≥ 150, real cluster log lines. |
| Click **Inspect Transaction →** | Drawer opens with raw `Program ComputeBudget…` logs. |
| Click **Execute Protection (Devnet)** | 5–15 s wait → green panel with real signature + Explorer link. |
| Click **View on Explorer →** | Devnet transaction page loads, shows program `6Midxfh…` invoked, log lines `=== AEGIS PROTECTION EVENT (devnet demo) ===`. |
| Reload page | Protection History timeline persists; protection configs persist. |
| Mobile (DevTools mobile view) | Cards stack to single column, summary grid collapses to 2-up; no horizontal scroll. |

---

## 8. Rollback / re-deploy

The Aegis program is **upgrade-authority-locked** to whatever CLI keypair signed the original deploy (`6u9JT1BX…`). To re-deploy after Rust changes:

```bash
cd aegis_protocol
cargo build-sbf
solana program deploy \
  target/deploy/aegis_protocol.so \
  --program-id target/deploy/aegis_protocol-keypair.json \
  --url devnet
```

The program ID stays `6Midxfh…`; upgrade transaction is recorded on chain. If the IDL shape (account list, instruction args) changes, also update `packages/frontend/src/lib/idl/aegis_protocol.json` and redeploy the frontend.

---

## 9. Risk register

| Risk | Mitigation |
|---|---|
| Helius free tier rate-limits | Pre-warm `KaminoMarket.load` on first deploy; consider paid tier if traffic spikes |
| Devnet faucet unavailable | `EXECUTOR_SECRET_KEY` already configured — bypasses faucet entirely |
| Executor wallet drained | Top up at faucet.solana.com — pubkey is logged in `/api/execute` startup |
| Kamino main-market address change | Documented in `src/lib/constants.ts`; new address recoverable via `/api/markets` |
| klend-sdk major version bump | `obligationToPosition` already defends against `Map` vs array shape changes |
