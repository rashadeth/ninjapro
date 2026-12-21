import { useState } from 'react'
import { submitOrder } from '../lib/confirm'
import { fmtChange, fmtPrice, inst, toTick } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { useQuote } from '../lib/prices'
import { cancelAll, flatten, maxContracts, reverse, unrealized, useSim, type OrderType, type Side } from '../lib/sim'
import { currentBracket, qtyFor, setQty, ticket, useTicket } from '../lib/ticket'
import { t as tr } from '../lib/i18n'

type Props = { symbol: string; onDone?: () => void }

/** Order entry: the platform's "Chart Trader" panel. */
export default function OrderTicket({ symbol, onDone }: Props) {
  const t = useTicket()
  const q = useQuote(symbol)
  const s = useSim()
  const spec = inst(symbol)
  const [type, setType] = useState<OrderType>('market')
  const [priceText, setPriceText] = useState('')
  const [lastSymbol, setLastSymbol] = useState(symbol)

  if (symbol !== lastSymbol) {
    setLastSymbol(symbol)
    setPriceText('')
  }

  const qty = qtyFor(symbol)
  const pos = s.positions[symbol]
  const pnl = unrealized(symbol, pos)
  const working = s.orders.filter((o) => o.symbol === symbol && o.state === 'working').length
  const price = parseFloat(priceText)
  const room = maxContracts(symbol)
  const tickUsd = (ticks: number) => formatUsd(ticks * spec.tickValue * qty)

  const submit = async (side: Side) => {
    const o = await submitOrder({
      symbol,
      side,
      type,
      qty,
      price: type === 'market' ? undefined : price,
      tif: t.tif,
      bracket: currentBracket(),
    })
    if (o) onDone?.()
  }

  const useMarket = () => q && setPriceText(String(q.last))
  const nudgePrice = (ticks: number) => {
    const base = Number.isFinite(price) ? price : (q?.last ?? 0)
    setPriceText(String(toTick(symbol, base + ticks * spec.tickSize)))
  }

  return (
    <div className="ticket">
      <div className="ticket-head">
        <div>
          <div className="ticket-sym">
            {symbol}
            <span>{spec.month}</span>
          </div>
          <div className="muted small">{spec.name}</div>
        </div>
        <div className="ticket-quote">
          <div className={`ticket-last ${(q?.change ?? 0) >= 0 ? 'up' : 'down'}`}>{q ? fmtPrice(symbol, q.last) : '—'}</div>
          <div className="muted small">{q ? fmtChange(symbol, q.change) : ''}</div>
        </div>
      </div>

      <div className="bidask">
        <div className="bid">
          <span>{tr('Bid')}</span>
          <b>{q ? fmtPrice(symbol, q.bid) : '—'}</b>
          <small>{q?.bidSize ?? ''}</small>
        </div>
        <div className="ask">
          <span>{tr('Ask')}</span>
          <b>{q ? fmtPrice(symbol, q.ask) : '—'}</b>
          <small>{q?.askSize ?? ''}</small>
        </div>
      </div>

      <div className="seg seg-full" role="group" aria-label={tr('Order type')}>
        {(['market', 'limit', 'stop'] as OrderType[]).map((ot) => (
          <button
            key={ot}
            className={type === ot ? 'on' : ''}
            onClick={() => {
              setType(ot)
              if (ot !== 'market' && !priceText) useMarket()
            }}
          >
            {tr(ot[0].toUpperCase() + ot.slice(1))}
          </button>
        ))}
      </div>

      <div className="field-row">
        <label className="field">
          <span>{tr('Contracts')}</span>
          <div className="stepper">
            <button onClick={() => setQty(symbol, qty - 1)} aria-label={tr('One contract fewer')}>−</button>
            <input type="number" inputMode="numeric" min={1} step={1} value={qty} onChange={(e) => setQty(symbol, parseInt(e.target.value))} />
            <button onClick={() => setQty(symbol, qty + 1)} aria-label={tr('One contract more')}>+</button>
          </div>
        </label>
        <label className="field tif">
          <span>TIF</span>
          <select value={t.tif} onChange={(e) => ticket.set((x) => ({ ...x, tif: e.target.value as 'DAY' | 'GTC' }))}>
            <option value="DAY">{tr('Day')}</option>
            <option value="GTC">GTC</option>
          </select>
        </label>
      </div>
      <div className="qty-presets">
        {[1, 2, 3, 5, 10].map((n) => (
          <button key={n} className={qty === n ? 'on' : ''} onClick={() => setQty(symbol, n)}>
            {n}
          </button>
        ))}
        <span className="muted small">
          Margin {formatUsd(spec.dayMargin * qty)} · room for {room}
        </span>
      </div>

      {type !== 'market' && (
        <label className="field">
          <span>{type === 'limit' ? tr('Limit price') : tr('Stop price')}</span>
          <div className="stepper">
            <button onClick={() => nudgePrice(-1)} aria-label={tr('One tick lower')}>−</button>
            <input type="number" inputMode="decimal" step={spec.tickSize} value={priceText} onChange={(e) => setPriceText(e.target.value)} />
            <button onClick={() => nudgePrice(1)} aria-label={tr('One tick higher')}>+</button>
          </div>
          <button className="link small" onClick={useMarket}>
            {tr('Use last')} ({q ? fmtPrice(symbol, q.last) : '—'})
          </button>
        </label>
      )}

      <div className="bracket">
        <div className="bracket-title">
          {tr('ATM · automatic exits')} <span className="muted">{tr('in ticks')}</span>
        </div>
        <BracketRow label="Profit target" value={t.tpTicks} usd={tickUsd(t.tpTicks)} on={t.tpOn} tone="up"
          onToggle={() => ticket.set((x) => ({ ...x, tpOn: !x.tpOn }))} onValue={(v) => ticket.set((x) => ({ ...x, tpTicks: v }))} />
        <BracketRow label="Stop loss" value={t.slTicks} usd={tickUsd(t.slTicks)} on={t.slOn} tone="down"
          onToggle={() => ticket.set((x) => ({ ...x, slOn: !x.slOn }))} onValue={(v) => ticket.set((x) => ({ ...x, slTicks: v }))} />
        <BracketRow label="Trailing stop" value={t.trailTicks} usd={tickUsd(t.trailTicks)} on={t.trailOn} tone="trail"
          help={tr('Follows price this many ticks behind')}
          onToggle={() => ticket.set((x) => ({ ...x, trailOn: !x.trailOn }))} onValue={(v) => ticket.set((x) => ({ ...x, trailTicks: v }))} />
        <BracketRow label="Breakeven" value={t.beTicks} usd={tickUsd(t.beTicks)} on={t.beOn} tone="trail" prefix="+"
          disabled={!t.slOn && !t.trailOn}
          help={t.slOn || t.trailOn ? tr('Stop → entry +1 tick after this profit') : tr('Turn on a stop first')}
          onToggle={() => ticket.set((x) => ({ ...x, beOn: !x.beOn }))} onValue={(v) => ticket.set((x) => ({ ...x, beTicks: v }))} />
      </div>

      <div className="buy-sell">
        <button className="btn-buy" onClick={() => submit('buy')}>
          <span>{tr(type === 'market' ? 'Buy market' : type === 'limit' ? 'Buy limit' : 'Buy stop')}</span>
          <small>{type === 'market' && q ? `@ ${fmtPrice(symbol, q.ask)}` : tr(qty > 1 ? '{n} contracts' : '{n} contract', { n: qty })}</small>
        </button>
        <button className="btn-sell" onClick={() => submit('sell')}>
          <span>{tr(type === 'market' ? 'Sell market' : type === 'limit' ? 'Sell limit' : 'Sell stop')}</span>
          <small>{type === 'market' && q ? `@ ${fmtPrice(symbol, q.bid)}` : tr(qty > 1 ? '{n} contracts' : '{n} contract', { n: qty })}</small>
        </button>
      </div>

      <div className={`position-box ${pos?.qty ? (pos.qty > 0 ? 'long' : 'short') : ''}`}>
        {pos?.qty ? (
          <>
            <div>
              <b>{pos.qty > 0 ? tr('Long') : tr('Short')} {Math.abs(pos.qty)}</b>
              <span className="muted"> @ {fmtPrice(symbol, pos.avg)}</span>
              {q && (
                <div className="muted small">
                  {tr('{n} ticks', { n: Math.round(((q.last - pos.avg) / spec.tickSize) * Math.sign(pos.qty)) })}
                </div>
              )}
            </div>
            <div className={pnl >= 0 ? 'up' : 'down'}>{formatUsd(pnl, true)}</div>
          </>
        ) : (
          <div className="muted">{tr('Flat · no position in {root}', { root: spec.root })}</div>
        )}
      </div>

      <div className="ticket-actions">
        <button disabled={!pos?.qty} onClick={() => flatten(symbol)}>{tr('Flatten')}</button>
        <button disabled={!pos?.qty} onClick={() => reverse(symbol)}>{tr('Reverse')}</button>
        <button disabled={!working} onClick={() => cancelAll(symbol)}>{working ? `${tr('Cancel')} (${working})` : tr('Cancel all')}</button>
      </div>

      <div className="spec-card">
        <div><span>{tr('Tick')}</span><b>{fmtPrice(symbol, spec.tickSize)} = {formatUsd(spec.tickValue)}</b></div>
        <div><span>{tr('Point value')}</span><b>{formatUsd(spec.pointValue)}</b></div>
        <div><span>{tr('Day margin')}</span><b>{formatUsd(spec.dayMargin)}</b></div>
        <div><span>{tr('Commission')}</span><b>{tr('{amount} per side', { amount: formatUsd(spec.commission) })}</b></div>
        <div><span>{tr('Exchange')}</span><b>{spec.exchange}</b></div>
      </div>
      <p className="muted small hint">{tr('Right-click the chart to place limit and stop orders. Drag order lines to move them.')}</p>
    </div>
  )
}

function BracketRow(p: {
  label: string
  help?: string
  on: boolean
  value: number
  usd: string
  prefix?: string
  tone: 'up' | 'down' | 'trail'
  disabled?: boolean
  onToggle: () => void
  onValue: (v: number) => void
}) {
  const active = p.on && !p.disabled
  return (
    <div className={`bracket-row ${active ? '' : 'off'}`} title={p.help}>
      <button role="switch" aria-checked={active} aria-label={tr(p.label)} disabled={p.disabled}
        className={`switch ${active ? 'on ' + p.tone : ''}`} onClick={p.onToggle}>
        <i />
      </button>
      <span className="bracket-label">
        {tr(p.label)}
        <small>{active ? p.usd : p.help && p.disabled ? p.help : tr('Off')}</small>
      </span>
      <div className="pct-input">
        {p.prefix && <span>{p.prefix}</span>}
        <input type="number" inputMode="numeric" min={1} step={1} value={p.value} disabled={!active}
          onChange={(e) => p.onValue(Math.max(1, parseInt(e.target.value) || 1))} />
        <span>t</span>
      </div>
    </div>
  )
}
