// Market data types, the provider interface, and number formatting.
//
// The app talks to market data only through `MarketData` (implemented today by the
// simulated feed in ./feed.ts). A real futures feed — Rithmic, CQG, Databento, or a
// broker API such as Tradovate — is added by writing another implementation of this
// interface; nothing else in the app needs to change.

export type Candle = {
  time: number // bar open time, unix seconds
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type Quote = {
  symbol: string
  last: number
  lastSize: number
  bid: number
  ask: number
  bidSize: number
  askSize: number
  open: number
  high: number
  low: number
  settle: number // previous session's settlement
  change: number // vs settle
  changePct: number
  volume: number // contracts this session
}

export type Book = { bids: [number, number][]; asks: [number, number][] } // [price, contracts], best first

export const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1d', '1w'] as const
export type Timeframe = (typeof TIMEFRAMES)[number]
export const TF_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1h': 3600,
  '4h': 14_400,
  '1d': 86_400,
  '1w': 604_800,
}

export type FeedStatus = 'connecting' | 'live' | 'reconnecting'

export interface MarketData {
  readonly name: string
  /** Up to `limit` bars ending before `endTime` (unix s) if given, oldest first. */
  history(symbol: string, tf: Timeframe, limit?: number, endTime?: number): Promise<Candle[]>
  /** Live updates to the forming bar. Returns an unsubscribe function. */
  subscribeBars(symbol: string, tf: Timeframe, cb: (c: Candle) => void): () => void
  /** Top-of-book and session stats for every listed contract. */
  subscribeQuotes(cb: (q: Quote) => void): () => void
  /** Market depth (DOM) snapshot. */
  book(symbol: string, levels?: number): Book
  status(cb: (s: FeedStatus) => void): () => void
}

export const formatCompact = (n: number) => n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 })

export const formatUsd = (n: number, signed = false) => {
  if (Math.abs(n) < 0.005) n = 0
  return `${signed ? (n > 0 ? '+' : n < 0 ? '−' : '') : n < 0 ? '−' : ''}$${Math.abs(n).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export const formatInt = (n: number) => n.toLocaleString('en-US')
