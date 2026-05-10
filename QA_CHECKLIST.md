# Final Pre-Submission QA Checklist

Run this entire list against the **production Vercel URL**, not localhost. Mark each line as you verify.

---

## A. Build / type integrity

- [ ] `cd packages/frontend && npx tsc --noEmit` exits 0
- [ ] `npm run build` completes without errors or warnings tied to our code (Webpack `pino-pretty` warning suppressed via `next.config.js`)
- [ ] `next.config.js` still lists `@kamino-finance/klend-sdk` under `serverComponentsExternalPackages`
- [ ] `grep -r "klend-sdk\|@kamino-finance"` in `src/lib`, `src/components`, `src/store`, `src/app` (excluding `app/api`) shows comments only — no runtime imports
- [ ] All env vars listed in `DEPLOYMENT.md` set in Vercel for **Production**

## B. Landing page (`/`)

- [ ] Hero gauge animates without flicker
- [ ] Hero subhead reads the new portfolio-monitoring copy (no `MEV-Protected`, no `24/7`)
- [ ] Four feature cards show: Kamino Deep Integration · Liquidation Protection Configs · Real Transaction Preview · On-Chain Execution Proof
- [ ] **Live on Solana Mainnet** badge present
- [ ] Stats panel populates within 5 s; numbers are zero on devnet (honest — `GlobalConfig` not initialized on mainnet)
- [ ] **Launch App** routes to `/dashboard`
- [ ] **View Activity** routes to `/activity`

## C. Wallet connect

- [ ] **Connect Solflare** button opens the wallet-adapter modal
- [ ] Successfully connects with a Solflare extension or mobile in-app
- [ ] Pubkey displays as `XXXX…YYYY` shorthand in navbar
- [ ] **Disconnect** clears the address and returns to the connect prompt on `/dashboard`
- [ ] In-app browser detector (`SolflareAppDetector.tsx`) does not throw on plain desktop Chrome

## D. Demo mode (no wallet)

- [ ] **Try Demo Mode** button on disconnected dashboard works
- [ ] Banner reads `SIMULATION MODE — real Kamino data · no transactions sent`
- [ ] Demo wallet pubkey shown in subheader (matches `NEXT_PUBLIC_SIMULATION_WALLET`)
- [ ] **Exit** button on banner returns to disconnected state
- [ ] Toggle between connected and demo modes does not crash

## E. Positions

- [ ] At least one user position renders when the demo wallet is set correctly
- [ ] When user has < 3 positions, demo positions appear, each badged `DEMO`
- [ ] Position cards sorted by health ascending (lowest first)
- [ ] Each card shows real symbols (e.g. `bSOL / mSOL`)
- [ ] Real `currentLtv` and `liqThreshold` displayed, percentages match `app.kamino.finance`
- [ ] Risk badge (`Critical / Warning / Safe / Alert`) reflects health correctly
- [ ] Recommendation strip shows the new copy: "Repay ~$X to restore health to 1.50x" or "Add ~$X collateral to restore health to 1.50x"
- [ ] **Stress test** −5/−10/−20 buttons toggle. Projected health updates. `Would liquidate` shows when projection < 1.0

## F. Filter tabs + summary

- [ ] **All / Protected / At Risk** tabs filter the grid
- [ ] Counts on tab labels match grid contents
- [ ] **Portfolio Risk** panel renders score, capital at risk, triggered debt, action count
- [ ] Risk score progress bar colour-codes correctly (green / amber / red)
- [ ] Summary cards (Total Collateral, Total Borrowed, Avg Health, At Risk, Triggered, Protected) all show non-NaN values
- [ ] Numbers do **not** change when toggling filter tabs (filter affects display, not totals)

## G. Protection config flow

- [ ] **Set Protection** opens the modal
- [ ] Three preset buttons (Conservative / Balanced / Aggressive) prefill threshold + repay %
- [ ] Active preset highlights green when current values match
- [ ] Sliders work; threshold/repay sliders write to local state
- [ ] **Activate [SIM]** writes a `ProtectionConfig` to local store (visible immediately in card badge)
- [ ] Position flips to **Protected** badge if threshold ≤ current health
- [ ] Position flips to **Alert** with red pulse if threshold > current health
- [ ] **Modify Protection** opens the modal pre-filled with existing values
- [ ] **Remove** + **Confirm Remove** clears the config and badge

## H. Triggered / monitoring UX

- [ ] Setting a threshold above current health: card border begins pulsing within 1 frame
- [ ] Banner `Protection recommended now · triggered Xs ago` appears at top of card
- [ ] Triggered timestamp ticks: `0s ago` → `5s ago` → `1m ago`
- [ ] Triggered count in summary increments
- [ ] SimulatePanel auto-expands once on first trigger; closing it manually does not re-open

## I. Simulate (`/api/simulate`)

