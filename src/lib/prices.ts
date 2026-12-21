// Live quotes for every contract, shared by the screens and the sim engine.
import { marketData } from './feed'
import type { FeedStatus, Quote } from './market'
import { createStore, useStore } from './store'

/** Screen-facing store, refreshed at most every 200 ms to keep rendering light. */
export const quoteStore = createStore<Record<string, Quote>>({})
export const feedStatus = createStore<FeedStatus>('connecting')

const latest: Record<string, Quote> = {}
const listeners = new Set<(q: Quote) => void>()

/** Engine hook: called on every quote, unthrottled. */
export function onQuote(fn: (q: Quote) => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

let started = false
let dirty = false
export function startQuotes() {
  if (started) return
  started = true
  marketData.status((s) => feedStatus.set(s))
  marketData.subscribeQuotes((q) => {
    latest[q.symbol] = q
    dirty = true
    listeners.forEach((fn) => fn(q))
  })
  setInterval(() => {
    if (!dirty) return
    dirty = false
    quoteStore.set({ ...latest })
  }, 200)
}

export const quote = (symbol: string): Quote | undefined => latest[symbol]
export const lastPrice = (symbol: string) => latest[symbol]?.last

export const useQuote = (symbol: string) => useStore(quoteStore, (s) => s[symbol])
export const useQuotes = () => useStore(quoteStore, (s) => s)
export const useFeedStatus = () => useStore(feedStatus, (s) => s)
