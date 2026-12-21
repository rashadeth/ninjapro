# Live CME prices (Databento)

NinjaPro shows simulated prices until a live feed is connected. The live feed is a small
price server (`server/feed_server.py`) that holds your Databento API key, streams CME Globex
data (CME, CBOT, NYMEX, COMEX) and passes it to the site. The key never goes into the website.

```
Databento  ──►  server/feed_server.py (port 8787)  ──►  website (src/lib/liveFeed.ts)
```

## Turn it on

1. Create an account at databento.com and subscribe to the CME Globex (GLBX.MDP3) plan that
   includes live data. Copy your API key from the Databento portal.
2. Install the server once:
   ```bash
   npm run feed:setup
   ```
3. Copy `server/.env.example` to `server/.env` and paste your key after `DATABENTO_API_KEY=`.
4. Start the server next to the site (`npm run dev` in another terminal):
   ```bash
   npm run feed
   ```
5. Open the trading screen. The top bar changes from **Sim feed** (orange dot) to
   **Live · CME** (green). Charts load real history; quotes, the DOM ladder and P&L update
   tick by tick.

## What it does

- Streams `mbp-10` (top 10 price levels plus every trade) and `statistics` (open, high, low,
  settlement, volume) for every contract the site lists, by its exact contract code (ESH7, CLG7…).
- On start, loads each contract's latest price and previous settlement from Databento's
  historical API, so prices are real even while the market is closed.
- Serves chart history at `/history`, built from 1-minute, 1-hour and daily bars.
- If the server stops or Databento disconnects, the site carries on with simulated prices
  from the last real price and reconnects automatically.

## Delayed prices (the default)

The server sends every price **10 minutes late** (`FEED_DELAY_MINUTES=10` in `server/.env`).
This is how the public site can show real CME prices without a CME real-time distribution
licence: exchanges treat data delayed by at least 10 minutes as delayed data, which is far
cheaper and simpler to show.

- The delay is applied on the server, so a visitor can't get real-time prices by changing
  the website. Quotes, order books, settlement and volume statistics and chart bars all
  leave the server at least 10 minutes old.
- A visitor who connects is shown the most recent prices that are already 10 minutes old.
  Charts end at the delay cutoff; an hour or day still in progress at the cutoff is built
  from the 1-minute bars before it.
- The site says so everywhere prices appear: "Delayed 10 min · CME" in the trading screen's
  top bar (also on phones), a badge on the landing page chart, and a note under the markets
  table.
- The sim trading account fills orders against the delayed prices. That's fine for practice;
  real-money trading will use real-time prices from the broker connection.
- Set `FEED_DELAY_MINUTES=0` only to see real-time prices yourself, or once you hold the CME
  licence. The server logs a warning when it runs in real-time mode.
- Before launch, confirm the delayed-data terms for your use with Databento or CME. Even
  delayed data usually needs the exchange's attribution, and some uses carry a fee.

## Before going public

- **Redistribution licence.** A personal Databento plan covers you viewing the data. Showing
  *real-time* CME prices to other people is redistribution and needs CME licensing (per-user
  or site-wide fees). With the default 10-minute delay you avoid most of this; settle the
  delayed-data terms with Databento or CME before launch.
- **Hosting.** Run the server on a host that keeps it running, put it behind HTTPS, set
  `FEED_ORIGINS` to your site's address, and build the site with
  `VITE_FEED_URL=https://your-feed-host`.
- **Contract rolls.** Contract codes live in `src/lib/instruments.ts`. When a contract
  expires, update its code and month (for example ESH7 → ESM7) so the feed follows the new
  front month.
- **Trading hours.** The session clock follows the main CME Globex hours. Grains and
  livestock trade shorter hours and will simply show no updates outside them.
