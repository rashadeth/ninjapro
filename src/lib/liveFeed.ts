// Connects the site to the NinjaPro price server (server/feed_server.py), which relays real
// CME Globex prices from Databento. Contracts switch from simulated to real prices as soon as
// real data for them arrives, and fall back to simulated prices if the connection is lost.
import { useEffect, useState } from 'react'
import { applyExternal, onSourceChange, releaseExternal, setRemoteHistory } from './feed'
import { INSTRUMENTS } from './instruments'
import type { Candle, Timeframe } from './market'
import { createStore, useStore } from './store'

/** Where prices come from right now. */
export type FeedSource =
  | { state: 'sim'; reason: 'not-configured' | 'no-key' | 'offline' | 'error'; message?: string }
  | { state: 'connecting' }
  /** delayMin: how many minutes behind the market the server sends prices (0 = real-time). */
  | { state: 'live'; message?: string; delayMin: number }

const URL_BASE: string = (import.meta.env.VITE_FEED_URL as string | undefined) ?? (import.meta.env.DEV ? 'http://127.0.0.1:8787' : '')

export const feedSource = createStore<FeedSource>(URL_BASE ? { state: 'connecting' } : { state: 'sim', reason: 'not-configured' })
export const useFeedSource = () => useStore(feedSource, (s) => s)

type ServerMsg =
  | { type: 'status'; state: 'live' | 'connecting' | 'reconnecting' | 'no-key' | 'error'; message?: string; delay?: number }
  | ({ type: 'quote'; symbol: string } & Record<string, number | string>)
  | { type: 'book'; symbol: string; bids: [number, number][]; asks: [number, number][] }

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)

function handle(m: ServerMsg) {
  if (m.type === 'status') {
    if (m.state === 'live') feedSource.set({ state: 'live', message: m.message, delayMin: Math.round((m.delay ?? 0) / 60) })
    else if (m.state === 'no-key') feedSource.set({ state: 'sim', reason: 'no-key', message: m.message })
    else if (m.state === 'error') feedSource.set({ state: 'sim', reason: 'error', message: m.message })
    else feedSource.set({ state: 'connecting' })
    if (m.state !== 'live') releaseExternal()
    return
  }
  if (feedSource.get().state !== 'live') return
  if (m.type === 'book') {
    applyExternal({ symbol: m.symbol, book: { bids: m.bids, asks: m.asks } })
    return
  }
  // Ignore updates until a contract has a real price to show.
  const last = num(m.last)
  const bid = num(m.bid)
  const ask = num(m.ask)
  if (last === undefined && bid === undefined) return
  applyExternal({
    symbol: m.symbol,
    last: last ?? (bid !== undefined && ask !== undefined ? (bid + ask) / 2 : bid),
    lastSize: num(m.lastSize),
    tradeSize: num(m.tradeSize),
    bid,
    ask,
    bidSize: num(m.bidSize),
    askSize: num(m.askSize),
    open: num(m.open),
    high: num(m.high),
    low: num(m.low),
    settle: num(m.settle),
    volume: num(m.volume),
  })
}

async function remoteHistory(symbol: string, tf: Timeframe, limit: number, endTime?: number): Promise<Candle[] | null> {
  const q = new URLSearchParams({ symbol, tf, limit: String(limit) })
  if (endTime !== undefined) q.set('end', String(endTime))
  const r = await fetch(`${URL_BASE}/history?${q}`)
  if (!r.ok) return null
  return (await r.json()) as Candle[]
}

let started = false
export function startLiveFeed() {
  if (started || !URL_BASE) return
  started = true
  setRemoteHistory(remoteHistory)
  let delay = 1000
  const connect = () => {
    const ws = new WebSocket(`${URL_BASE.replace(/^http/, 'ws')}/ws`)
    ws.onopen = () => {
      delay = 1000
      ws.send(JSON.stringify({ type: 'subscribe', symbols: INSTRUMENTS.map((i) => i.symbol) }))
    }
    ws.onmessage = (e) => {
      try {
        const msgs = JSON.parse(e.data as string) as ServerMsg[]
        msgs.forEach(handle)
      } catch {
        // ignore malformed messages
      }
    }
    ws.onclose = () => {
      // Server not running or connection lost: keep trading on simulated prices and retry.
      if (feedSource.get().state !== 'sim' || (feedSource.get() as { reason?: string }).reason !== 'no-key')
        feedSource.set({ state: 'sim', reason: 'offline' })
      releaseExternal()
      setTimeout(connect, delay)
      delay = Math.min(delay * 2, 30_000)
    }
  }
  connect()
}

/** Bumps when a contract switches between simulated and real prices, so charts reload. */
export function useSourceVersion(symbol: string) {
  const [v, setV] = useState(0)
  useEffect(() => {
    const off = onSourceChange((s) => {
      if (s === symbol) setV((x) => x + 1)
    })
    return () => {
      off()
    }
  }, [symbol])
  return v
}
