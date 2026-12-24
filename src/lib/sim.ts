// Simulated futures account (the "Sim" account): orders, fills, positions, P&L,
// day-trading margin, per-contract commissions, OCO brackets, trailing / breakeven
// stops and a daily loss limit. Runs in the browser; saved per user to Supabase (cached in localStorage).
import { t } from './i18n'
import { STORAGE_PREFIX } from './brand'
import { fmtPrice, inst, toTick, tradingDay } from './instruments'
import type { Quote } from './market'
import { onQuote, quote } from './prices'
import { createStore, useStore } from './store'
import { supabase } from './supabase'

export type Side = 'buy' | 'sell'
export type OrderType = 'market' | 'limit' | 'stop'
export type Tif = 'DAY' | 'GTC'
export type OrderState = 'working' | 'filled' | 'cancelled' | 'rejected'
export type OrderRole = 'entry' | 'target' | 'stop'

/** Automatic exits attached to an entry, all in ticks from the fill price. */
export type Bracket = {
  tpTicks?: number
  slTicks?: number
  /** Move the stop to entry + 1 tick once the trade is this many ticks in profit. */
  beTicks?: number
  /** Keep the stop this many ticks behind the best price reached. */
  trailTicks?: number
}

export type Order = {
  id: string
  symbol: string
  side: Side
  type: OrderType
  qty: number // contracts
  price?: number
  tif: Tif
  role: OrderRole
  state: OrderState
  oco?: string
  bracket?: Bracket
  createdAt: number
  doneAt?: number
  fillPrice?: number
  note?: string
  // Stop-loss automation (role 'stop' only)
  entry?: number
  best?: number
  trailTicks?: number
  beTicks?: number
  beDone?: boolean
}

export type Execution = {
  id: string
  orderId: string
  symbol: string
  side: Side
  qty: number
  price: number
  time: number
  realized: number
  commission: number
}

export type Position = { qty: number; avg: number } // contracts: > 0 long, < 0 short

type SimState = {
  startingCash: number
  cash: number // starting cash + realized P&L − commissions
  commissions: number
  realized: number
  positions: Record<string, Position>
  orders: Order[] // newest first
  executions: Execution[] // newest first
  seq: number
  // Trading-day risk tracking
  day: string
  dayRealized: number
  dayCommissions: number
  dailyLossLimit: number // 0 = off
  lockedDay?: string
}

export type Toast = { id: number; text: string; tone: 'buy' | 'sell' | 'info' | 'error' }

const fresh = (startingCash = 50_000, dailyLossLimit = 0): SimState => ({
  startingCash,
  cash: startingCash,
  commissions: 0,
  realized: 0,
  positions: {},
  orders: [],
  executions: [],
  seq: 1,
  day: tradingDay(),
  dayRealized: 0,
  dayCommissions: 0,
  dailyLossLimit,
})

// ---- Saving ----------------------------------------------------------------
// Every change is written to localStorage at once (and marked "dirty"), then saved to the
// user's row in Supabase `sim_accounts` a moment later. On load, the server copy wins unless
// this browser has changes the server hasn't received yet.

export const sim = createStore<SimState>(fresh())
/** `local`: kept in this browser only (the guest account), never sent to Supabase. */
let account: { userId: string; key: string; local?: boolean } | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null
const simKey = (userId: string) => `${STORAGE_PREFIX}-sim-${userId}`
const dirtyKey = (key: string) => `${key}-dirty`

sim.subscribe(() => {
  if (!account) return
  localStorage.setItem(account.key, JSON.stringify(sim.get()))
  if (account.local) return
  localStorage.setItem(dirtyKey(account.key), '1')
  scheduleSave(1500)
})

function scheduleSave(ms: number) {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void flushSim(), ms)
}

/** Saves unsaved sim changes to the server now. Never throws; a failed save retries later. */
export async function flushSim() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = null
  if (!account || account.local || !supabase) return
  const { userId, key } = account
  if (localStorage.getItem(dirtyKey(key)) !== '1') return
  const state = sim.get()
  const { error } = await supabase.from('sim_accounts').upsert({ user_id: userId, state })
  if (error) {
    console.warn('Sim account not saved yet', error)
    if (account?.key === key) scheduleSave(15_000)
    return
  }
  // Clean only if nothing changed while the request was out.
  if (localStorage.getItem(key) === JSON.stringify(state)) localStorage.removeItem(dirtyKey(key))
}

