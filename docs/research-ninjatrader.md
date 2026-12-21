# How NinjaTrader works — research brief

Researched 21 Dec 2026 from NinjaTrader's own help guides and blog posts plus a few
independent reviews (sources at the bottom). This is what our platform copies
**in function**, with our own look and naming.

## The big picture

NinjaTrader is a futures trading platform that comes in three versions that share one account:

| Version | Who it's for | Feel |
|---|---|---|
| **Desktop** (Windows) | Experienced, active traders | Many separate windows you arrange into "workspaces" |
| **Web** (browser) | Most people; reviewers' recommended starting point | One dashboard made of modules/widgets you add, move and resize |
| **Mobile** (iOS/Android) | Checking and trading on the go | Quotes list → tap a market → Chart / DOM / Details |

Orders, positions, watchlists and accounts sync across all three. Everyone gets a
free **simulation account** (on desktop it's called Sim101) to practise with fake money.

## 1. The main hub ("Control Center")

The window that's always open. Menu along the top, tabs along the bottom:

- **Orders** — every order: instrument, buy/sell, type, qty, limit price, stop price,
  state (working/filled/cancelled, colour-coded), filled qty, avg fill price, time in force
  (DAY / GTC), time, and a **Cancel** button per row. You can nudge a working order's
  price up/down a tick.
- **Executions** — each fill.
- **Positions** — instrument, side (long/short), quantity, average price, unrealised P&L,
  and a **Close** button. Right-click → Close position / **Flatten everything**.
- **Accounts** — buying power, cash value, net liquidation, margin used, realised and
  unrealised P&L, total P&L. Sim accounts can be **reset** to their starting cash.
- **Log / Messages** — platform events.

## 2. Chart Trader (trading from the chart)

Switched on from the chart toolbar. A panel opens **on the right side of the chart** with:

- Account selector, **quantity**, **time in force** (Day / GTC)
- Big **Buy Mkt** / **Sell Mkt** buttons
- **Close** (flatten this position) and **Reverse** (flip long ↔ short)
- **ATM strategy** picker — attaches automatic stop-loss and take-profit orders
- Current position and its live P&L

Placing an order on the chart: **right-click at a price → Buy Limit / Sell Limit /
Buy Stop / Sell Stop**. Buy limits go below the market, buy stops above (sell is the
opposite). The order appears as a **labelled line/flag** on the chart; **drag it** to
change the price, click **X** to cancel. Your position shows as a line at your average price.

## 3. SuperDOM (the price ladder)

The tool fast futures traders use most. A vertical ladder of prices:

| Buy column | Bid size | **Price** | Ask size | Sell column |
|---|---|---|---|---|

- Bid sizes on the left, ask sizes on the right, last traded price highlighted.
- **Click the Buy column** at a price to place a buy order there; **click the Sell column**
  to sell. Your working orders appear in those columns; click to cancel, drag to move.
- Bottom buttons: **Buy Market · P&L · Sell Market**. The P&L cell can switch between
  points / currency / percent.
- Position box shows size, green when long, red when short, "Flat" when none.

## 4. Brackets / ATM (automatic risk control)

An **ATM strategy** is a saved template: the moment your entry fills, a **stop-loss and a
take-profit** are sent at set distances from your entry, linked as **OCO**
(one-cancels-other — when one fills the other is cancelled). Advanced versions add
multiple targets, **auto-breakeven** (move the stop to entry after X profit) and
**trailing stops**. The new web version simplifies this to **TP / SL toggles** right on
the order ticket.

## 5. Web platform

- Top bar: **account dropdown** (sim vs live), **Open P&L**, margin used/available.
- A dashboard of widgets: Chart, SuperDOM, Watchlist/Quote board, Orders & Positions,
  Account info. Add with "+", drag to arrange, resize, full-screen.
- Charts are TradingView-style; "trade mode" lets you trade on the chart.
- Light and dark themes. Reports: performance summary, order history, balance history.

## 6. Mobile app

- **Quotes (home):** account balance and open P&L at the top; markets grouped by type
  (indexes, crypto, energies, metals…) in swipeable chips; each row shows price and net
  change; **if you hold a position, a second line under it** shows size, side, entry and P&L.
  Swipe a row to favourite it. Coloured dots mark working buy/sell orders.
- **Instrument screen:** tabs **Chart · SuperDOM · Details**. A strip under the tabs
  shows bid, ask, change, open, high, low, volume.
- Under the chart: **Trade · Interval · Bar type · Indicators** buttons. *Trade* sets
  quantity, take-profit, stop-loss, auto-breakeven, order duration, trailing stop.
- **Mobile DOM:** tap a price → a small **order ticket** opens (type, qty, time in force)
  → Submit. **Buy Mkt / Sell Mkt** buttons pinned at the bottom.
- **Account screen:** cash balance, unrealised P&L, available margin, risk settings.
- Reviewers' main complaint: the mobile app is **hard for beginners** — an opportunity
  for us to be simpler.

## What this means for our build

| NinjaTrader piece | Our version |
|---|---|
| Control Center tabs | Bottom panel: Positions · Orders · Executions · Account |
| Chart Trader | Right panel order ticket with Buy/Sell Mkt, Close, Reverse, TP/SL toggles |
| Right-click chart orders + draggable lines | Same, on our chart |
| SuperDOM | DOM ladder panel with click-to-trade |
| ATM brackets | TP/SL as % from entry, linked one-cancels-other |
| Sim101 | Simulated $100,000 account saved in the browser, resettable |
| Mobile Quotes → Chart/DOM → ticket | Bottom tab bar on phones, big Buy/Sell buttons, order sheet |

Not yet: real money/brokers, futures data (needs a paid feed), multiple-target ATM,
trailing stops, strategy automation, market replay.

## Sources

- Chart Trader: https://www.ninjatrader.com/futures/blogs/how-to-use-ninjatrader-chart-trader/
- SuperDOM: https://ninjatrader.com/support/helpGuides/nt8/superdom.htm
- Price ladder: https://ninjatrader.com/support/helpGuides/nt8/price_ladder_display.htm
- Control Center: https://ninjatrader.com/support/helpGuides/nt8/control_center.htm
- Accounts tab: https://ninjatrader.com/support/helpGuides/nt8/accounts_tab.htm
- ATM: https://ninjatrader.com/futures/blogs/automate-stops-targets-with-advanced-trade-management/
- Web (new, Oct 2026): https://ninjatrader.com/futures/blogs/whats-new-in-ninjatrader-web/
- Web getting started: https://ninjatrader.com/futures/blogs/how-to-get-started-with-the-ninjatrader-web-platform/
- Mobile quotes & charts: https://ninjatrader.com/futures/blogs/ninjatrader-mobile-app-quotes-view-and-charting/
- Mobile SuperDOM: https://www.ninjatrader.com/eu/en-de/futures/blogs/how-to-use-ninjatrader-mobile-superdom/
- Mobile overview: https://ninjatrader.com/Platform/Mobile
- Reviews: https://www.stockbrokers.com/futures/review/ninjatrader · https://www.nerdwallet.com/investing/reviews/ninjatrader
