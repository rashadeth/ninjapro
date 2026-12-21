import { useEffect, useRef, useState } from 'react'
import { submitOrder } from '../lib/confirm'
import { marketData } from '../lib/feed'
import { fmtPrice, inst, toTick } from '../lib/instruments'
import { formatUsd, type Book } from '../lib/market'
import { useQuote } from '../lib/prices'
import { cancelOrder, unrealized, useSim, type Order, type Side } from '../lib/sim'
import { currentBracket, qtyFor, useTicket } from '../lib/ticket'
import { t as tr } from '../lib/i18n'

const ROWS_EACH_SIDE = 20

/** SuperDOM-style price ladder: one row per tick, click Buy/Sell columns to trade. */
export default function DomLadder({ symbol }: { symbol: string }) {
  const q = useQuote(symbol)
  const s = useSim()
  const t = useTicket()
  const spec = inst(symbol)
  const [book, setBook] = useState<Book | null>(null)
  const [center, setCenter] = useState<number | null>(null)
  const [pnlMode, setPnlMode] = useState<'usd' | 'ticks'>('usd')
  const bodyRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setCenter(null)
    const load = () => setBook(marketData.book(symbol, ROWS_EACH_SIDE + 5))
    load()
    const id = setInterval(load, 250)
    return () => clearInterval(id)
  }, [symbol])

  // Static ladder that re-centres only when price nears the edge (or on demand).
  const last = q?.last
  useEffect(() => {
    if (last === undefined) return
    if (center === null || Math.abs(last - center) / spec.tickSize > ROWS_EACH_SIDE - 4) setCenter(toTick(symbol, last))
  }, [last, center, symbol, spec.tickSize])

  // Rows are symmetric around `center`, so the middle of the scroll range is the centre row.
  useEffect(() => {
    const el = bodyRef.current
    if (el && center !== null) el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
  }, [center])

  // A ladder that was hidden (phone tabs, side-panel tabs) centres itself when it appears.
  useEffect(() => {
    const el = bodyRef.current
    if (!el) return
    let wasHidden = el.clientHeight === 0
    const ro = new ResizeObserver(() => {
      if (wasHidden && el.clientHeight > 0) el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
      wasHidden = el.clientHeight === 0
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const pos = s.positions[symbol]
  const pnl = unrealized(symbol, pos)
  const pnlTicks = pos?.qty && q ? Math.round(((q.last - pos.avg) / spec.tickSize) * Math.sign(pos.qty)) : 0
  const qty = qtyFor(symbol)

  const bidAt = new Map(book?.bids.map(([p, n]) => [p.toFixed(6), n]))
  const askAt = new Map(book?.asks.map(([p, n]) => [p.toFixed(6), n]))
  const maxSize = Math.max(1, ...(book?.bids ?? []).map((x) => x[1]), ...(book?.asks ?? []).map((x) => x[1]))

  const rows: number[] = []
  if (center !== null) for (let k = ROWS_EACH_SIDE; k >= -ROWS_EACH_SIDE; k--) rows.push(toTick(symbol, center + k * spec.tickSize))

  const working = s.orders.filter((o) => o.symbol === symbol && o.state === 'working' && o.price !== undefined)
  const ordersAt = (p: number, side: Side) => working.filter((o) => o.side === side && Math.abs(o.price! - p) < spec.tickSize / 2)

  const place = (side: Side, price: number) => {
    if (!q) return
    const type = side === 'buy' ? (price < q.ask ? 'limit' : 'stop') : price > q.bid ? 'limit' : 'stop'
    submitOrder({ symbol, side, type, qty, price, tif: t.tif, bracket: currentBracket() })
  }

  const cell = (os: Order[], side: Side) =>
    os.length ? (
      <button
        className={`dom-order ${side} ${os[0].role}`}
        title={tr('Click to cancel')}
        onClick={(e) => {
          e.stopPropagation()
          os.forEach((o) => cancelOrder(o.id))
        }}
      >
        {os.reduce((n, o) => n + o.qty, 0)}
        <span>{tr(os[0].role === 'target' ? 'Target' : os[0].role === 'stop' ? (os[0].trailTicks ? 'Trail' : 'Stop') : os[0].type === 'stop' ? 'Stop' : 'Limit')} ×</span>
      </button>
    ) : null

  return (
    <div className="dom">
      <div className="dom-head">
        <span>{tr('Buy')}</span>
        <span>{tr('Bid')}</span>
        <span>{tr('Price')}</span>
        <span>{tr('Ask')}</span>
        <span>{tr('Sell')}</span>
      </div>
      <div className="dom-body" ref={bodyRef}>
        {!q && <div className="dom-empty">{tr('Waiting for market data…')}</div>}
        {rows.map((p) => {
          const key = p.toFixed(6)
          const bid = bidAt.get(key)
          const ask = askAt.get(key)
          const isLast = q && Math.abs(p - q.last) < spec.tickSize / 2
          const isAvg = pos?.qty && Math.abs(p - toTick(symbol, pos.avg)) < spec.tickSize / 2
          const inRange = q && p <= q.high && p >= q.low
          return (
            <div key={key} className={`dom-row ${isLast ? 'last' : ''} ${isAvg ? (pos!.qty > 0 ? 'pos-long' : 'pos-short') : ''}`}>
              <div className="dom-buy" onClick={() => place('buy', p)}>{cell(ordersAt(p, 'buy'), 'buy')}</div>
              <div className="dom-bid">
                {bid !== undefined && (
                  <>
                    <i style={{ width: `${(bid / maxSize) * 100}%` }} />
                    <span>{bid}</span>
                  </>
                )}
              </div>
              <div className={`dom-price ${inRange ? '' : 'out'} ${q && p === q.high ? 'hi' : ''} ${q && p === q.low ? 'lo' : ''}`}>
                {fmtPrice(symbol, p)}
              </div>
              <div className="dom-ask">
                {ask !== undefined && (
                  <>
                    <i style={{ width: `${(ask / maxSize) * 100}%` }} />
                    <span>{ask}</span>
                  </>
                )}
              </div>
              <div className="dom-sell" onClick={() => place('sell', p)}>{cell(ordersAt(p, 'sell'), 'sell')}</div>
            </div>
          )
        })}
      </div>
      <div className="dom-foot">
        <button className="btn-buy" onClick={() => submitOrder({ symbol, side: 'buy', type: 'market', qty, bracket: currentBracket() })}>
          {tr('Buy market')}
        </button>
        <button
          className={`dom-pnl ${pos?.qty ? (pnl >= 0 ? 'up' : 'down') : 'muted'}`}
          onClick={() => setPnlMode((m) => (m === 'usd' ? 'ticks' : 'usd'))}
          title={tr('Switch between $ and ticks')}
        >
          {pos?.qty ? (
            <>
              <small>{pos.qty > 0 ? tr('Long') : tr('Short')} {Math.abs(pos.qty)}</small>
              {pnlMode === 'usd' ? formatUsd(pnl, true) : `${pnlTicks > 0 ? '+' : ''}${pnlTicks} t`}
            </>
          ) : (
            <>
              <small>{tr(qty > 1 ? '{n} lots' : '{n} lot', { n: qty })}</small>{tr('Flat')}
            </>
          )}
        </button>
        <button className="btn-sell" onClick={() => submitOrder({ symbol, side: 'sell', type: 'market', qty, bracket: currentBracket() })}>
          {tr('Sell market')}
        </button>
      </div>
      <button className="dom-center" onClick={() => q && setCenter(toTick(symbol, q.last))}>{tr('Centre')}</button>
    </div>
  )
}
