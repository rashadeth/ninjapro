"""
NinjaPro live price server.

Holds the Databento API key (never sent to the browser), streams CME Globex data from
Databento and relays it to the website over a WebSocket, and serves chart history.

    ws://HOST:PORT/ws          live quotes, trades, order book and session stats
    http://HOST:PORT/history   chart bars:  ?symbol=ESH7&tf=5m&limit=1000[&end=unix]
    http://HOST:PORT/health    status as JSON

Without DATABENTO_API_KEY it still runs and tells the site so; the site then keeps its
simulated prices. Configuration comes from environment variables or server/.env:

    DATABENTO_API_KEY   your key from databento.com (required for live data)
    FEED_HOST           default 127.0.0.1
    FEED_PORT           default 8787
    FEED_ORIGINS        comma-separated sites allowed to connect,
                        default http://localhost:5173,http://127.0.0.1:5173
    FEED_DELAY_MINUTES  how far behind the market every price is sent, default 10.
                        Delayed CME data can be shown to the public without a CME
                        real-time distribution licence. Set 0 only for your own private
                        use, or once you hold that licence (see docs/live-data.md).

The delay is applied here, on the server, so no visitor can get real-time prices by
changing the website: quotes, order books, statistics and chart bars all leave this
server at least FEED_DELAY_MINUTES old.
"""

from __future__ import annotations

import asyncio
import json
import logging
import os
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from pathlib import Path

from aiohttp import WSMsgType, web

log = logging.getLogger("feed")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")


def load_env() -> None:
    """Read server/.env (KEY=value lines) without overriding real environment variables."""
    env = Path(__file__).with_name(".env")
    if not env.exists():
        return
    for line in env.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


