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

Open http://localhost:5173. Sign-up and log in need a Supabase project (below); without one the site runs but
sign-in says it isn't set up.

## Accounts backend (Supabase)

Accounts, profiles and each user's sim account live in Supabase. Setup, once:

1. Create a project at [supabase.com](https://supabase.com).
2. **SQL Editor:** run `supabase/migrations/20261221000000_accounts_and_sim.sql`. It creates the `profiles` and
   `sim_accounts` tables with row-level security (each user reads and writes only their own rows), a trigger that
   creates the profile on sign-up, and `delete_my_account()`.
3. **Project Settings → API:** copy the Project URL and the publishable (anon) key into `.env.local`
   (see `.env.example`). That key is meant for browsers; never put the service-role key in the site.
4. **Authentication → URL Configuration:** Site URL `https://ninjapro.trade`; Redirect URLs
   `http://localhost:5173/**`, `https://ninjapro.trade/**`, `https://www.ninjapro.trade/**` and `https://ninjapro.pages.dev/**`.
5. **Authentication → Sign In / Providers:**
   - Email: keep "Confirm email" on. Set the email OTP expiry to 1800 seconds (the reset page promises 30 minutes).
   - Google: enable it and paste a Google OAuth client ID and secret (Google Cloud Console → Credentials → OAuth
     client, type Web application). Add `https://<project-ref>.supabase.co/auth/v1/callback` to its Authorized
     redirect URIs.
6. **Authentication → Emails → SMTP:** Supabase's built-in mailer only sends a few emails an hour, for testing.
   Before launch, connect your own SMTP provider (e.g. Resend, Postmark, SES).

How it fits together: `src/lib/supabase.ts` (client; "Keep me logged in" off keeps the session in sessionStorage),
`src/lib/auth.ts` (sign-up, log in, Google, reset, profile, delete), `src/lib/sim.ts` (sim state cached in
localStorage at once and saved to `sim_accounts` a moment later; unsaved local changes win on the next load).

## Flows

`/` landing page → `/signup` → `/onboarding` (experience, sim balance, daily loss limit) → `/app` trading platform.
Also `/login` (with `?next=`), `/forgot`, `/reset` (from the reset email) and a 404 page. `/app` redirects to log in when signed out.

## Map

| Area | File |
| --- | --- |
| Contract specs, tick formatting, CME session clock | `src/lib/instruments.ts` |
| Market data interface (swap in a real feed here) | `src/lib/market.ts` |
| Simulated futures feed: ticks, bid/ask, DOM book, bars | `src/lib/feed.ts` |
| Sim account: orders, fills, margin, commissions, OCO, trailing/breakeven, loss limit | `src/lib/sim.ts` |
| Order-entry settings (contracts, exits in ticks) | `src/lib/ticket.ts` |
| Accounts and sessions (Supabase Auth + `profiles`) | `src/lib/auth.ts`, `src/lib/supabase.ts` |
| Database schema and security rules | `supabase/migrations/` |
| Optional order confirmation | `src/lib/confirm.ts` |
| Pages | `src/pages/` |
| Trading components | `src/components/` |

## Before going live

- **Auth email:** connect your own SMTP in Supabase (see above); the built-in mailer is rate-limited.
- **Market data:** live CME data needs a licensed feed (e.g. Rithmic, CQG, dxFeed, Databento) and CME exchange fees.
  Implement the `MarketData` interface in `src/lib/market.ts` and point `marketData` in `src/lib/feed.ts` at it.
- **Execution:** live orders go through a futures broker (FCM) API. The sim engine's `placeOrder` is the seam to replace.
- **Name:** "NinjaPro" is close to NinjaTrader's trademark in the same market. Expect a possible objection.
