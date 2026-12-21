// Futures market data: simulated prices, replaced contract by contract by real CME prices
// whenever the live feed (src/lib/liveFeed.ts → server/feed_server.py → Databento) sends them.
//
// Simulated futures market data ("Sim feed").
//
// Prices move on each contract's real tick grid with realistic volatility, a one-tick
// bid/ask spread, session high/low/volume, a depth-of-market book and chart history.
// It runs 24/7 so you can practise any time; the CME session clock is shown separately.
import { STORAGE_PREFIX } from './brand'
import { INSTRUMENTS, inst, toTick, tradingDay } from './instruments'
import { TF_SECONDS, type Book, type Candle, type FeedStatus, type MarketData, type Quote, type Timeframe } from './market'

// ---- Deterministic randomness ----------------------------------------------

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function rng(seed: number) {
  let a = seed || 1
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const gauss = (r: () => number) => {
  const u = Math.max(r(), 1e-12)
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r())
}

// ---- Live state --------------------------------------------------------------

type Live = Quote & { regime: number }

// Micro contracts track their full-size twin exactly (same underlying index/commodity).
const TWIN: Record<string, string> = {
  MESH7: 'ESH7', MNQH7: 'NQH7', M2KH7: 'RTYH7', MYMH7: 'YMH7',
  MCLG7: 'CLG7', QMG7: 'CLG7', MNGG7: 'NGG7',
  MGCG7: 'GCG7', SILH7: 'SIH7', MHGH7: 'HGH7',
  M6EH7: '6EH7', M6BH7: '6BH7', M6AH7: '6AH7',
  MBTF7: 'BTCF7', METF7: 'ETHF7',
}
const TICK_MS = 250
const SESSION_SECONDS = 23 * 3600
const live = new Map<string, Live>()
/** Contracts currently priced by the live feed; the sim engine leaves these alone. */
const external = new Set<string>()
const externalBooks = new Map<string, Book>()
/** Fetches real chart history from the live feed server, when connected. */
let remoteHistory: ((symbol: string, tf: Timeframe, limit: number, endTime?: number) => Promise<Candle[] | null>) | null = null
const live_rng = rng(Date.now() & 0xffffffff)

function initLive() {
  const day = tradingDay()
  for (const i of INSTRUMENTS) {
    const r = rng(hash(i.root + day)) // micro and full-size share the underlying
    const settle = toTick(i.symbol, i.seedPrice * (1 + gauss(r) * i.dailyVol * 0.8))
    const open = toTick(i.symbol, settle * (1 + gauss(r) * i.dailyVol * 0.2))
    const last = toTick(i.symbol, open * (1 + gauss(r) * i.dailyVol * 0.5))
    const hi = Math.max(open, last) + i.tickSize * Math.round(r() * 20)
    const lo = Math.min(open, last) - i.tickSize * Math.round(r() * 20)
    live.set(i.symbol, {
      symbol: i.symbol,
      last,
      lastSize: 1,
      bid: last,
      ask: toTick(i.symbol, last + i.tickSize),
      bidSize: 10,
      askSize: 10,
      open,
      high: toTick(i.symbol, hi),
      low: toTick(i.symbol, lo),
      settle,
      change: last - settle,
      changePct: ((last - settle) / settle) * 100,
      volume: Math.round(i.baseVolume * 60 * (6 + r() * 6)),
      regime: 0,
    })
  }
  for (const [micro, full] of Object.entries(TWIN)) {
    const f = live.get(full)!
    live.set(micro, { ...f, symbol: micro, volume: Math.round(f.volume * 1.6) })
  }
  restoreLive()
}

// Prices carry on across page reloads within a trading day, like a real feed would.
const FEED_KEY = `${STORAGE_PREFIX}-feed-v1`
function restoreLive() {
  try {
    const saved = JSON.parse(localStorage.getItem(FEED_KEY) ?? 'null') as { day: string; quotes: Quote[] } | null
    if (!saved || saved.day !== tradingDay()) return
    for (const q of saved.quotes) {
      const cur = live.get(q.symbol)
      if (cur && q.settle === cur.settle) live.set(q.symbol, { ...cur, ...q, regime: 0 })
    }
  } catch {
    // ignore bad data
  }
}
function saveLive() {
  const quotes = [...live.values()].map(({ regime: _r, ...q }) => q)
  localStorage.setItem(FEED_KEY, JSON.stringify({ day: tradingDay(), quotes }))
}

