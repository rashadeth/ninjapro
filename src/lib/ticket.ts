// Order-entry settings shared by the order ticket, DOM ladder and chart menu.
// Futures traders think in contracts and ticks, so exits are set in ticks.
import { STORAGE_PREFIX } from './brand'
import type { Bracket, Tif } from './sim'
import { createStore, useStore } from './store'

type TicketState = {
  qty: Record<string, number> // contracts, per symbol
  tif: Tif
  tpOn: boolean
  slOn: boolean
  tpTicks: number
  slTicks: number
  beOn: boolean
  beTicks: number
  trailOn: boolean
  trailTicks: number
}

const KEY = `${STORAGE_PREFIX}-ticket-v2`
const initial: TicketState = {
  qty: {},
  tif: 'DAY',
  tpOn: true,
  slOn: true,
  tpTicks: 16,
  slTicks: 8,
  beOn: false,
  beTicks: 8,
  trailOn: false,
  trailTicks: 8,
}

export const ticket = createStore<TicketState>(
  (() => {
    try {
      return { ...initial, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
    } catch {
      return initial
    }
  })(),
)
ticket.subscribe(() => localStorage.setItem(KEY, JSON.stringify(ticket.get())))

export const useTicket = () => useStore(ticket, (s) => s)

export const qtyFor = (symbol: string) => ticket.get().qty[symbol] || 1

export const setQty = (symbol: string, q: number) =>
  ticket.set((s) => ({ ...s, qty: { ...s.qty, [symbol]: Math.max(1, Math.floor(q) || 1) } }))

export function currentBracket(): Bracket | undefined {
  const s = ticket.get()
  const b: Bracket = {}
  if (s.tpOn && s.tpTicks > 0) b.tpTicks = Math.round(s.tpTicks)
  if (s.slOn && s.slTicks > 0) b.slTicks = Math.round(s.slTicks)
  if (s.trailOn && s.trailTicks > 0) b.trailTicks = Math.round(s.trailTicks)
  // Breakeven moves an existing stop, so it needs a stop loss or a trailing stop.
  if (s.beOn && s.beTicks > 0 && (b.slTicks || b.trailTicks)) b.beTicks = Math.round(s.beTicks)
  return b.tpTicks || b.slTicks || b.trailTicks ? b : undefined
}
