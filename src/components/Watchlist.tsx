import {
  SearchRegular as Search,
  CloseRegular as X,
} from '@mingcute/react/core-regular'
import { useEffect, useRef, useState } from 'react'
import { CATEGORIES, INSTRUMENTS, fmtChange, fmtPrice } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { useQuotes } from '../lib/prices'
import { t } from '../lib/i18n'
import { unrealized, useSim } from '../lib/sim'

type Props = { active: string; onSelect: (symbol: string) => void }

/** Futures quote board grouped by asset class, with search and your positions inline. */
export default function Watchlist({ active, onSelect }: Props) {
  const quotes = useQuotes()
  const s = useSim()
  const [search, setSearch] = useState('')
  const [cat, setCat] = useState<'All' | (typeof CATEGORIES)[number]>('All')
  const prev = useRef<Record<string, number>>({})
  const [flash, setFlash] = useState<Record<string, 'up' | 'down'>>({})

  useEffect(() => {
    const next: Record<string, 'up' | 'down'> = {}
    for (const i of INSTRUMENTS) {
      const last = quotes[i.symbol]?.last
      const before = prev.current[i.symbol]
      if (last !== undefined && before !== undefined && last !== before) next[i.symbol] = last > before ? 'up' : 'down'
      if (last !== undefined) prev.current[i.symbol] = last
    }
    if (Object.keys(next).length) setFlash((f) => ({ ...f, ...next }))
  }, [quotes])

  const term = search.trim().toLowerCase()
  const list = INSTRUMENTS.filter(
    (i) =>
      (cat === 'All' || i.category === cat) &&
      (!term || i.symbol.toLowerCase().includes(term) || i.root.toLowerCase().includes(term) || i.name.toLowerCase().includes(term)),
  )

  return (
    <aside className="watchlist">
      <div className="wl-search">
        <Search size={14} />
        <input placeholder={t('Search ES, gold, crude…')} value={search} onChange={(e) => setSearch(e.target.value)} aria-label={t('Search contracts')} />
        {search && (
          <button onClick={() => setSearch('')} aria-label={t('Clear search')}>
            <X size={14} />
          </button>
        )}
      </div>
      <div className="wl-cats">
        {(['All', ...CATEGORIES] as const).map((c) => (
          <button key={c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
            {t(c === 'Interest Rates' ? 'Rates' : c === 'Equity Index' ? 'Indices' : c === 'Currencies' ? 'FX' : c)}
          </button>
        ))}
      </div>
      <div className="wl-head">
        <span>{t('Contract')}</span>
        <span>{t('Last')}</span>
        <span>{t('Chg')}</span>
      </div>
      <ul>
        {list.map((i) => {
          const q = quotes[i.symbol]
          const up = (q?.change ?? 0) >= 0
          const pos = s.positions[i.symbol]
          const pnl = unrealized(i.symbol, pos)
          const buys = s.orders.some((o) => o.symbol === i.symbol && o.state === 'working' && o.side === 'buy')
          const sells = s.orders.some((o) => o.symbol === i.symbol && o.state === 'working' && o.side === 'sell')
          return (
            <li key={i.symbol}>
              <button className={i.symbol === active ? 'active' : ''} aria-current={i.symbol === active} onClick={() => onSelect(i.symbol)}>
                <span className="wl-sym">
                  <span>
                    {i.symbol}
                    {buys && <i className="dot-buy" role="img" aria-label={t('Working buy order')} title={t('Working buy order')} />}
                    {sells && <i className="dot-sell" role="img" aria-label={t('Working sell order')} title={t('Working sell order')} />}
                  </span>
                  <small>{i.name}</small>
                </span>
                <span key={q?.last} className={`wl-last ${flash[i.symbol] ? `flash-${flash[i.symbol]}` : ''}`}>
                  {q ? fmtPrice(i.symbol, q.last) : '—'}
                </span>
                <span className={`wl-chg ${up ? 'up' : 'down'}`}>
                  {q ? fmtChange(i.symbol, q.change) : '—'}
                  <small>{q ? `${up ? '+' : ''}${q.changePct.toFixed(2)}%` : ''}</small>
                </span>
                {pos?.qty ? (
                  <span className="wl-pos">
                    <span className={pos.qty > 0 ? 'up' : 'down'}>
                      {pos.qty > 0 ? t('Long') : t('Short')} {Math.abs(pos.qty)} @ {fmtPrice(i.symbol, pos.avg)}
                    </span>
                    <span className={pnl >= 0 ? 'up' : 'down'}>{formatUsd(pnl, true)}</span>
                  </span>
                ) : null}
              </button>
            </li>
          )
        })}
        {!list.length && <li className="empty">{t('No contracts match “{search}”.', { search })}</li>}
      </ul>
    </aside>
  )
}