initLive()

// ---- Bars --------------------------------------------------------------------

const bars = new Map<string, Candle[]>() // key symbol:tf, oldest first, last = forming bar
const barSubs = new Map<string, Set<(c: Candle) => void>>()
const quoteSubs = new Set<(q: Quote) => void>()
const statusSubs = new Set<(s: FeedStatus) => void>()

const barSigma = (symbol: string, tf: Timeframe) => {
  const i = inst(symbol)
  return i.dailyVol * Math.sqrt(Math.min(TF_SECONDS[tf], 7 * 86400) / SESSION_SECONDS) * (tf === '1w' ? 0.75 : 1)
}

/** Build bars backwards in time ending at `closeAt`, newest last. */
function generateBack(symbol: string, tf: Timeframe, endBarTime: number, closeAt: number, n: number): Candle[] {
  const i = inst(symbol)
  const step = TF_SECONDS[tf]
  const sigma = barSigma(symbol, tf)
  const r = rng(hash(`${TWIN[symbol] ?? symbol}:${tf}:${endBarTime}`))
  const out: Candle[] = []
  let close = closeAt
  let drift = 0
  for (let k = 0; k < n; k++) {
    const time = endBarTime - k * step
    drift = drift * 0.85 + gauss(r) * sigma * 0.12 // short trending regimes
    const ret = gauss(r) * sigma + drift
    const open = toTick(symbol, close / Math.exp(ret))
    const wick = Math.abs(gauss(r)) * sigma * 0.5
    const high = toTick(symbol, Math.max(open, close) * (1 + wick * r()))
    const low = toTick(symbol, Math.min(open, close) * (1 - wick * r()))
    const volume = Math.round(i.baseVolume * (step / 60) * Math.exp(gauss(r) * 0.45) * (0.6 + Math.abs(ret) / sigma / 2))
    out.push({ time, open, high: Math.max(high, open, close), low: Math.min(low, open, close), close, volume })
    close = toTick(symbol, open + i.tickSize * Math.round(gauss(r) * 0.6)) // small gap between bars
  }
  return out.reverse()
}

const barTime = (t: number, tf: Timeframe) => {
  const s = TF_SECONDS[tf]
  if (tf === '1w') return Math.floor((t - 4 * 86400) / s) * s + 4 * 86400 // weeks start Monday
  return Math.floor(t / s) * s
}

function series(symbol: string, tf: Timeframe) {
  const key = `${symbol}:${tf}`
  let arr = bars.get(key)
  if (!arr) {
    const q = live.get(symbol)!
    const now = Math.floor(Date.now() / 1000)
    arr = generateBack(symbol, tf, barTime(now, tf), q.last, 1500)
    // The forming bar should open where the previous bar closed and contain the live price.
    const cur = arr[arr.length - 1]
    cur.high = Math.max(cur.high, q.last)
    cur.low = Math.min(cur.low, q.last)
    cur.close = q.last
    bars.set(key, arr)
  }
  return arr
}

// ---- Tick engine -----------------------------------------------------------

function tick() {
  const now = Math.floor(Date.now() / 1000)
  for (const i of INSTRUMENTS) {
    if (TWIN[i.symbol] || external.has(i.symbol)) continue
    const q = live.get(i.symbol)!
    if (live_rng() > 0.55) continue // not every contract trades every 250 ms
    const sigmaTicks = ((i.dailyVol * q.last) / i.tickSize) * Math.sqrt(TICK_MS / 1000 / SESSION_SECONDS) * 2.2
    q.regime = q.regime * 0.995 + gauss(live_rng) * 0.02
    const pull = ((q.settle - q.last) / q.last) * 0.002 // gentle pull keeps the walk in range
    let moveTicks = Math.round(gauss(live_rng) * sigmaTicks + q.regime + (pull * q.last) / i.tickSize)
    if (live_rng() < 0.002) moveTicks += Math.round(gauss(live_rng) * sigmaTicks * 6) // occasional burst
    applyTrade(i.symbol, toTick(i.symbol, q.last + moveTicks * i.tickSize), now)
    const twin = Object.keys(TWIN).find((k) => TWIN[k] === i.symbol)
    if (twin && !external.has(twin)) applyTrade(twin, live.get(i.symbol)!.last, now)
  }
}