if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && void flushSim())

/** Open the signed-in user's sim account (creating it with `startingCash` if new).
 *  `local`: keep it in this browser only (the guest account). */
export function loadAccount(userId: string, startingCash: number, local = false) {
  void flushSim() // the previous account's pending changes
  account = null
  const key = simKey(userId)
  let state = fresh(startingCash)
  try {
    const raw = localStorage.getItem(key)
    if (raw) state = { ...state, ...JSON.parse(raw) }
  } catch {
    // corrupt data: start fresh
  }
  sim.set(rollDay(state))
  account = { userId, key, local }
  if (local || !supabase) return

  void supabase
    .from('sim_accounts')
    .select('state')
    .eq('user_id', userId)
    .maybeSingle<{ state: Partial<SimState> }>()
    .then(({ data, error }) => {
      if (account?.key !== key || error) return // switched account, or offline: keep the local copy
      if (localStorage.getItem(dirtyKey(key)) === '1' || !data) {
        // Local changes the server hasn't seen (or no server copy yet): send ours.
        localStorage.setItem(dirtyKey(key), '1')
        void flushSim()
        return
      }
      account = null
      sim.set(rollDay({ ...fresh(startingCash), ...data.state }))
      localStorage.setItem(key, JSON.stringify(sim.get()))
      account = { userId, key }
    })
}

export function unloadAccount() {
  void flushSim()
  account = null
  sim.set(fresh())
}

/** Drops this browser's copy of a user's sim account (after the account is deleted). */
export function forgetSim(userId: string) {
  const key = simKey(userId)
  if (account?.key === key) account = null
  localStorage.removeItem(key)
  localStorage.removeItem(dirtyKey(key))
}

export const toasts = createStore<Toast[]>([])
let toastId = 1
export function notify(text: string, tone: Toast['tone'] = 'info') {
  const id = toastId++
  toasts.set((t) => [...t.slice(-3), { id, text, tone }])
  setTimeout(() => toasts.set((t) => t.filter((x) => x.id !== id)), 4500)
}

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)
const nextId = (s: SimState, prefix: string) => `${prefix}${s.seq}`
const sideWord = (s: Side) => t(s === 'buy' ? 'Bought' : 'Sold')
const typeWord = (o: OrderType) => t(o === 'market' ? 'market' : o === 'limit' ? 'limit' : 'stop')

function rollDay(s: SimState): SimState {
  const today = tradingDay()
  if (s.day === today) return s
  return { ...s, day: today, dayRealized: 0, dayCommissions: 0, lockedDay: s.lockedDay === today ? today : undefined }
}

// ---- Derived numbers -------------------------------------------------------

export function unrealized(symbol: string, p: Position | undefined) {
  const q = quote(symbol)
  if (!p || !p.qty || !q) return 0
  return p.qty * (q.last - p.avg) * inst(symbol).pointValue
}

export function accountSummary(s: SimState) {
  let open = 0
  let marginUsed = 0
  let contracts = 0
  for (const [sym, p] of Object.entries(s.positions)) {
    if (!p.qty) continue
    open += unrealized(sym, p)
    marginUsed += Math.abs(p.qty) * inst(sym).dayMargin
    contracts += Math.abs(p.qty)
  }
  const equity = s.cash + open
  const dayPnl = s.dayRealized - s.dayCommissions + open
  return {
    startingCash: s.startingCash,
    cash: s.cash,
    open,
    realized: s.realized,
    commissions: s.commissions,
    equity,
    marginUsed,
    excess: equity - marginUsed,
    contracts,
    dayPnl,
    dailyLossLimit: s.dailyLossLimit,
    lossLimitLeft: s.dailyLossLimit ? s.dailyLossLimit + dayPnl : Infinity,
    locked: s.lockedDay === tradingDay(),
    totalPnl: equity - s.startingCash,
  }
}

/** How many more contracts of `symbol` the account can afford at day margin. */
export function maxContracts(symbol: string) {
  const sum = accountSummary(sim.get())
  return Math.max(0, Math.floor(sum.excess / inst(symbol).dayMargin))
}

// ---- Core fill logic -------------------------------------------------------

