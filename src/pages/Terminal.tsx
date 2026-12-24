import {
  AlertRegular as CircleAlert,
  AlignJustifyRegular as DomIcon,
  ChartCandlestickRegular as ChartIcon,
  TrendingUpRegular as MarketsIcon,
  WalletRegular as AccountIcon,
} from '@mingcute/react/core-regular'
import {
  AlignJustifyFilled as DomIconOn,
  ChartCandlestickFilled as ChartIconOn,
  TrendingUpFilled as MarketsIconOn,
  WalletFilled as AccountIconOn,
} from '@mingcute/react/core-filled'
import { useEffect, useRef, useState } from 'react'
import AccountTabs from '../components/AccountTabs'
import { ConfirmOrderDialog, HelpDialog, SettingsDialog } from '../components/Dialogs'
import DomLadder from '../components/DomLadder'
import DepositFlow from '../components/DepositFlow'
import OrderFlow from '../components/OrderFlow'
import OrderTicket from '../components/OrderTicket'
import PriceChart from '../components/PriceChart'
import Toasts from '../components/Toasts'
import TopBar from '../components/TopBar'
import Watchlist from '../components/Watchlist'
import { submitOrder } from '../lib/confirm'
import { openOrderFlow } from '../lib/orderFlow'
import { t } from '../lib/i18n'
import { INDICATORS, type IndicatorId } from '../lib/indicators'
import { BY_SYMBOL, fmtChange, fmtPrice, inst } from '../lib/instruments'
import { TIMEFRAMES, formatCompact, type Timeframe } from '../lib/market'
import { useFeedStatus, useQuote } from '../lib/prices'
import { accountSummary, cancelAll, flatten, useSim } from '../lib/sim'
import { currentBracket, qtyFor } from '../lib/ticket'

type MobileTab = 'quotes' | 'chart' | 'dom' | 'positions'
type SidePanel = 'ticket' | 'dom'
type SettingsTab = 'profile' | 'risk' | 'account'

const LAYOUT_KEY = 'ninjapro-layout-v1'
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_KEY) ?? '{}')
  } catch {
    return {}
  }
})()

