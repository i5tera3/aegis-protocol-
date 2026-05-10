# Demo Video Script — 2 to 3 minutes

Recording target length: **2:30**.

Tone: confident, technical, restrained. Every claim is backed by something visible on screen.

---

## Pre-recording checklist

- Browser at 1440×900, dark mode, full-screen.
- Solana Explorer open in a second tab (devnet network selected).
- `npm run dev` running locally OR live Vercel URL ready.
- DevTools closed.
- `Aegis program · 6Midxfh…` already deployed on devnet (verify with `solana program show 6Midxfh… --url devnet`).
- Executor wallet funded: ≥ 0.5 SOL on devnet.
- Demo wallet has at least one vanilla Kamino obligation.

---

## 0:00 — 0:20  Problem (20 s)

**Visual:** landing page, animated gauge.
**Voice:** *"Kamino borrowers face liquidation when collateral prices drop and their position health crosses a reserve threshold. Existing tools show you the number; they don't help you act on it. Aegis is portfolio risk monitoring and liquidation protection, purpose-built for Kamino."*

Cursor hovers the four feature cards but does not click.

---

## 0:20 — 0:45  Dashboard overview (25 s)

**Action:** click **Launch App**.
**Visual:** dashboard loads. Real positions, real numbers.
**Voice:** *"This is real data. Every position card here is fetched from the Kamino main market on Solana mainnet through the klend-sdk, server-side. The portfolio risk panel shows a debt-weighted risk score, capital at risk, currently triggered debt, and the number of positions needing action."*

Cursor traces the four metrics in the **Portfolio Risk** panel. Then hovers the **At Risk** count card.

---

## 0:45 — 1:00  Portfolio sorting + filtering (15 s)

**Action:** click the **At Risk** filter tab.
**Visual:** grid filters down. Then click **All** to restore.
**Voice:** *"Positions sort by health ascending — the riskiest is on top. Tabs filter by All, Protected, or At Risk. Each card shows real LTV, the liquidation LTV from the reserve, and a recommendation strip telling you the cheapest path back to a 1.5x health target."*

Hover the recommendation strip on the riskiest card.

---

## 1:00 — 1:15  Triggered alert flow (15 s)

**Action:** click **Set Protection** on the riskiest card. Set threshold above current health (e.g. card is `0.50x` → set `1.40x`). Choose **Balanced** preset. Click **Activate [SIM]**.
**Visual:** card flips to red **Alert** badge, banner reads `Protection recommended now`, border pulses, SimulatePanel auto-expands.
**Voice:** *"Configuring a protection threshold above current health immediately triggers the position. The card pulses red, the alert banner appears, and the simulate panel auto-opens — all driven by real health data, not a timer."*

---

## 1:15 — 1:50  Real simulateTransaction (35 s)

**Action:** click **Preview Protection** inside the auto-expanded panel.
**Visual:** ~3 s spinner → result populates: `unitsConsumed: 150`, `Success`, log lines.
**Voice:** *"This is a real `simulateTransaction` call against Solana mainnet. The cluster returns 150 compute units and these log lines — verbatim. No mock layer."*

**Action:** click **Inspect Transaction →**.
**Visual:** drawer opens.
**Voice:** *"The drawer shows the raw `Program ComputeBudget` invocation log, the obligation pubkey, the payer, the CU. This is the same surface a Solana engineer would inspect in production."*

Close drawer.

---

## 1:50 — 2:20  Real on-chain execution (30 s)

**Action:** click **Execute Protection (Devnet)**.
**Visual:** ~6–10 s wait → green success panel with the program ID, signature, event PDA, signer.
**Voice:** *"Now the same code path on devnet — but instead of `simulateTransaction`, the server signs and sends. The Aegis program at `6Midxfh…` is deployed on devnet and accepts a `demo_record_event` instruction. Every demo execution is a real signed transaction."*

**Action:** click **View on Explorer →**.
**Visual:** Solana Explorer opens to the real transaction. Scroll to logs.
**Voice:** *"Here on Explorer — finalised, max confirmations. The program logs show `=== AEGIS PROTECTION EVENT (devnet demo) ===` with the obligation, health-before, health-after, amount protected. Anyone can paste this signature and verify."*

---

## 2:20 — 2:30  Closing (10 s)

Switch back to dashboard. Scroll to the **Protection History** timeline below the position card.
**Visual:** preview entry + execute entry visible with timestamps.
**Voice:** *"Aegis. Real Kamino reads, real simulate, real on-chain execution. Reference signatures in the README. Live link in the description."*

---

## On-screen captions / pinned URLs

While narrating, keep these visible (overlay or browser address bar):

- Live URL (Vercel)
- Program ID: `6MidxfhTM5RXSJbD4mp6p7Mhdo6wgtEyJuhQ5CLC2Q3y`
- Reference tx: `4o25YXD3eJuf7ndPwNVYHRkFLAWdqJqNYgLnHfxA1zKc9EidUtPssJtyaSkeKeqQghDTVL5dHJaBJafffprib1bR`

---

## Words to avoid

Do **not** say any of these on tape — none of them are implemented:

- "MEV-protected"
- "DFlow-routed"
- "Sub-second detection"
- "24/7 keeper monitoring"
- "Solflare push notification"
- "Blink one-tap"

Avoid the temptation. A judge running `grep -r dflow src/` finds nothing — false marketing tanks the integration-depth score harder than any missing feature.