function applyFill(s: SimState, order: Order, price: number): SimState {
  const spec = inst(order.symbol)
  const d = order.side === 'buy' ? order.qty : -order.qty
  const pos = s.positions[order.symbol] ?? { qty: 0, avg: 0 }
  let { qty, avg } = pos
  let realized = 0

  if (qty === 0 || sign(qty) === sign(d)) {
    avg = (Math.abs(qty) * avg + Math.abs(d) * price) / (Math.abs(qty) + Math.abs(d))
    qty += d
  } else {
    const closing = Math.min(Math.abs(d), Math.abs(qty))
    realized = closing * (price - avg) * sign(qty) * spec.pointValue
    const before = qty
    qty += d
    if (qty === 0) avg = 0
    else if (sign(qty) !== sign(before)) avg = price
  }

  const commission = Math.abs(d) * spec.commission
  const now = Date.now()
  const exec: Execution = {
    id: nextId(s, 'X'),
    orderId: order.id,
    symbol: order.symbol,
    side: order.side,
    qty: order.qty,
    price,
    time: now,
    realized,
    commission,
  }

  let orders = s.orders.map((o) =>
    o.id === order.id ? { ...o, state: 'filled' as const, fillPrice: price, doneAt: now } : o,
  )
  if (order.oco) {
    orders = orders.map((o) =>
      o.oco === order.oco && o.id !== order.id && o.state === 'working'
        ? { ...o, state: 'cancelled' as const, doneAt: now, note: 'OCO' }
        : o,
    )
  }
  // Flat or flipped: leftover exits for this contract no longer protect anything.
  if (qty === 0 || sign(qty) !== sign(pos.qty || qty)) {
    orders = orders.map((o) =>
      o.symbol === order.symbol && o.role !== 'entry' && o.state === 'working' && o.id !== order.id
        ? { ...o, state: 'cancelled' as const, doneAt: now, note: 'Position closed' }
        : o,
    )
  }

  let next: SimState = {
    ...s,
    seq: s.seq + 1,
    cash: s.cash + realized - commission,
    realized: s.realized + realized,
    commissions: s.commissions + commission,
    dayRealized: s.dayRealized + realized,
    dayCommissions: s.dayCommissions + commission,
    positions: { ...s.positions, [order.symbol]: { qty, avg } },
    orders,
    executions: [exec, ...s.executions].slice(0, 1000),
  }

  // Attach exits to an entry that opened or added to a position.
  const added = qty !== 0 && sign(qty) === sign(d)
  if (order.role === 'entry' && order.bracket && added) {
    const { tpTicks, beTicks, trailTicks } = order.bracket
    const slTicks = order.bracket.slTicks || trailTicks
    const exitSide: Side = order.side === 'buy' ? 'sell' : 'buy'
    const dir = order.side === 'buy' ? 1 : -1
    const oco = `OCO${next.seq}`
    const make = (role: OrderRole, type: OrderType, px: number): Order => {
      const o: Order = {
        id: nextId(next, 'O'),
        symbol: order.symbol,
        side: exitSide,
        type,
        qty: order.qty,
        price: toTick(order.symbol, px),
        tif: 'GTC',
        role,
        state: 'working',
        oco,
        createdAt: now,
      }
      next = { ...next, seq: next.seq + 1 }
      return o
    }
    const exits: Order[] = []
    if (tpTicks) exits.push(make('target', 'limit', price + dir * tpTicks * spec.tickSize))
    if (slTicks) {
      const stop = make('stop', 'stop', price - dir * slTicks * spec.tickSize)
      stop.entry = price
      stop.best = price
      if (trailTicks) stop.trailTicks = trailTicks
      if (beTicks) stop.beTicks = beTicks
      exits.push(stop)
    }
    if (exits.length === 1) delete exits[0].oco
    next = { ...next, orders: [...exits, ...next.orders] }
  }
  return next
}

function fill(order: Order, price: number) {
  sim.set((s) => applyFill(s, order, price))
  const x = sim.get().executions[0]
  const label =
    order.role === 'target'
      ? 'Target hit · {action} {qty} {symbol} @ {price}'
      : order.role === 'stop'
        ? 'Stop hit · {action} {qty} {symbol} @ {price}'
        : 'Filled · {action} {qty} {symbol} @ {price}'
  const vars = { action: sideWord(order.side), qty: order.qty, symbol: order.symbol, price: fmtPrice(order.symbol, price) }
  notify(
    `${t(label, vars)}${
      x?.realized ? ` · ${x.realized >= 0 ? '+' : '−'}$${Math.abs(x.realized).toFixed(2)}` : ''
    }`,
    order.side,
  )
}