export default function Terminal() {
  const [symbol, setSymbol] = useState<string>(BY_SYMBOL[saved.symbol] ? saved.symbol : 'MESH7')
  const [timeframe, setTimeframe] = useState<Timeframe>(saved.timeframe ?? '5m')
  const [indicators, setIndicators] = useState<IndicatorId[]>(saved.indicators ?? ['ema50'])
  const [side, setSide] = useState<SidePanel>('ticket')
  const [mobileTab, setMobileTab] = useState<MobileTab>('chart')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [settings, setSettings] = useState<SettingsTab | null>(null)
  const [help, setHelp] = useState(false)
  const q = useQuote(symbol)
  const feed = useFeedStatus()
  const sum = accountSummary(useSim())
  const spec = inst(symbol)

  useEffect(() => {
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ symbol, timeframe, indicators }))
  }, [symbol, timeframe, indicators])

  useEffect(() => {
    if (!sheetOpen) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setSheetOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheetOpen])

  const quickMarket = (buy: boolean) =>
    submitOrder({ symbol, side: buy ? 'buy' : 'sell', type: 'market', qty: qtyFor(symbol), bracket: currentBracket() })

  // Hotkeys (ignored while typing or when a dialog is open).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest('input, select, textarea, [role=dialog], [role=alertdialog]')) return
      if (settings || help || document.querySelector('.modal-scrim')) return
      const k = e.key.toLowerCase()
      if (k === 'b') quickMarket(true)
      else if (k === 's') quickMarket(false)
      else if (k === 'f') flatten(symbol)
      else if (k === 'c') cancelAll(symbol)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const toggle = (id: IndicatorId) => setIndicators((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]))
  const pick = (s: string) => {
    setSymbol(s)
    if (mobileTab === 'quotes') setMobileTab('chart')
  }
  const up = (q?.change ?? 0) >= 0

  return (
    <div className="app" data-mtab={mobileTab}>
      <TopBar onSettings={(t) => setSettings(t ?? 'profile')} onHelp={() => setHelp(true)} />

      {feed === 'reconnecting' && (
        <div className="banner warn" role="alert">
          <CircleAlert size={15} /> {t('Market data connection lost. Reconnecting… Orders are paused until prices resume.')}
        </div>
      )}
      {sum.locked && (
        <div className="banner danger" role="alert">
          <CircleAlert size={15} /> {t('Daily loss limit reached. New entries are blocked until the next CME session.')}
          <button onClick={() => setSettings('risk')}>{t('Risk settings')}</button>
        </div>
      )}

      <main className="workspace">
        <Watchlist active={symbol} onSelect={pick} />

        <section className="center">
          <div className="chart-toolbar">
            <div className="symbol-tag" title={`${t(spec.name)} · ${spec.exchange}`}>
              {symbol}
              <span>{spec.month}</span>
            </div>
            <div className={`quote-strip ${up ? 'up' : 'down'}`}>
              <b>{q ? fmtPrice(symbol, q.last) : '—'}</b>
              <span>
                {q ? `${fmtChange(symbol, q.change)} (${up ? '+' : ''}${q.changePct.toFixed(2)}%)` : ''}
              </span>
            </div>
            <div className="quote-stats hide-sm">
              <span>H <b>{q ? fmtPrice(symbol, q.high) : '—'}</b></span>
              <span>L <b>{q ? fmtPrice(symbol, q.low) : '—'}</b></span>
              <span>{t('Settle')} <b>{q ? fmtPrice(symbol, q.settle) : '—'}</b></span>
              <span>Vol <b>{q ? formatCompact(q.volume) : '—'}</b></span>
            </div>
            <div className="toolbar-scroll">
              <div className="seg" role="group" aria-label={t('Timeframe')}>
                {TIMEFRAMES.map((tf) => (
                  <button key={tf} className={tf === timeframe ? 'on' : ''} onClick={() => setTimeframe(tf)}>
                    {tf}
                  </button>
                ))}
              </div>
              <details className="dropdown">
                <summary>
                  {t('Indicators')}{indicators.length ? <span className="badge">{indicators.length}</span> : null}
                </summary>
                <div className="dropdown-menu">
                  {INDICATORS.map((ind) => (
                    <label key={ind.id}>
                      <input type="checkbox" checked={indicators.includes(ind.id)} onChange={() => toggle(ind.id)} />
                      <i style={{ background: ind.color }} />
                      {ind.label}
                    </label>
                  ))}
                </div>
              </details>
            </div>
          </div>

          <div className="chart-area">
            <PriceChart symbol={symbol} timeframe={timeframe} indicators={indicators} />
          </div>

          <div className="mobile-trade-bar">
            <button className="btn-sell" onClick={() => openOrderFlow({ symbol, side: 'sell' })}>
              {t('Sell')}<small>{q ? fmtPrice(symbol, q.bid) : ''}</small>
            </button>
            <button className="btn-ticket" onClick={() => setSheetOpen(true)}>
              {t('Order ticket')}
              <small>{qtyFor(symbol)} × {spec.root}</small>
            </button>
            <button className="btn-buy" onClick={() => openOrderFlow({ symbol, side: 'buy' })}>
              {t('Buy')}<small>{q ? fmtPrice(symbol, q.ask) : ''}</small>
            </button>
          </div>

          <AccountTabs onSelect={pick} onOpenSettings={() => setSettings('risk')} />
        </section>

        <aside className="side">
          <div className="side-tabs">
            <button className={side === 'ticket' ? 'on' : ''} onClick={() => setSide('ticket')}>{t('Order entry')}</button>
            <button className={side === 'dom' ? 'on' : ''} onClick={() => setSide('dom')}>DOM</button>
          </div>
          <div className="side-body">{side === 'ticket' ? <OrderTicket symbol={symbol} /> : <DomLadder symbol={symbol} />}</div>
        </aside>

        <section className="mobile-dom">
          <div className="mobile-head">
            <b>{symbol}</b> {t(spec.name)} · DOM
          </div>
          <DomLadder symbol={symbol} />
        </section>
      </main>

      <MobileNav tab={mobileTab} onChange={setMobileTab} />

      {sheetOpen && (
        <div className="sheet-scrim" onClick={() => setSheetOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grip" />
            <OrderTicket symbol={symbol} onDone={() => setSheetOpen(false)} />
          </div>
        </div>
      )}

      {settings && <SettingsDialog initial={settings} onClose={() => setSettings(null)} />}
      {help && <HelpDialog onClose={() => setHelp(false)} />}
      <ConfirmOrderDialog />
      <OrderFlow />
      <DepositFlow />
      <Toasts />
    </div>
  )
}

const NAV_TABS: [MobileTab, string, typeof ChartIcon, typeof ChartIcon][] = [
  ['quotes', 'Markets', MarketsIcon, MarketsIconOn],
  ['chart', 'Chart', ChartIcon, ChartIconOn],
  ['dom', 'DOM', DomIcon, DomIconOn],
  ['positions', 'Account', AccountIcon, AccountIconOn],
]

// Floating glass tab bar for phones. A glass lens slides to the chosen tab and
// stretches while it travels.
function MobileNav({ tab, onChange }: { tab: MobileTab; onChange: (t: MobileTab) => void }) {
  const index = Math.max(0, NAV_TABS.findIndex(([id]) => id === tab))
  const [moving, setMoving] = useState(false)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    setMoving(true)
    const id = setTimeout(() => setMoving(false), 420)
    return () => clearTimeout(id)
  }, [index])

  return (
    <nav className="mobile-nav" aria-label={t('Sections')}>
      <span className={`nav-lens${moving ? ' moving' : ''}`} style={{ '--i': index } as React.CSSProperties} aria-hidden="true" />
      {NAV_TABS.map(([id, label, Icon, IconOn]) => {
        const on = tab === id
        const I = on ? IconOn : Icon
        return (
          <button key={id} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined} onClick={() => onChange(id)}>
            <I size={22} aria-hidden="true" />
            <span>{t(label)}</span>
          </button>
        )
      })}
    </nav>
  )
}
