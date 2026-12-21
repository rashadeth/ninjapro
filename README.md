# NinjaPro

A futures trading platform in the browser: CME contracts (ES, NQ, YM, RTY, CL, NG, GC, SI, HG, ZN, ZB, 6E, ZC and the
micros), chart trading, a tick-by-tick DOM, ATM brackets in ticks, day-trading margin, per-contract commissions and a daily
loss limit. It runs on a **simulated account and a simulated market data feed**. No real money and no exchange connection.

The product name lives in one place, `src/lib/brand.ts`.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:5173.

## Flows

`/` landing page → `/signup` → `/onboarding` (experience, sim balance, daily loss limit) → `/app` trading platform.
Also `/login` (with `?next=`), `/forgot` and a 404 page. `/app` redirects to log in when signed out.

## Map

| Area | File |
| --- | --- |
| Contract specs, tick formatting, CME session clock | `src/lib/instruments.ts` |
| Market data interface (swap in a real feed here) | `src/lib/market.ts` |
| Simulated futures feed: ticks, bid/ask, DOM book, bars | `src/lib/feed.ts` |
| Sim account: orders, fills, margin, commissions, OCO, trailing/breakeven, loss limit | `src/lib/sim.ts` |
| Order-entry settings (contracts, exits in ticks) | `src/lib/ticket.ts` |
| Accounts and sessions (prototype, browser-only) | `src/lib/auth.ts` |
| Optional order confirmation | `src/lib/confirm.ts` |
| Pages | `src/pages/` |
| Trading components | `src/components/` |

## Before going live

- **Auth:** `src/lib/auth.ts` stores accounts in the browser. Replace it with a server-side auth provider.
- **Market data:** live CME data needs a licensed feed (e.g. Rithmic, CQG, dxFeed, Databento) and CME exchange fees.
  Implement the `MarketData` interface in `src/lib/market.ts` and point `marketData` in `src/lib/feed.ts` at it.
- **Execution:** live orders go through a futures broker (FCM) API. The sim engine's `placeOrder` is the seam to replace.
- **Name:** "NinjaPro" is close to NinjaTrader's trademark in the same market. Expect a possible objection.