/**
 * Move protective stops as price moves in the trade's favour. Breakeven puts the stop at
 * entry + 1 tick once profit reaches beTicks; trailing keeps it trailTicks behind the best
 * price. Stops only ever move in the trade's favour.
 */
function adjustStops(q: Quote) {
  const spec = inst(q.symbol)
  const messages: string[] = []
  let changed = false
  const orders = sim.get().orders.map((o) => {
    if (o.state !== 'working' || o.symbol !== q.symbol || o.role !== 'stop' || o.entry === undefined) return o
    if (!o.trailTicks && !(o.beTicks && !o.beDone)) return o
    const dir = o.side === 'sell' ? 1 : -1
    const best = dir > 0 ? Math.max(o.best ?? o.entry, q.last) : Math.min(o.best ?? o.entry, q.last)
    let stop = o.price!
    let beDone = o.beDone
    const better = (p: number) => (dir > 0 ? p > stop : p < stop)

    const be = toTick(q.symbol, o.entry + dir * spec.tickSize)
    const profitTicks = (dir * (q.last - o.entry)) / spec.tickSize
    if (o.beTicks && !beDone && profitTicks >= o.beTicks && dir * (q.last - be) > 0) {
      beDone = true
      if (better(be)) {
        stop = be
        messages.push(t('Stop moved to breakeven +1 · {symbol} @ {price}', { symbol: q.symbol, price: fmtPrice(q.symbol, be) }))
      }
    }
    if (o.trailTicks) {
      const trail = toTick(q.symbol, best - dir * o.trailTicks * spec.tickSize)
      if (better(trail)) stop = trail
    }
    if (stop === o.price && best === o.best && beDone === o.beDone) return o
    changed = true
    return { ...o, price: stop, best, beDone }
  })
  if (changed) sim.set((s) => ({ ...s, orders }))
  messages.forEach((m) => notify(m, 'info'))
}

/** Fill working orders the market reaches. Buys fill at the ask, sells at the bid. */
function matchOrders(q: Quote) {
  adjustStops(q)
  for (const o of sim.get().orders) {
    if (o.state !== 'working' || o.symbol !== q.symbol || o.price === undefined) continue
    let fillAt: number | null = null
    if (o.type === 'limit') {
      if (o.side === 'buy' && (q.ask <= o.price || q.last < o.price)) fillAt = Math.min(o.price, q.ask)
      if (o.side === 'sell' && (q.bid >= o.price || q.last > o.price)) fillAt = Math.max(o.price, q.bid)
    } else {
      if (o.side === 'buy' && q.last >= o.price) fillAt = Math.max(q.ask, o.price)
      if (o.side === 'sell' && q.last <= o.price) fillAt = Math.min(q.bid, o.price)
    }
    const live = sim.get().orders.find((x) => x.id === o.id)
    if (fillAt !== null && live?.state === 'working') fill(live, fillAt)
  }
}

function checkLossLimit() {
  const s = sim.get()
  if (!account || !s.dailyLossLimit || s.lockedDay === tradingDay()) return
  const sum = accountSummary(s)
  if (sum.dayPnl > -s.dailyLossLimit) return
  sim.set((st) => ({ ...st, lockedDay: tradingDay() }))
  flattenAll(true)
  notify(t('Daily loss limit of {amount} reached · positions closed, trading paused until the next session', { amount: `$${s.dailyLossLimit.toLocaleString()}` }), 'error')
}

onQuote((q) => {
  if (!account) return
  if (sim.get().day !== tradingDay()) sim.set(rollDay)
  matchOrders(q)
  checkLossLimit()
})

// ---- Actions ---------------------------------------------------------------

export type NewOrder = {
  symbol: string
  side: Side
  type: OrderType
  qty: number
  price?: number
  tif?: Tif
  bracket?: Bracket
}