function applyTrade(symbol: string, price: number, now: number) {
  const i = inst(symbol)
  const q = live.get(symbol)!
  const size = Math.max(1, Math.round(Math.exp(gauss(live_rng) * 0.9) * (i.micro ? 2 : 3)))
  const up = price >= q.last
  q.last = price
  q.lastSize = size
  q.bid = up ? toTick(symbol, price - i.tickSize) : price
  q.ask = toTick(symbol, q.bid + i.tickSize)
  q.bidSize = Math.round(5 + live_rng() * i.baseVolume * 0.05)
  q.askSize = Math.round(5 + live_rng() * i.baseVolume * 0.05)
  q.high = Math.max(q.high, price)
  q.low = Math.min(q.low, price)
  q.volume += size
  q.change = price - q.settle
  q.changePct = (q.change / q.settle) * 100
  const snapshot: Quote = { ...q }
  quoteSubs.forEach((cb) => cb(snapshot))
  updateBars(symbol, price, size, now)
}

function updateBars(symbol: string, price: number, size: number, now: number) {
  for (const tf of Object.keys(TF_SECONDS) as Timeframe[]) {
    const key = `${symbol}:${tf}`
    const arr = bars.get(key)
    if (!arr) continue
    const bt = barTime(now, tf)
    let cur = arr[arr.length - 1]
    if (bt > cur.time) {
      cur = { time: bt, open: price, high: price, low: price, close: price, volume: 0 }
      arr.push(cur)
    }
    cur.close = price
    cur.high = Math.max(cur.high, price)
    cur.low = Math.min(cur.low, price)
    cur.volume += size
    barSubs.get(key)?.forEach((cb) => cb({ ...cur }))
  }
}

let timer: ReturnType<typeof setInterval> | undefined
function ensureRunning() {
  if (timer) return
  timer = setInterval(tick, TICK_MS)
  setInterval(saveLive, 2000)
  window.addEventListener('pagehide', saveLive)
  statusSubs.forEach((cb) => cb('live'))
}

// ---- Public provider -------------------------------------------------------

export const simFeed: MarketData = {
  name: 'Sim feed',

  async history(symbol, tf, limit = 1000, endTime) {
    ensureRunning()
    if (external.has(symbol) && remoteHistory) {
      const real = await remoteHistory(symbol, tf, limit, endTime).catch(() => null)
      if (real && real.length) {
        if (endTime === undefined) {
          // Keep the forming bar in step with the live price, and let live trades extend it.
          const q = live.get(symbol)!
          const cur = real[real.length - 1]
          cur.close = q.last
          cur.high = Math.max(cur.high, q.last)
          cur.low = Math.min(cur.low, q.last)
          bars.set(`${symbol}:${tf}`, real.map((c) => ({ ...c })))
        }
        return real
      }
      if (endTime !== undefined) return [] // no fake bars behind real ones
    }
    const arr = series(symbol, tf)
    if (endTime === undefined) return arr.slice(-limit).map((c) => ({ ...c }))
    // Extend further back on demand (scrolling left).
    let idx = arr.findIndex((c) => c.time >= endTime)
    if (idx === -1) idx = arr.length
    if (idx < limit) {
      const first = arr[0]
      const older = generateBack(symbol, tf, first.time - TF_SECONDS[tf], first.open, limit)
      arr.unshift(...older)
      idx += older.length
    }
    return arr.slice(Math.max(0, idx - limit), idx).map((c) => ({ ...c }))
  },

  subscribeBars(symbol, tf, cb) {
    ensureRunning()
    series(symbol, tf)
    const key = `${symbol}:${tf}`
    if (!barSubs.has(key)) barSubs.set(key, new Set())
    barSubs.get(key)!.add(cb)
    return () => barSubs.get(key)?.delete(cb)
  },

  subscribeQuotes(cb) {
    ensureRunning()
    quoteSubs.add(cb)
    live.forEach((q) => cb({ ...q }))
    return () => quoteSubs.delete(cb)
  },

  book(symbol, levels = 30) {
    const ext = external.has(symbol) ? externalBooks.get(symbol) : undefined
    if (ext) return { bids: ext.bids.slice(0, levels), asks: ext.asks.slice(0, levels) }
    const i = inst(symbol)
    const q = live.get(symbol)!
    const slot = Math.floor(Date.now() / 700)
    const size = (price: number, depth: number) => {
      const r = rng(hash(`${symbol}:${price.toFixed(6)}:${slot}`))
      const base = Math.max(3, i.baseVolume * 0.06)
      return Math.max(1, Math.round(base * (0.35 + r() * 1.3) * (1 + depth * 0.07)))
    }
    const bids: [number, number][] = []
    const asks: [number, number][] = []
    for (let d = 0; d < levels; d++) {
      const bp = toTick(symbol, q.bid - d * i.tickSize)
      const ap = toTick(symbol, q.ask + d * i.tickSize)
      bids.push([bp, d === 0 ? q.bidSize : size(bp, d)])
      asks.push([ap, d === 0 ? q.askSize : size(ap, d)])
    }
    return { bids, asks } satisfies Book
  },

  status(cb) {
    statusSubs.add(cb)
    cb(timer ? 'live' : 'connecting')
    return () => statusSubs.delete(cb)
  },
}