load_env()
API_KEY = os.environ.get("DATABENTO_API_KEY", "").strip()
HOST = os.environ.get("FEED_HOST", "127.0.0.1")
PORT = int(os.environ.get("FEED_PORT", "8787"))
ORIGINS = {
    o.strip()
    for o in os.environ.get("FEED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",")
    if o.strip()
}
DELAY = max(0, int(float(os.environ.get("FEED_DELAY_MINUTES", "10")) * 60))  # seconds
DATASET = "GLBX.MDP3"  # CME Globex: CME, CBOT, NYMEX and COMEX
PRICE_SCALE = 1e-9  # Databento prices are fixed-point integers
UNDEF_PRICE = 2**63 - 1
BOOK_LEVELS = 10
# Seconds between batched updates to the browser. Delayed data goes out once a second:
# nobody needs sub-second updates on ten-minute-old prices, and it keeps the buffer small.
PUSH_EVERY = 0.1 if DELAY == 0 else 1.0

# Databento statistics stat_type values (see the CME statistics schema).
STAT_OPEN, STAT_SETTLE, STAT_HIGH, STAT_LOW, STAT_VOLUME = 1, 3, 4, 5, 6

TF_SECONDS = {"1m": 60, "5m": 300, "15m": 900, "1h": 3600, "4h": 14400, "1d": 86400, "1w": 604800}
# Which Databento bar schema each chart timeframe is built from, and how far back to fetch.
TF_SOURCE = {
    "1m": ("ohlcv-1m", timedelta(days=2)),
    "5m": ("ohlcv-1m", timedelta(days=6)),
    "15m": ("ohlcv-1m", timedelta(days=16)),
    "1h": ("ohlcv-1h", timedelta(days=70)),
    "4h": ("ohlcv-1h", timedelta(days=260)),
    "1d": ("ohlcv-1d", timedelta(days=1500)),
    "1w": ("ohlcv-1d", timedelta(days=3650)),
}


def px(v: int) -> float | None:
    return None if v is None or v == UNDEF_PRICE else round(v * PRICE_SCALE, 9)


def enum_value(v):
    """Databento fields can arrive as enums, chars or ints depending on the client version."""
    v = getattr(v, "value", v)
    return v


class Market:
    """Latest state per contract, filled by the Databento thread, drained by the push loop."""

    def __init__(self) -> None:
        self.lock = threading.Lock()
        self.quotes: dict[str, dict] = defaultdict(dict)
        self.books: dict[str, dict] = {}
        self.dirty: set[str] = set()
        self.status = "no-key" if not API_KEY else "connecting"
        self.message = "" if API_KEY else "DATABENTO_API_KEY is not set"
        self.symbols: set[str] = set()

    def update(self, symbol: str, **fields) -> None:
        with self.lock:
            q = self.quotes[symbol]
            for k, v in fields.items():
                if v is None:
                    continue
                if k == "tradeSize":
                    q["tradeSize"] = q.get("tradeSize", 0) + v  # summed between pushes
                    q["volume"] = q.get("volume", 0) + v if "volumeFromStats" not in q else q["volume"]
                else:
                    q[k] = v
            self.dirty.add(symbol)

    def drain(self) -> list[dict]:
        with self.lock:
            out = []
            for s in self.dirty:
                q = dict(self.quotes[s])
                q.pop("volumeFromStats", None)
                out.append({"type": "quote", "symbol": s, **q})
                self.quotes[s].pop("tradeSize", None)
                if s in self.books:
                    out.append({"type": "book", "symbol": s, **self.books[s]})
            self.dirty.clear()
            return out

    def snapshot(self) -> list[dict]:
        with self.lock:
            out = []
            for s, q in self.quotes.items():
                q = {k: v for k, v in q.items() if k not in ("tradeSize", "volumeFromStats")}
                out.append({"type": "quote", "symbol": s, **q})
                if s in self.books:
                    out.append({"type": "book", "symbol": s, **self.books[s]})
            return out


class DelayBuffer:
    """Holds every outgoing batch until it is DELAY seconds old, and remembers what has
    been released so far, which is what a newly connected visitor is shown."""

    def __init__(self, delay: int) -> None:
        self.delay = delay
        self.queue: deque[tuple[float, list[dict]]] = deque()
        self.state: dict[tuple[str, str], dict] = {}  # (type, symbol) -> latest released message
        self.lock = threading.Lock()

    def add(self, now: float, msgs: list[dict]) -> None:
        if msgs:
            with self.lock:
                self.queue.append((now, msgs))

    def release(self, now: float) -> list[dict]:
        out: list[dict] = []
        with self.lock:
            while self.queue and self.queue[0][0] <= now - self.delay:
                out.extend(self.queue.popleft()[1])
            for m in out:
                self.state[(m["type"], m["symbol"])] = m
        return out

    def seed(self, symbol: str, fields: dict) -> dict:
        """Merge already-old data (history from before the cutoff) straight into the
        released state, so visitors see prices at once instead of after the delay."""
        with self.lock:
            cur = self.state.get(("quote", symbol), {"type": "quote", "symbol": symbol})
            cur = {**cur, **{k: v for k, v in fields.items() if v is not None}}
            self.state[("quote", symbol)] = cur
            return cur

    def snapshot(self) -> list[dict]:
        with self.lock:
            return [dict(m) for m in self.state.values()]

    def snapshot_symbol(self, symbol: str) -> dict:
        with self.lock:
            return dict(self.state.get(("quote", symbol), {}))


market = Market()
delayed = DelayBuffer(DELAY)
clients: set[web.WebSocketResponse] = set()
loop: asyncio.AbstractEventLoop | None = None


def set_status(status: str, message: str = "") -> None:
    market.status, market.message = status, message
    log.info("status %s %s", status, message)
    if loop:
        asyncio.run_coroutine_threadsafe(broadcast([status_msg()]), loop)


def status_msg() -> dict:
    return {"type": "status", "state": market.status, "message": market.message, "delay": DELAY}


# ---- Databento live stream (runs in its own thread) -----------------------------


class LiveStream:
    def __init__(self) -> None:
        self.thread: threading.Thread | None = None
        self.client = None
        self.wanted: set[str] = set()
        self.running: set[str] = set()
        self.stop = threading.Event()

    def want(self, symbols: set[str]) -> None:
        """Make sure every requested contract is streaming (restarts the session if needed)."""
        if not API_KEY:
            return
        new = symbols - self.wanted
        if not new and self.thread and self.thread.is_alive():
            return
        self.wanted |= symbols
        market.symbols |= symbols
        threading.Thread(target=seed_snapshot, args=(sorted(new),), daemon=True).start()
        if self.client is not None:
            try:
                self.client.stop()  # the run loop starts a fresh session with every symbol
            except Exception:  # noqa: BLE001
                pass
        if not self.thread or not self.thread.is_alive():
            self.thread = threading.Thread(target=self.run, daemon=True)
            self.thread.start()

    def run(self) -> None:
        import databento as db

        backoff = 2
        while not self.stop.is_set():
            symbols = sorted(self.wanted)
            try:
                set_status("connecting")
                client = db.Live(key=API_KEY)
                self.client = client
                for schema in ("mbp-10", "statistics"):
                    client.subscribe(dataset=DATASET, schema=schema, stype_in="raw_symbol", symbols=symbols)
                client.add_callback(self.on_record, self.on_error)
                client.start()
                self.running = set(symbols)
                set_status("live", f"Databento {DATASET} · {len(symbols)} contracts")
                backoff = 2
                client.block_for_close()
            except Exception as e:  # noqa: BLE001
                log.exception("Databento session failed")
                msg = str(e)
                if "auth" in msg.lower() or "key" in msg.lower():
                    set_status("error", f"Databento rejected the API key: {msg}")
                    self.stop.wait(60)
                else:
                    set_status("reconnecting", msg)
            self.client = None
            if self.wanted == self.running:  # dropped, not a symbol change: wait before retrying
                self.stop.wait(backoff)
                backoff = min(backoff * 2, 60)

    def on_error(self, e: Exception) -> None:
        log.error("callback error: %s", e)

    def on_record(self, r) -> None:
        client = self.client
        if client is None:
            return
        sym = client.symbology_map.get(r.instrument_id) if hasattr(client, "symbology_map") else None
        if not sym or sym not in self.wanted:
            return
        sym = str(sym)
        kind = type(r).__name__
        if kind == "MBP10Msg":
            lv = r.levels
            bids = [[px(l.bid_px), int(l.bid_sz)] for l in lv if px(l.bid_px) is not None and l.bid_sz]
            asks = [[px(l.ask_px), int(l.ask_sz)] for l in lv if px(l.ask_px) is not None and l.ask_sz]
            with market.lock:
                market.books[sym] = {"bids": bids[:BOOK_LEVELS], "asks": asks[:BOOK_LEVELS]}
            fields = {}
            if bids:
                fields.update(bid=bids[0][0], bidSize=bids[0][1])
            if asks:
                fields.update(ask=asks[0][0], askSize=asks[0][1])
            if str(enum_value(r.action)) in ("T", "84"):  # a trade
                fields.update(last=px(r.price), lastSize=int(r.size), tradeSize=int(r.size), ts=r.ts_event // 1_000_000)
            market.update(sym, **fields)
        elif kind == "StatMsg":
            if int(enum_value(getattr(r, "update_action", 1))) == 2:  # a deleted statistic
                return
            st = int(enum_value(r.stat_type))
            p = px(r.price)
            if st == STAT_OPEN:
                market.update(sym, open=p)
            elif st == STAT_SETTLE:
                market.update(sym, settle=p)
            elif st == STAT_HIGH:
                market.update(sym, high=p)
            elif st == STAT_LOW:
                market.update(sym, low=p)
            elif st == STAT_VOLUME:
                market.update(sym, volume=int(r.quantity), volumeFromStats=True)


live = LiveStream()


def seed_snapshot(symbols: list[str]) -> None:
    """Give every contract a real price straight away (also when the market is closed):
    the latest 1-minute close as last price and the previous daily close as settlement."""
    if not symbols:
        return
    try:
        import databento as db

        client = db.Historical(API_KEY)
        end = datetime.now(timezone.utc) - timedelta(seconds=DELAY)
        rng = client.metadata.get_dataset_range(dataset=DATASET)
        avail = rng.get("end") if isinstance(rng, dict) else None
        if avail:
            end = min(end, datetime.fromisoformat(str(avail).replace("Z", "+00:00")))
        data = client.timeseries.get_range(dataset=DATASET, schema="ohlcv-1m", stype_in="raw_symbol", symbols=symbols, start=(end - timedelta(days=4)).isoformat(), end=end.isoformat())
        latest: dict[str, object] = {}
        df = data.to_df()
        if not df.empty and "symbol" in df.columns:
            for sym, g in df.groupby("symbol"):
                row = g.iloc[-1]
                latest[str(sym)] = row
        ddf = client.timeseries.get_range(dataset=DATASET, schema="ohlcv-1d", stype_in="raw_symbol", symbols=symbols, start=(end - timedelta(days=10)).isoformat(), end=end.isoformat()).to_df()
        prev_close: dict[str, float] = {}
        if not ddf.empty and "symbol" in ddf.columns:
            for sym, g in ddf.groupby("symbol"):
                closes = list(g["close"])
                if len(closes) >= 2:
                    prev_close[str(sym)] = float(closes[-2])
                elif closes:
                    prev_close[str(sym)] = float(closes[-1])
        for sym in symbols:
            row = latest.get(sym)
            if row is None:
                continue
            last = float(row["close"])
            fields = {"settle": prev_close.get(sym)}
            if DELAY:
                have = "bid" in delayed.snapshot_symbol(sym)
                if not have:
                    fields.update(last=last, bid=last, ask=last)
                msg = delayed.seed(sym, fields)
                if loop:
                    asyncio.run_coroutine_threadsafe(broadcast([msg]), loop)
                continue
            with market.lock:
                have_live = "bid" in market.quotes.get(sym, {})
            if not have_live:
                fields.update(last=last, bid=last, ask=last)
            market.update(sym, **fields)
        log.info("seeded %d of %d contracts from Databento history", len(latest), len(symbols))
    except Exception:  # noqa: BLE001
        log.exception("snapshot seeding failed")


# ---- History (Databento historical API) -----------------------------------------

history_cache: dict[tuple, tuple[float, list]] = {}


SCHEMA_SECONDS = {"ohlcv-1m": 60, "ohlcv-1h": 3600, "ohlcv-1d": 86400}


def get_rows(symbol: str, schema: str, span: timedelta) -> list[tuple]:
    import databento as db

    key = (symbol, schema)
    hit = history_cache.get(key)
    if hit and time.time() - hit[0] < 120:
        return hit[1]
    client = db.Historical(API_KEY)
    end = datetime.now(timezone.utc) - timedelta(seconds=DELAY)
    rng = client.metadata.get_dataset_range(dataset=DATASET)
    avail = rng.get("end") if isinstance(rng, dict) else None
    if avail:
        end = min(end, datetime.fromisoformat(str(avail).replace("Z", "+00:00")))
    data = client.timeseries.get_range(
        dataset=DATASET, schema=schema, stype_in="raw_symbol", symbols=[symbol],
        start=(end - span).isoformat(), end=end.isoformat(),
    )
    rows = [(r.ts_event // 1_000_000_000, px(r.open), px(r.high), px(r.low), px(r.close), int(r.volume)) for r in data]
    history_cache[key] = (time.time(), rows)
    return rows


def fetch_bars(symbol: str, tf: str) -> list[dict]:
    schema, span = TF_SOURCE[tf]
    rows = get_rows(symbol, schema, span)
    if DELAY:
        rows = cut_rows(rows, schema, time.time() - DELAY, lambda: get_rows(symbol, "ohlcv-1m", TF_SOURCE["1m"][1]))
    return aggregate(rows, tf)


def cut_rows(rows: list[tuple], schema: str, cutoff: float, minute_rows) -> list[tuple]:
    """Keep only bars that closed before the cutoff. A coarse bar (hour, day) that was
    still open at the cutoff is rebuilt from the 1-minute bars before the cutoff, so the
    chart reaches right up to the delayed price without showing anything newer."""
    step = SCHEMA_SECONDS[schema]
    kept = [r for r in rows if r[0] + step <= cutoff]
    if step == 60:
        return kept
    after = kept[-1][0] + step if kept else 0
    tail = [r for r in minute_rows() if r[0] >= after and r[0] + 60 <= cutoff]
    return kept + tail


def aggregate(rows: list, tf: str) -> list[dict]:
    step = TF_SECONDS[tf]
    out: dict[int, dict] = {}
    for t, o, h, lo, c, v in rows:
        if o is None:
            continue
        bt = (t - 4 * 86400) // step * step + 4 * 86400 if tf == "1w" else t // step * step
        b = out.get(bt)
        if b is None:
            out[bt] = {"time": bt, "open": o, "high": h, "low": lo, "close": c, "volume": v}
        else:
            b["high"] = max(b["high"], h)
            b["low"] = min(b["low"], lo)
            b["close"] = c
            b["volume"] += v
    return [out[k] for k in sorted(out)]


# ---- Web server ---------------------------------------------------------------


def cors(request: web.Request, resp: web.StreamResponse) -> web.StreamResponse:
    origin = request.headers.get("Origin", "")
    if origin in ORIGINS:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"
    return resp


async def broadcast(msgs: list[dict]) -> None:
    if not msgs or not clients:
        return
    data = json.dumps(msgs, separators=(",", ":"))
    for ws in list(clients):
        try:
            await ws.send_str(data)
        except Exception:  # noqa: BLE001
            clients.discard(ws)


async def push_loop() -> None:
    while True:
        await asyncio.sleep(PUSH_EVERY)
        if DELAY:
            now = time.time()
            delayed.add(now, market.drain())
            await broadcast(delayed.release(now))
        else:
            await broadcast(market.drain())


async def ws_handler(request: web.Request) -> web.WebSocketResponse:
    origin = request.headers.get("Origin")
    if origin and origin not in ORIGINS:
        raise web.HTTPForbidden(text="origin not allowed")
    ws = web.WebSocketResponse(heartbeat=20)
    await ws.prepare(request)
    clients.add(ws)
    await ws.send_str(json.dumps([status_msg(), *(delayed.snapshot() if DELAY else market.snapshot())]))
    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            try:
                m = json.loads(msg.data)
            except ValueError:
                continue
            if m.get("type") == "subscribe":
                syms = {str(s) for s in m.get("symbols", []) if isinstance(s, str) and 2 <= len(s) <= 12 and s.isalnum()}
                if syms:
                    await asyncio.to_thread(live.want, syms)
    finally:
        clients.discard(ws)
    return ws


async def history_handler(request: web.Request) -> web.Response:
    symbol = request.query.get("symbol", "")
    tf = request.query.get("tf", "")
    if not (symbol.isalnum() and tf in TF_SECONDS):
        return cors(request, web.json_response({"error": "bad request"}, status=400))
    if not API_KEY:
        return cors(request, web.json_response({"error": "no-key"}, status=503))
    limit = min(int(request.query.get("limit", "1000") or 1000), 5000)
    end = request.query.get("end")
    try:
        bars = await asyncio.to_thread(fetch_bars, symbol, tf)
    except Exception as e:  # noqa: BLE001
        log.exception("history failed")
        return cors(request, web.json_response({"error": str(e)}, status=502))
    if end:
        bars = [b for b in bars if b["time"] < int(end)]
    return cors(request, web.json_response(bars[-limit:]))


async def health(request: web.Request) -> web.Response:
    return cors(request, web.json_response({"status": market.status, "message": market.message, "delayMinutes": DELAY / 60, "contracts": sorted(market.symbols), "clients": len(clients)}))


async def on_startup(app: web.Application) -> None:
    global loop
    loop = asyncio.get_running_loop()
    app["push"] = asyncio.create_task(push_loop())


def main() -> None:
    app = web.Application()
    app.router.add_get("/ws", ws_handler)
    app.router.add_get("/history", history_handler)
    app.router.add_get("/health", health)
    app.on_startup.append(on_startup)
    log.info("NinjaPro feed server on http://%s:%s (%s)", HOST, PORT, "Databento key set" if API_KEY else "no API key: site stays on simulated prices")
    if DELAY:
        log.info("prices are delayed %g minutes (FEED_DELAY_MINUTES)", DELAY / 60)
    else:
        log.warning("REAL-TIME mode: only for private use or with a CME distribution licence")
    web.run_app(app, host=HOST, port=PORT, print=None)


if __name__ == "__main__":
    main()