export function placeOrder(input: NewOrder, opts: { closing?: boolean } = {}): Order | null {
  const spec = inst(input.symbol)
  const q = quote(input.symbol)
  const qty = Math.floor(input.qty)
  const reject = (why: string) => {
    notify(t('Rejected · {reason}', { reason: why }), 'error')
    return null
  }
  if (!spec) return reject(t('unknown contract'))
  if (!(qty >= 1)) return reject(t('quantity must be at least 1 contract'))
  if (!q) return reject(t('no market data yet'))
  if (input.type !== 'market' && !(input.price && input.price > 0)) return reject(t('enter a price'))

  const s = sim.get()
  if (!opts.closing && s.lockedDay === tradingDay())
    return reject(t('daily loss limit reached, trading resumes next session'))

  // Day-margin check on contracts this order could add.
  const pos = s.positions[input.symbol]?.qty ?? 0
  const after = pos + (input.side === 'buy' ? qty : -qty)
  const adding = Math.max(0, Math.abs(after) - Math.abs(pos))
  if (adding > 0 && adding > maxContracts(input.symbol)) {
    const n = maxContracts(input.symbol)
    return reject(t('not enough margin · {n} more {root} contracts allowed ({amount} each)', { n, root: spec.root, amount: `$${spec.dayMargin.toLocaleString()}` }))
  }

  const order: Order = {
    id: nextId(s, 'O'),
    symbol: input.symbol,
    side: input.side,
    type: input.type,
    qty,
    price: input.price !== undefined ? toTick(input.symbol, input.price) : undefined,
    tif: input.tif ?? 'DAY',
    role: 'entry',
    state: 'working',
    bracket: input.bracket,
    createdAt: Date.now(),
  }
  sim.set((st) => ({ ...st, seq: st.seq + 1, orders: [order, ...st.orders] }))

  if (input.type === 'market') fill(order, input.side === 'buy' ? q.ask : q.bid)
  else {
    notify(t('Working · {action} {qty} {symbol} {type} @ {price}', { action: t(input.side === 'buy' ? 'Buy' : 'Sell'), qty, symbol: order.symbol, type: typeWord(order.type), price: fmtPrice(order.symbol, order.price!) }))
    matchOrders(q)
  }
  return order
}

export function cancelOrder(id: string) {
  sim.set((s) => ({
    ...s,
    orders: s.orders.map((o) => (o.id === id && o.state === 'working' ? { ...o, state: 'cancelled' as const, doneAt: Date.now() } : o)),
  }))
}

export function cancelAll(symbol?: string) {
  sim.set((s) => ({
    ...s,
    orders: s.orders.map((o) =>
      o.state === 'working' && (!symbol || o.symbol === symbol) ? { ...o, state: 'cancelled' as const, doneAt: Date.now() } : o,
    ),
  }))
}

export function modifyOrder(id: string, price: number) {
  const o = sim.get().orders.find((x) => x.id === id)
  if (!o) return
  sim.set((s) => ({
    ...s,
    orders: s.orders.map((x) => (x.id === id && x.state === 'working' ? { ...x, price: toTick(x.symbol, price) } : x)),
  }))
  const q = quote(o.symbol)
  if (q) matchOrders(q)
}

/** Close the position at market and cancel its working orders. */
export function flatten(symbol: string, quiet = false) {
  cancelAll(symbol)
  const qty = sim.get().positions[symbol]?.qty ?? 0
  if (!qty) return
  placeOrder({ symbol, side: qty > 0 ? 'sell' : 'buy', type: 'market', qty: Math.abs(qty) }, { closing: true })
  if (!quiet) return
}

export function flattenAll(quiet = false) {
  for (const [sym, p] of Object.entries(sim.get().positions)) if (p.qty) flatten(sym, quiet)
  cancelAll()
}

/** Flip long ↔ short at market with the same size. */
export function reverse(symbol: string) {
  const qty = sim.get().positions[symbol]?.qty ?? 0
  if (!qty) return
  cancelAll(symbol)
  placeOrder({ symbol, side: qty > 0 ? 'sell' : 'buy', type: 'market', qty: Math.abs(qty) * 2 })
}

export function setDailyLossLimit(limit: number) {
  sim.set((s) => ({ ...s, dailyLossLimit: Math.max(0, Math.round(limit)) }))
}

export function resetAccount(startingCash?: number) {
  const s = sim.get()
  sim.set(fresh(startingCash ?? s.startingCash, s.dailyLossLimit))
  notify(t('Sim account reset to {amount}', { amount: `$${(startingCash ?? s.startingCash).toLocaleString()}` }), 'info')
}

// ---- Hooks -----------------------------------------------------------------

export const useSim = () => useStore(sim, (s) => s)
export const useToasts = () => useStore(toasts, (t) => t)

/** Add money to the sim account. Counts as funding, not profit, so P&L is unchanged. */
export function deposit(amount: number) {
  const a = Math.round(amount * 100) / 100
  if (!(a > 0)) return
  sim.set((s) => ({ ...s, cash: s.cash + a, startingCash: s.startingCash + a }))
}