// ---- Live feed hooks (used by ./liveFeed.ts) ---------------------------------

export type ExternalUpdate = Partial<Omit<Quote, 'symbol' | 'change' | 'changePct'>> & {
  symbol: string
  tradeSize?: number
  book?: Book
}

/** Apply a real market update. The first one for a contract switches it off simulated prices. */
export function applyExternal(u: ExternalUpdate) {
  const q = live.get(u.symbol)
  if (!q) return
  const first = !external.has(u.symbol)
  external.add(u.symbol)
  if (u.book) externalBooks.set(u.symbol, u.book)
  const { symbol, tradeSize, book: _b, ...fields } = u
  for (const [k, v] of Object.entries(fields)) if (typeof v === 'number' && Number.isFinite(v)) (q as unknown as Record<string, number>)[k] = v
  if (q.ask < q.bid) q.ask = q.bid
  q.change = q.last - q.settle
  q.changePct = q.settle ? (q.change / q.settle) * 100 : 0
  quoteSubs.forEach((cb) => cb({ ...q }))
  const now = Math.floor(Date.now() / 1000)
  // A micro without its own live data follows its full-size contract, as it does on the exchange.
  if (u.last !== undefined)
    for (const [micro, full] of Object.entries(TWIN)) if (full === symbol && !external.has(micro)) applyTrade(micro, q.last, now)
  if (first) {
    // Rebuild charts around the real price; real history replaces them when the chart reloads.
    for (const key of [...bars.keys()]) if (key.startsWith(`${symbol}:`)) bars.delete(key)
    externalListeners.forEach((fn) => fn(symbol))
  } else if (tradeSize && u.last !== undefined) updateBars(symbol, u.last, tradeSize, now)
}

/** Return contracts to simulated prices (live feed lost); they carry on from the last real price. */
export function releaseExternal() {
  if (!external.size) return
  const syms = [...external]
  external.clear()
  externalBooks.clear()
  syms.forEach((s) => externalListeners.forEach((fn) => fn(s)))
}

export const isExternal = (symbol: string) => external.has(symbol)
export const setRemoteHistory = (fn: typeof remoteHistory) => (remoteHistory = fn)
const externalListeners = new Set<(symbol: string) => void>()
/** Called when a contract switches between simulated and real prices (charts reload). */
export function onSourceChange(fn: (symbol: string) => void) {
  externalListeners.add(fn)
  return () => externalListeners.delete(fn)
}

/** The provider the app uses: the sim feed, with real prices injected contract by contract. */
export const marketData: MarketData = simFeed
