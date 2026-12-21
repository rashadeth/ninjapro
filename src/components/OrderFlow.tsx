import { ArrowLeftRegular as ArrowLeft, CloseRegular as X } from '@mingcute/react/core-regular'
import { CheckCircleFilled as Check, TimeFilled as Clock } from '@mingcute/react/core-filled'
import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { fmtPrice, inst, toTick } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { closeOrderFlow, useOrderFlow, type FlowStart } from '../lib/orderFlow'
import { useQuote } from '../lib/prices'
import { accountSummary, maxContracts, placeOrder, useSim, type Order, type OrderType, type Side } from '../lib/sim'
import { qtyFor, setQty, ticket, useTicket } from '../lib/ticket'

type Step = 'setup' | 'review' | 'done'

/** Step-by-step order: set it up, review the cost and risk, confirm, see the result. */
export default function OrderFlow() {
  const start = useOrderFlow()
  if (!start) return null
  return <Flow key={`${start.symbol}-${start.side}-${start.type ?? ''}`} start={start} />
}

const TYPE_HELP: Record<OrderType, string> = {
  market: 'Fills now at the best available price',
  limit: 'Fills only at your price or better',
  stop: 'Becomes a market order when price reaches your stop',
}

function Flow({ start }: { start: NonNullable<FlowStart> }) {
  const { symbol } = start
  const spec = inst(symbol)
  const q = useQuote(symbol)
  const sim = useSim()
  const tk = useTicket()
  const [step, setStep] = useState<Step>('setup')
  const [side, setSide] = useState<Side>(start.side)
  const [type, setType] = useState<OrderType>(start.type ?? 'market')
  const [priceText, setPriceText] = useState(start.price ? String(start.price) : '')
  const [result, setResult] = useState<Order | null>(null)
  const qty = qtyFor(symbol)
  // The order as it is now (a market order fills a moment after it is placed).
  const live = result ? (sim.orders.find((o) => o.id === result.id) ?? result) : null

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeOrderFlow()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const buy = side === 'buy'
  const dir = buy ? 1 : -1
  const price = parseFloat(priceText)
  const market = buy ? q?.ask : q?.bid
  const entry = type === 'market' ? market : Number.isFinite(price) ? price : undefined
  const room = maxContracts(symbol)
  const sum = accountSummary(sim)
  const margin = spec.dayMargin * qty
  const fees = spec.commission * qty * 2
  const tickUsd = (ticks: number) => ticks * spec.tickValue * qty
  const tpOn = tk.tpOn && tk.tpTicks > 0
  const slOn = tk.slOn && tk.slTicks > 0
  const tpPrice = entry !== undefined ? entry + dir * tk.tpTicks * spec.tickSize : undefined
  const slPrice = entry !== undefined ? entry - dir * tk.slTicks * spec.tickSize : undefined
  const needsPrice = type !== 'market' && !(price > 0)
  const tooBig = qty > room
  const fmt = (p?: number) => (p === undefined ? '—' : fmtPrice(symbol, p))

  const pickType = (ot: OrderType) => {
    setType(ot)
    if (ot !== 'market' && !priceText && q) setPriceText(String(q.last))
  }
  const nudge = (ticks: number) => {
    const base = Number.isFinite(price) ? price : (q?.last ?? 0)
    setPriceText(String(toTick(symbol, base + ticks * spec.tickSize)))
  }

  const confirm = () => {
    const bracket = tpOn || slOn ? { tpTicks: tpOn ? tk.tpTicks : undefined, slTicks: slOn ? tk.slTicks : undefined } : undefined
    const o = placeOrder({ symbol, side, type, qty, price: type === 'market' ? undefined : price, tif: tk.tif, bracket })
    if (!o) return // the reason shows as a notice; stay on review
    setResult(o)
    setStep('done')
  }

  const action = t(buy ? 'Buy' : 'Sell')
  const typeName = t(type === 'market' ? 'Market' : type === 'limit' ? 'Limit' : 'Stop')
  const stepNo = step === 'setup' ? 1 : step === 'review' ? 2 : 3

  return (
    <div className="flow-scrim" onMouseDown={closeOrderFlow}>
      <div className={`flow ${side}`} role="dialog" aria-modal="true" aria-label={`${action} ${symbol}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <header className="flow-head">
          {step === 'review' ? (
            <button className="icon-btn" onClick={() => setStep('setup')} aria-label={t('Back')}><ArrowLeft size={20} /></button>
          ) : (
            <span className="flow-head-gap" />
          )}
          <div className="flow-title">
            <b>{step === 'done' ? t('Order sent') : step === 'review' ? t('Review order') : `${action} ${symbol}`}</b>
            <span>{t('Step {n} of 3', { n: stepNo })}</span>
          </div>
          <button className="icon-btn" onClick={closeOrderFlow} aria-label={t('Close')}><X size={20} /></button>
        </header>
        <div className="flow-progress" aria-hidden="true"><i style={{ width: `${(stepNo / 3) * 100}%` }} /></div>

        {step === 'setup' && (
          <div className="flow-body">
            <div className="flow-quote">
              <div>
                <b>{symbol}</b> <span className="muted">{t(spec.name)} · {spec.month}</span>
              </div>
              <div className="flow-bidask">
                <span>{t('Bid')} <b className="down">{fmt(q?.bid)}</b></span>
                <span>{t('Ask')} <b className="up">{fmt(q?.ask)}</b></span>
              </div>
            </div>

            <div className="flow-side" role="group" aria-label={t('Side')}>
              <button className={buy ? 'on buy' : ''} onClick={() => setSide('buy')}>{t('Buy')}<small>{t('Go long')}</small></button>
              <button className={!buy ? 'on sell' : ''} onClick={() => setSide('sell')}>{t('Sell')}<small>{t('Go short')}</small></button>
            </div>

            <div className="flow-field">
              <label>{t('Order type')}</label>
              <div className="seg seg-full" role="group">
                {(['market', 'limit', 'stop'] as OrderType[]).map((ot) => (
                  <button key={ot} className={type === ot ? 'on' : ''} onClick={() => pickType(ot)}>
                    {t(ot === 'market' ? 'Market' : ot === 'limit' ? 'Limit' : 'Stop')}
                  </button>
                ))}
              </div>
              <p className="flow-help">{t(TYPE_HELP[type])}</p>
            </div>

            {type !== 'market' && (
              <div className="flow-field">
                <label htmlFor="flow-price">{type === 'limit' ? t('Limit price') : t('Stop price')}</label>
                <div className="stepper big">
                  <button onClick={() => nudge(-1)} aria-label={t('One tick lower')}>−</button>
                  <input id="flow-price" type="number" inputMode="decimal" step={spec.tickSize} value={priceText} onChange={(e) => setPriceText(e.target.value)} />
                  <button onClick={() => nudge(1)} aria-label={t('One tick higher')}>+</button>
                </div>
              </div>
            )}

            <div className="flow-field">
              <label htmlFor="flow-qty">{t('Contracts')}</label>
              <div className="stepper big">
                <button onClick={() => setQty(symbol, qty - 1)} aria-label={t('One contract fewer')}>−</button>
                <input id="flow-qty" type="number" inputMode="numeric" min={1} value={qty} onChange={(e) => setQty(symbol, parseInt(e.target.value))} />
                <button onClick={() => setQty(symbol, qty + 1)} aria-label={t('One contract more')}>+</button>
              </div>
              <div className="qty-presets">
                {[1, 2, 3, 5, 10].map((n) => (
                  <button key={n} className={qty === n ? 'on' : ''} onClick={() => setQty(symbol, n)}>{n}</button>
                ))}
              </div>
              <p className={`flow-help ${tooBig ? 'down' : ''}`}>
                {tooBig
                  ? t('Not enough margin: you can trade up to {n} contracts', { n: room })
                  : t('Margin {amount} · room for {n} more', { amount: formatUsd(margin), n: Math.max(0, room - qty) })}
              </p>
            </div>

            <div className="flow-field">
              <label>{t('Automatic exits')}</label>
              <ExitRow label={t('Take profit')} tone="up" on={tk.tpOn} ticks={tk.tpTicks} price={fmt(tpPrice)} usd={`+${formatUsd(tickUsd(tk.tpTicks))}`}
                onToggle={() => ticket.set((x) => ({ ...x, tpOn: !x.tpOn }))} onTicks={(v) => ticket.set((x) => ({ ...x, tpTicks: v }))} />
              <ExitRow label={t('Stop loss')} tone="down" on={tk.slOn} ticks={tk.slTicks} price={fmt(slPrice)} usd={`−${formatUsd(tickUsd(tk.slTicks))}`}
                onToggle={() => ticket.set((x) => ({ ...x, slOn: !x.slOn }))} onTicks={(v) => ticket.set((x) => ({ ...x, slTicks: v }))} />
            </div>

            <div className="flow-risk">
              <div><span>{t('Max loss')}</span><b className={slOn ? 'down' : 'muted'}>{slOn ? `−${formatUsd(tickUsd(tk.slTicks) + fees)}` : t('No stop set')}</b></div>
              <div><span>{t('Target profit')}</span><b className={tpOn ? 'up' : 'muted'}>{tpOn ? `+${formatUsd(tickUsd(tk.tpTicks) - fees)}` : '—'}</b></div>
              <div><span>{t('Reward to risk')}</span><b>{tpOn && slOn ? `${(tk.tpTicks / tk.slTicks).toFixed(1)} : 1` : '—'}</b></div>
            </div>
          </div>
        )}

        {step === 'review' && (
          <div className="flow-body">
            <div className={`flow-banner ${side}`}>
              <span>{action} {qty} {symbol}</span>
              <b>{type === 'market' ? `${t('Market')} ≈ ${fmt(entry)}` : `${typeName} @ ${fmt(entry)}`}</b>
            </div>
            <dl className="confirm-rows">
              <div><dt>{t('Contract')}</dt><dd>{t(spec.name)} · {spec.month}</dd></div>
              <div><dt>{t('Order type')}</dt><dd>{typeName} · {tk.tif === 'GTC' ? 'GTC' : t('Day')}</dd></div>
              <div><dt>{t('Contracts')}</dt><dd>{qty}</dd></div>
              <div><dt>{t('Value of 1 tick')}</dt><dd>{formatUsd(spec.tickValue * qty)}</dd></div>
              {tpOn && <div><dt>{t('Take profit')}</dt><dd className="up">{fmt(tpPrice)} · +{formatUsd(tickUsd(tk.tpTicks))}</dd></div>}
              {slOn && <div><dt>{t('Stop loss')}</dt><dd className="down">{fmt(slPrice)} · −{formatUsd(tickUsd(tk.slTicks))}</dd></div>}
              <div><dt>{t('Margin held')}</dt><dd>{formatUsd(margin)}</dd></div>
              <div><dt>{t('Fees, in and out')}</dt><dd>{formatUsd(fees)}</dd></div>
              <div><dt>{t('Buying power after')}</dt><dd>{formatUsd(sum.excess - margin)}</dd></div>
            </dl>
            <p className="flow-help">{t('Sim account: this uses practice money, not real funds.')}</p>
          </div>
        )}

        {step === 'done' && live && (
          <div className="flow-body flow-done">
            {live.state === 'filled' ? <span className="flow-icon up"><Check size={56} /></span> : <span className="flow-icon flow-wait"><Clock size={56} /></span>}
            <h3>{live.state === 'filled' ? t('Order filled') : t('Order working')}</h3>
            <p>
              {live.state === 'filled'
                ? t(buy ? 'Bought {qty} {symbol} at {price}' : 'Sold {qty} {symbol} at {price}', { qty, symbol, price: fmt(live.fillPrice) })
                : t('{action} {qty} {symbol} at {price} is waiting for the market', { action: `${action} ${typeName.toLowerCase()}`, qty, symbol, price: fmt(live.price) })}
            </p>
            <Position symbol={symbol} />
          </div>
        )}

        <footer className="flow-foot">
          {step === 'setup' && (
            <button className={buy ? 'btn-buy' : 'btn-sell'} disabled={needsPrice || tooBig || !q} onClick={() => setStep('review')}>
              {t(buy ? 'Review buy' : 'Review sell')}
            </button>
          )}
          {step === 'review' && (
            <>
              <button className="btn-secondary" onClick={() => setStep('setup')}>{t('Edit')}</button>
              <button className={buy ? 'btn-buy' : 'btn-sell'} onClick={confirm} autoFocus>
                {t(buy ? 'Confirm buy' : 'Confirm sell')}
              </button>
            </>
          )}
          {step === 'done' && (
            <>
              <button className="btn-secondary" onClick={() => { setResult(null); setStep('setup') }}>{t('New order')}</button>
              <button className="btn-primary" onClick={closeOrderFlow}>{t('Done')}</button>
            </>
          )}
        </footer>
      </div>
    </div>
  )
}

function Position({ symbol }: { symbol: string }) {
  const pos = useSim().positions[symbol]
  if (!pos?.qty) return <div className="position-box"><span className="muted">{t('Flat · no position in {root}', { root: inst(symbol).root })}</span></div>
  return (
    <div className={`position-box ${pos.qty > 0 ? 'long' : 'short'}`}>
      <span><b>{pos.qty > 0 ? t('Long') : t('Short')} {Math.abs(pos.qty)}</b> <span className="muted">@ {fmtPrice(symbol, pos.avg)}</span></span>
      <span className="muted small">{t('Your position now')}</span>
    </div>
  )
}

function ExitRow(p: { label: string; tone: 'up' | 'down'; on: boolean; ticks: number; price: string; usd: string; onToggle: () => void; onTicks: (v: number) => void }) {
  return (
    <div className={`flow-exit ${p.on ? '' : 'off'}`}>
      <button role="switch" aria-checked={p.on} aria-label={p.label} className={`switch ${p.on ? 'on ' + p.tone : ''}`} onClick={p.onToggle}><i /></button>
      <span className="flow-exit-label">
        {p.label}
        <small>{p.on ? `${p.price} · ${p.usd}` : t('Off')}</small>
      </span>
      <div className="stepper">
        <button disabled={!p.on} onClick={() => p.onTicks(Math.max(1, p.ticks - 1))} aria-label={t('One tick fewer')}>−</button>
        <input type="number" inputMode="numeric" min={1} value={p.ticks} disabled={!p.on} aria-label={t('{n} ticks', { n: p.ticks })}
          onChange={(e) => p.onTicks(Math.max(1, parseInt(e.target.value) || 1))} />
        <button disabled={!p.on} onClick={() => p.onTicks(p.ticks + 1)} aria-label={t('One tick more')}>+</button>
      </div>
    </div>
  )
}