- [ ] Click **Preview Protection** → spinner → result within ~6 s
- [ ] Status reads `Success`
- [ ] `unitsConsumed` ≥ 150
- [ ] `logs (first 3 of N)` shows `Program ComputeBudget111111111111111111111111111111 invoke [1]` + `success`
- [ ] **Inspect Transaction →** drawer opens with full obligation, payer, CU, raw logs
- [ ] **Executed via simulateTransaction on Solana mainnet RPC** proof line present
- [ ] Failure case (use a malformed obligation pubkey) returns `400` with readable error in red

## J. Execute (`/api/execute`)

- [ ] **Execute Protection (Devnet)** appears only after a successful preview
- [ ] Click → spinner → success panel within ~12 s
- [ ] **Program** field shows `6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y`
- [ ] **signature** is a real 88-character base58 string
- [ ] **event PDA** is non-empty
- [ ] **signer** matches the executor pubkey
- [ ] **Aegis program invoked · Solana devnet · real transaction** proof line present
- [ ] **View on Explorer →** opens devnet Explorer to a real, finalised transaction
- [ ] Explorer page shows program logs `=== AEGIS PROTECTION EVENT (devnet demo) ===`

## K. Protection history timeline

- [ ] Below each card, **Protection History (n)** button shows correct count
- [ ] Click expands the timeline
- [ ] Preview entries: `Xs ago · PREVIEW · OK · 150 CU`
- [ ] Execute entries: `Xs ago · EXECUTE · OK · 4j4q…eS2X · Explorer →`
- [ ] Failure entries show red `FAIL` + error text
- [ ] **Clear history** button removes only that position's entries

## L. Refresh / persistence

- [ ] Reload `/dashboard` (Ctrl+Shift+R) → protection configs persist
- [ ] Protection history persists
- [ ] Triggered timestamp may reset (this is intentional — ephemeral)
- [ ] Live RPC data re-fetches and matches previous values (within tolerance)

## M. Empty states

- [ ] Wallet with zero Kamino obligations → demo positions still render (augment kicks in below 3)
- [ ] Filter to **At Risk** when nothing is at risk → "No positions match the At Risk filter" + reset button
- [ ] Filter to **Protected** when nothing is protected → same
- [ ] `/activity` with zero on-chain events → "No protection events recorded yet on the connected cluster" (the new honest copy)

## N. API failure states

- [ ] Disable network → preview shows red error inline, does not crash UI
- [ ] Send malformed body to `/api/simulate` → 400 with JSON `{ error }`
- [ ] Send malformed body to `/api/execute` → 400 with JSON `{ error }`
- [ ] Stop the executor (drain the wallet) → execute returns clear "balance is X lamports" error
- [ ] No silent failures: every error path either renders inline copy or logs to console

## O. Mobile responsiveness

- [ ] iPhone 13 viewport (390×844) — cards stack to single column
- [ ] Summary grid collapses to 2-up
- [ ] Filter tab row wraps; bulk button drops to second line
- [ ] No horizontal scroll on any screen
- [ ] **Inspect Transaction** drawer is scrollable on small screens
- [ ] Solflare in-app browser opens the live URL and renders identically

## P. Honesty audit

- [ ] No occurrence of `MEV-Protected` outside `aegis_protocol/` Rust comments
- [ ] No occurrence of `DFlow` in any user-visible string in `src/app`, `src/components`
- [ ] No occurrence of `Quicknode Streams` in user-visible copy
- [ ] No occurrence of `Solflare push` / `Solflare notification` / `Blink` in user-visible copy
- [ ] No occurrence of `24/7 keeper` / `keeper service` in user-visible copy
- [ ] All "roadmap" features clearly labelled as such in the README

## Q. Submission package

- [ ] `README.md` present at repo root with all four sections + three on-chain artifacts
- [ ] `DEPLOYMENT.md` present
- [ ] `DEMO_SCRIPT.md` present
- [ ] `QA_CHECKLIST.md` present (this file)
- [ ] Demo video recorded, ≤ 3 min, follows `DEMO_SCRIPT.md` flow
- [ ] Demo video uploaded somewhere stable (Loom / YouTube unlisted / Drive)
- [ ] Live URL works in incognito (no localStorage / extension dependency)
- [ ] GitHub repo public, `README.md` is the first thing visible
- [ ] Superteam Earn submission filled out:
  - [ ] Track: **Kamino**
  - [ ] Live URL
  - [ ] Demo video URL
  - [ ] GitHub URL
  - [ ] Reference transaction hash in description

---

## Final cross-check command

Run this before the final commit and re-verify the audit:

```bash
cd packages/frontend/src
grep -rE "DFlow|MEV-Protected|Quicknode Stream|Solflare.*[Nn]otif|Solflare.*[Pp]ush|24/7 keeper|sub-second" \
  --include="*.tsx" --include="*.ts" \
  | grep -vE "^[^:]+:[0-9]+:\s*//" \
  | grep -vE "^[^:]+:[0-9]+:\s*\*"
```

Expected output: **empty**. Any hit must be reviewed and either removed or annotated as a code comment.
