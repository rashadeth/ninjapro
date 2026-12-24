import { AddCircleRegular as AddIcon } from '@mingcute/react/core-regular'
import { openDeposit } from '../lib/depositFlow'
import { useState } from 'react'
import { fmtPrice, inst } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { useQuotes } from '../lib/prices'
import { t } from '../lib/i18n'
import { accountSummary, cancelAll, cancelOrder, flatten, flattenAll, unrealized, useSim, type Order } from '../lib/sim'

type Tab = 'positions' | 'orders' | 'executions' | 'account'

const time = (t: number) => {
  const d = new Date(t)
  const today = d.toDateString() === new Date().toDateString()
  return d.toLocaleString('en-US', {
    ...(today ? {} : { month: 'short', day: 'numeric' }),
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  })
}

const orderLabel = (o: Order) =>
  o.role === 'target'
    ? t('Profit target')
    : o.role === 'stop'
      ? `${t('Stop loss')}${o.trailTicks ? ` · ${t('trail')} ${o.trailTicks}t` : ''}${o.beDone ? ` · ${t('at breakeven')}` : o.beTicks ? ` · ${t('breakeven')} +${o.beTicks}t` : ''}`
      : t(o.type[0].toUpperCase() + o.type.slice(1))

/** Bottom panel: Positions · Orders · Executions · Account (the platform's "Control Center"). */
export default function AccountTabs({ onSelect, onOpenSettings }: { onSelect: (symbol: string) => void; onOpenSettings: () => void }) {
  const [tab, setTab] = useState<Tab>('positions')
  const [history, setHistory] = useState(false)
  const s = useSim()
  const quotes = useQuotes() // re-render on ticks so P&L stays live

  const positions = Object.entries(s.positions).filter(([, p]) => p.qty)
  const working = s.orders.filter((o) => o.state === 'working')
  const orders = history ? s.orders.slice(0, 300) : working
  const sum = accountSummary(s)

  const tabs: [Tab, string, number?][] = [
    ['positions', 'Positions', positions.length],
    ['orders', 'Orders', working.length],
    ['executions', 'Executions'],
    ['account', 'Account'],
  ]

  return (
    <section className="tabs-panel">
      <div className="tabs-bar">
        {tabs.map(([id, label, n]) => (
          <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>
            {t(label)}
            {n ? <span className="badge">{n}</span> : null}
          </button>
        ))}
        <div className="tabs-actions">
          {tab === 'orders' && (
            <>
              <label className="check">
                <input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} /> {t('History')}
              </label>
              <button className="ghost" disabled={!working.length} onClick={() => cancelAll()}>{t('Cancel all')}</button>
            </>
          )}
          {tab === 'positions' && (
            <button className="ghost danger" disabled={!positions.length && !working.length} onClick={() => flattenAll()}>
              {t('Flatten everything')}
            </button>
          )}
        </div>
      </div>

      <div className="tabs-body">
        {tab === 'positions' &&
          (positions.length ? (
            <table className="grid">
              <thead>
                <tr><th>{t('Contract')}</th><th>{t('Side')}</th><th className="r">{t('Qty')}</th><th className="r">{t('Avg price')}</th><th className="r">{t('Last')}</th><th className="r">{t('Ticks')}</th><th className="r">{t('Unrealized P&L')}</th><th className="r">{t('Margin')}</th><th /></tr>
              </thead>
              <tbody>
                {positions.map(([sym, p]) => {
                  const pnl = unrealized(sym, p)
                  const spec = inst(sym)
                  const last = quotes[sym]?.last ?? p.avg
                  const ticks = Math.round(((last - p.avg) / spec.tickSize) * Math.sign(p.qty))
                  return (
                    <tr key={sym} onClick={() => onSelect(sym)}>
                      <td><b>{sym}</b> <span className="muted">{spec.name}</span></td>
                      <td className={p.qty > 0 ? 'up' : 'down'}>{p.qty > 0 ? t('Long') : t('Short')}</td>
                      <td className="r">{Math.abs(p.qty)}</td>
                      <td className="r">{fmtPrice(sym, p.avg)}</td>
                      <td className="r">{fmtPrice(sym, last)}</td>
                      <td className={`r ${ticks >= 0 ? 'up' : 'down'}`}>{ticks > 0 ? '+' : ''}{ticks}</td>
                      <td className={`r ${pnl >= 0 ? 'up' : 'down'}`}>{formatUsd(pnl, true)}</td>
                      <td className="r muted">{formatUsd(Math.abs(p.qty) * spec.dayMargin)}</td>
                      <td className="r"><button className="ghost" onClick={(e) => { e.stopPropagation(); flatten(sym) }}>{t('Flatten')}</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <Empty text="No open positions. Use Buy or Sell to open one." />
          ))}

        {tab === 'orders' &&
          (orders.length ? (
            <table className="grid">
              <thead>
                <tr><th>{t('Time')}</th><th>{t('Contract')}</th><th>{t('Action')}</th><th>{t('Type')}</th><th className="r">{t('Qty')}</th><th className="r">{t('Price')}</th><th>TIF</th><th>{t('State')}</th><th className="r">{t('Fill')}</th><th /></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} onClick={() => onSelect(o.symbol)}>
                    <td className="muted">{time(o.createdAt)}</td>
                    <td><b>{o.symbol}</b></td>
                    <td className={o.side === 'buy' ? 'up' : 'down'}>{o.side === 'buy' ? t('Buy') : t('Sell')}</td>
                    <td>{orderLabel(o)}{o.oco && <span className="tag">OCO</span>}</td>
                    <td className="r">{o.qty}</td>
                    <td className="r">{o.price !== undefined ? fmtPrice(o.symbol, o.price) : t('Market')}</td>
                    <td>{o.tif}</td>
                    <td><span className={`state ${o.state}`}>{o.state}</span>{o.note && <span className="muted small"> · {o.note}</span>}</td>
                    <td className="r">{o.fillPrice !== undefined ? fmtPrice(o.symbol, o.fillPrice) : '—'}</td>
                    <td className="r">
                      {o.state === 'working' && (
                        <button className="ghost" onClick={(e) => { e.stopPropagation(); cancelOrder(o.id) }}>{t('Cancel')}</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty text={history ? t('No orders yet.') : t('No working orders.')} />
          ))}

        {tab === 'executions' &&
          (s.executions.length ? (
            <table className="grid">
              <thead>
                <tr><th>{t('Time')}</th><th>{t('Contract')}</th><th>{t('Action')}</th><th className="r">{t('Qty')}</th><th className="r">{t('Price')}</th><th className="r">{t('Commission')}</th><th className="r">{t('Realized P&L')}</th></tr>
              </thead>
              <tbody>
                {s.executions.slice(0, 300).map((x) => (
                  <tr key={x.id} onClick={() => onSelect(x.symbol)}>
                    <td className="muted">{time(x.time)}</td>
                    <td><b>{x.symbol}</b></td>
                    <td className={x.side === 'buy' ? 'up' : 'down'}>{x.side === 'buy' ? t('Bought') : t('Sold')}</td>
                    <td className="r">{x.qty}</td>
                    <td className="r">{fmtPrice(x.symbol, x.price)}</td>
                    <td className="r muted">{formatUsd(x.commission)}</td>
                    <td className={`r ${x.realized > 0 ? 'up' : x.realized < 0 ? 'down' : 'muted'}`}>{x.realized ? formatUsd(x.realized, true) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty text="No fills yet." />
          ))}

        {tab === 'account' && (
          <>
          <div className="account-hero">
            <div className="account-hero-main">
              <span className="account-hero-label">{t('Account value')} · Sim101</span>
              <b className="account-hero-value">{formatUsd(sum.equity)}</b>
              <div className="account-hero-pnl">
                <span className="pnl-pair">
                  <span className={sum.dayPnl > 0 ? 'up' : sum.dayPnl < 0 ? 'down' : 'muted'}>{formatUsd(sum.dayPnl, true)} ({pct(sum.dayPnl, sum.equity - sum.dayPnl)})</span>
                  <span className="muted">{t('Today')}</span>
                </span>
                <span className="pnl-pair">
                  <span className={sum.totalPnl > 0 ? 'up' : sum.totalPnl < 0 ? 'down' : 'muted'}>{formatUsd(sum.totalPnl, true)} ({pct(sum.totalPnl, sum.startingCash)})</span>
                  <span className="muted">{t('All time')}</span>
                </span>
              </div>
              <span className="account-hero-sub">{t('Buying power {amount}', { amount: formatUsd(Math.max(0, sum.excess)) })}</span>
            </div>
            <button className="btn-primary account-deposit" onClick={openDeposit}>
              <AddIcon size={18} /> {t('Deposit')}
            </button>
          </div>
          <div className="account-grid">
            <Stat label="Net liquidation" value={formatUsd(sum.equity)} />
            <Stat label="Today's P&L" value={formatUsd(sum.dayPnl, true)} tone={sum.dayPnl} />
            <Stat label="Unrealized P&L" value={formatUsd(sum.open, true)} tone={sum.open} />
            <Stat label="Realized P&L" value={formatUsd(sum.realized, true)} tone={sum.realized} />
            <Stat label="Cash value" value={formatUsd(sum.cash)} />
            <Stat label="Commissions" value={formatUsd(sum.commissions)} />
            <Stat label="Margin used" value={formatUsd(sum.marginUsed)} />
            <Stat label="Excess margin" value={formatUsd(sum.excess)} />
            <Stat label="Daily loss limit" value={sum.dailyLossLimit ? formatUsd(sum.dailyLossLimit) : t('Off')} />
            <Stat label="Room to limit" value={sum.dailyLossLimit ? formatUsd(Math.max(0, sum.lossLimitLeft)) : '—'} tone={sum.locked ? -1 : undefined} />
            <Stat label="Total P&L" value={formatUsd(sum.totalPnl, true)} tone={sum.totalPnl} />
            <Stat label="Starting balance" value={formatUsd(sum.startingCash)} />
            <div className="account-note">
              <p>
                <b>{t('Sim account')}</b> · {t('practice money, live-style fills (buys at the ask, sells at the bid), exchange tick values, day-trading margin and per-contract commissions.')}
                {sum.locked && <b className="down"> {t('Trading paused: daily loss limit reached.')}</b>}
              </p>
              <button className="ghost" onClick={onOpenSettings}>{t('Risk & account settings')}</button>
            </div>
          </div>
          </>
        )}
      </div>
    </section>
  )
}

const pct = (v: number, base: number) => `${v >= 0 ? '+' : '−'}${base ? Math.abs((v / base) * 100).toFixed(2) : '0.00'}%`

function Stat({ label, value, tone }: { label: string; value: string; tone?: number }) {
  return (
    <div className="stat">
      <span>{t(label)}</span>
      <b className={tone === undefined ? '' : tone > 0 ? 'up' : tone < 0 ? 'down' : ''}>{value}</b>
    </div>
  )
}

const Empty = ({ text }: { text: string }) => <div className="empty">{text}</div>
