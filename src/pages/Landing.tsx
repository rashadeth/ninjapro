import {
  ArrowRightRegular as ArrowRight,
  ChartCandlestickRegular as ChartCandlestick,
  CheckRegular as Check,
  DashboardRegular as Gauge,
  LayersRegular as Layers,
  MenuRegular as Menu,
  SafeShieldRegular as ShieldCheck,
  CellphoneRegular as Smartphone,
  TargetRegular as Target,
  CloseRegular as X,
  FlashRegular as Zap,
} from '@mingcute/react/core-regular'
import { useState } from 'react'
import Logo from '../components/Logo'
import MiniChart from '../components/MiniChart'
import LoopVideo from '../components/LoopVideo'
import LanguageMenu from '../components/LanguageMenu'
import { isGuest, useUser } from '../lib/auth'
import { t } from '../lib/i18n'
import { BRAND } from '../lib/brand'
import { CATEGORIES, INSTRUMENTS, fmtChange, fmtPrice, type Category } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { useQuotes } from '../lib/prices'
import { useFeedSource } from '../lib/liveFeed'
import { Link } from '../lib/router'

const FEATURES = [
  { icon: ChartCandlestick, img: '/illustrations/chart.jpg', title: 'Chart trading', text: 'Right-click any price to place a limit or stop. Drag order lines to move them. Seven timeframes and the indicators futures traders actually use.' },
  { icon: Layers, img: '/illustrations/dom.jpg', title: 'DOM price ladder', text: 'One row per tick with live bid/ask depth. Click to buy or sell at a price, click again to cancel. Static ladder that only re-centres when you need it.' },
  { icon: Target, img: '/illustrations/brackets.jpg', video: 'brackets', title: 'ATM brackets', text: 'Every entry can carry a profit target and stop loss in ticks, linked as OCO. Add a trailing stop or automatic breakeven.' },
  { icon: ShieldCheck, img: '/illustrations/risk.jpg', video: 'risk', title: 'Risk controls', text: 'Day-trading margin per contract, a daily loss limit that flattens and locks the account, and optional order confirmation.' },
  { icon: Zap, img: '/illustrations/speed.jpg', video: 'speed', title: 'Fast execution', text: 'Market orders fill at the ask or bid, limits at your price or better. Hotkeys for buy, sell, flatten and cancel.' },
  { icon: Smartphone, img: '/illustrations/devices.jpg', video: 'devices', title: 'Desktop and mobile', text: 'The full platform in your browser, and a phone layout with chart, DOM, positions and a one-thumb order ticket.' },
]

const FAQ = [
  ['Is this real money?', 'No. Every account starts on a simulated (sim) account with practice money and a simulated futures feed. You get real contract specs (tick sizes, tick values, margins, commissions) so the numbers behave like the real thing.'],
  ['Which markets can I trade?', 'The CME Group futures lineup: E-mini and Micro stock indexes, crude oil, Brent, gasoline, heating oil and natural gas, gold, silver, copper, platinum and palladium, Treasuries and SOFR, the major currencies, grains and soybeans, cattle and hogs, and Bitcoin and Ether.'],
  ['What are micro contracts?', 'Micros are 1/10 the size of the standard contract. One tick on MES is $1.25 versus $12.50 on ES, so they are the best way to learn with realistic sizing.'],
  ['Can I connect a live brokerage account?', 'Not yet. Live trading through a futures broker with real-time CME data is on the roadmap. {brand} will always keep the sim account free.'],
  ['Does it work on my phone?', 'Yes. Open it in your phone browser: the layout switches to tabs for markets, chart, DOM and account, with an order ticket that slides up from the bottom.'],
]

export default function Landing() {
  const quotes = useQuotes()
  const source = useFeedSource()
  const signedIn = useUser()
  const user = isGuest(signedIn) ? null : signedIn // a guest has no account yet, so offers sign-up like a visitor
  const [nav, setNav] = useState(false)
  const [cat, setCat] = useState<Category>('Equity Index')
  // "Start free" goes to sign-up first; signed-in users go straight to the platform.
  const cta = !user ? '/signup' : !user.onboarded ? '/onboarding' : '/app'
  const ctaLabel = user ? t('Open platform') : t('Start free on sim')

  return (
    <div className="landing">
      <header className="l-nav">
        <div className="l-wrap l-nav-inner">
          <Link to="/" className="l-brand">
            <Logo size={26} /> {BRAND}
          </Link>
          <nav className={nav ? 'open' : ''} onClick={() => setNav(false)}>
            <a href="#platform">{t('Platform')}</a>
            <a href="#markets">{t('Markets')}</a>
            <a href="#pricing">{t('Pricing')}</a>
            <a href="#faq">{t('FAQ')}</a>
            {user ? (
              <Link to="/app" className="btn-primary sm">{t('Open platform')}</Link>
            ) : (
              <>
                <Link to="/login" className="l-login">{t('Log in')}</Link>
                <Link to="/signup" className="btn-primary sm">{t('Start free')}</Link>
              </>
            )}
          </nav>
          {/* Language picker stays in the header bar on every screen size, next to the menu button on phones. */}
          <div className="l-nav-tools">
            <LanguageMenu />
            <button className="icon-btn l-burger" onClick={() => setNav((n) => !n)} aria-label={t('Menu')} aria-expanded={nav}>
              {nav ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </header>

      <div className="tape" aria-label={t('Futures prices')}>
        <div className="tape-track">
          {[0, 1].map((k) => (
            <div key={k} className="tape-group" aria-hidden={k === 1}>
              {INSTRUMENTS.filter((i) => !i.micro).map((i) => {
                const q = quotes[i.symbol]
                const up = (q?.change ?? 0) >= 0
                return (
                  <span key={i.symbol} className="tape-item">
                    <b>{i.root}</b>
                    {q ? fmtPrice(i.symbol, q.last) : '—'}
                    <em className={up ? 'up' : 'down'}>{q ? `${up ? '▲' : '▼'} ${Math.abs(q.changePct).toFixed(2)}%` : ''}</em>
                  </span>
                )
              })}
            </div>
          ))}
        </div>
      </div>

      <div className="hero-bleed">
        <img
          className="hero-bg"
          src="/illustrations/sky.jpg"
          srcSet="/illustrations/sky-sm.jpg 1000w, /illustrations/sky.jpg 1920w"
          sizes="100vw"
          alt=""
          width={1920}
          height={1088}
          fetchPriority="high"
          decoding="async"
        />
      <section className="hero l-wrap">
        <div className="hero-copy">
          <span className="eyebrow">{t('Futures trading platform')}</span>
          <h1>
            {t('Trade ES, NQ, crude and gold')}
            <br />
            <span>{t('like a professional.')}</span>
          </h1>
          <p>
            {t('Chart trading, a tick-by-tick DOM, ATM brackets and real risk controls. Built for futures traders, in your browser and on your phone. Start on a free sim account with practice money.')}
          </p>
          <div className="row-gap">
            <Link to={cta} className="btn-primary lg">
              {ctaLabel} <ArrowRight size={18} />
            </Link>
            <Link to="/app" className="btn-secondary lg">{t('See the platform')}</Link>
          </div>
          <ul className="hero-points">
            <li><Check size={15} /> {t('No card required')}</li>
            <li><Check size={15} /> {t('Real CME contract specs')}</li>
            <li><Check size={15} /> {t('Micros from $50 day margin')}</li>
          </ul>
        </div>
        <div className="monitor" aria-hidden="true">
          <div className="monitor-body">
            <div className="monitor-screen">
              <img src="/illustrations/platform-screen.jpg" alt="" width={1800} height={1125} decoding="async" fetchPriority="high" />
            </div>
            <div className="monitor-neck" />
            <div className="monitor-base" />
          </div>
        </div>
      </section>
      </div>

      <section className="hero-product l-wrap">
        <div className="hero-visual">
          <div className="hero-card">
            <div className="hero-card-head">
              <div>
                <b>MNQH7</b> <span className="muted">{t('Micro E-mini Nasdaq-100')} · 1m</span>
                {source.state === 'live' && source.delayMin > 0 && <span className="delay-badge">{t('Delayed {n} min', { n: source.delayMin })}</span>}
              </div>
              {quotes.MNQH7 && (
                <div className={quotes.MNQH7.change >= 0 ? 'up' : 'down'}>
                  <b>{fmtPrice('MNQH7', quotes.MNQH7.last)}</b> {fmtChange('MNQH7', quotes.MNQH7.change)}
                </div>
              )}
            </div>
            <MiniChart symbol="MNQH7" />
            <div className="hero-card-foot">
              <span className="pill-sell">{t('Sell')} {quotes.MNQH7 ? fmtPrice('MNQH7', quotes.MNQH7.bid) : ''}</span>
              <span className="muted small">{t('1 contract')} · {t('Target')} 40t · {t('Stop')} 20t</span>
              <span className="pill-buy">{t('Buy')} {quotes.MNQH7 ? fmtPrice('MNQH7', quotes.MNQH7.ask) : ''}</span>
            </div>
          </div>
        </div>
      </section>

      <section className="stats l-wrap">
        <div><b>{INSTRUMENTS.length}</b><span>{t('CME futures contracts')}</span></div>
        <div><b>4</b><span>{t('Ways to place an order')}</span></div>
        <div><b>$0</b><span>{t('To practise on sim')}</span></div>
        <div><b>23 h</b><span>{t('Globex session coverage')}</span></div>
      </section>

      <section id="platform" className="l-section l-wrap">
        <div className="section-head">
          <span className="eyebrow">{t('The platform')}</span>
          <h2>{t('Everything a futures trader needs on one screen')}</h2>
          <p>{t('Markets, chart, order entry, DOM and your account, laid out the way professional desktop platforms do it.')}</p>
        </div>
        <div className="features">
          {FEATURES.map((f) => (
            <div key={f.title} className="feature">
              {'video' in f && f.video ? (
                <LoopVideo className="feature-art" src={`/illustrations/${f.video}-loop.mp4`} poster={`/illustrations/${f.video}-poster.jpg`} still={f.img} width={960} height={720} />
              ) : (
                <img className="feature-art" src={f.img} alt="" width={960} height={720} loading="lazy" decoding="async" />
              )}
              <h3><f.icon size={18} /> {t(f.title)}</h3>
              <p>{t(f.text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="markets" className="l-section l-wrap">
        <div className="section-head">
          <span className="eyebrow">{t('Markets')}</span>
          <h2>{t('Trade the contracts that move the world')}</h2>
          <p>{t('Equity index, energy, metals, rates, currencies, grains, livestock and crypto, with exchange tick sizes and tick values.')}</p>
          <LoopVideo className="markets-art" src="/illustrations/markets-loop.mp4" poster="/illustrations/markets-poster.jpg" still="/illustrations/markets.jpg" width={1400} height={905} />
        </div>
        <div className="spec-cats" role="tablist" aria-label={t('Markets')}>
          {CATEGORIES.map((c) => (
            <button key={c} role="tab" aria-selected={cat === c} className={cat === c ? 'on' : ''} onClick={() => setCat(c)}>
              {t(c === 'Equity Index' ? 'Equity index' : c === 'Interest Rates' ? 'Interest rates' : c)} <span>{INSTRUMENTS.filter((i) => i.category === c).length}</span>
            </button>
          ))}
        </div>
        <div className="table-scroll">
          <table className="spec-table">
            <thead>
              <tr>
                <th>{t('Contract')}</th>
                <th>{t('Exchange')}</th>
                <th className="r">{t('Last')}</th>
                <th className="r">{t('Change')}</th>
                <th className="r">{t('Tick')}</th>
                <th className="r">{t('Tick value')}</th>
                <th className="r">{t('Day margin')}</th>
              </tr>
            </thead>
            <tbody>
              {INSTRUMENTS.filter((i) => i.category === cat).map((i) => {
                const q = quotes[i.symbol]
                const up = (q?.change ?? 0) >= 0
                return (
                  <tr key={i.symbol}>
                    <td>
                      <b>{i.root}</b> <span className="muted">{t(i.name)}</span>
                    </td>
                    <td className="muted">{i.exchange}</td>
                    <td className="r">{q ? fmtPrice(i.symbol, q.last) : '—'}</td>
                    <td className={`r ${up ? 'up' : 'down'}`}>{q ? `${up ? '+' : ''}${q.changePct.toFixed(2)}%` : '—'}</td>
                    <td className="r">{fmtPrice(i.symbol, i.tickSize)}</td>
                    <td className="r">{formatUsd(i.tickValue)}</td>
                    <td className="r">{formatUsd(i.dayMargin)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="muted small">
          {source.state === 'live'
            ? source.delayMin
              ? t('Prices are CME Globex data delayed {n} minutes. Margins and commissions are typical retail figures.', { n: source.delayMin })
              : t('Prices are live CME Globex data. Margins and commissions are typical retail figures.')
            : t('Prices on this page come from the {brand} simulated feed. Margins and commissions are typical retail figures.', { brand: BRAND })}
        </p>
      </section>

      <section className="l-section l-wrap">
        <div className="section-head">
          <span className="eyebrow">{t('How it works')}</span>
          <h2>{t('From sign-up to first trade in two minutes')}</h2>
        </div>
        <ol className="steps">
          <li>
            <span>1</span>
            <h3>{t('Create your account')}</h3>
            <p>{t('Name, email and a password, or one click with Google.')}</p>
          </li>
          <li>
            <span>2</span>
            <h3>{t('Pick your sim balance')}</h3>
            <p>{t('$25k to $150k of practice money, and an optional daily loss limit.')}</p>
          </li>
          <li>
            <span>3</span>
            <h3>{t('Trade futures')}</h3>
            <p>{t('Start with a micro contract, set your ATM exits in ticks and place the trade.')}</p>
          </li>
        </ol>
      </section>

      <section id="pricing" className="l-section l-wrap">
        <div className="section-head">
          <span className="eyebrow">{t('Pricing')}</span>
          <h2>{t('Free to practise. Live trading when you’re ready.')}</h2>
        </div>
        <div className="plans">
          <div className="plan featured">
            <h3>Sim</h3>
            <div className="price">
              $0 <span>{t('forever')}</span>
            </div>
            <ul>
              <li><Check size={15} /> {t('Full platform: chart, DOM, ATM exits')}</li>
              <li><Check size={15} /> {t('All {n} futures contracts', { n: INSTRUMENTS.length })}</li>
              <li><Check size={15} /> {t('Simulated real-time feed')}</li>
              <li><Check size={15} /> {t('Risk controls and daily loss limit')}</li>
              <li><Check size={15} /> {t('Desktop and mobile')}</li>
            </ul>
            <Link to={cta} className="btn-primary">{ctaLabel}</Link>
          </div>
          <div className="plan">
            <h3>{t('Live')}</h3>
            <div className="price">{t('Coming soon')}</div>
            <ul>
              <li><Check size={15} /> {t('Everything in Sim')}</li>
              <li><Check size={15} /> {t('Real-time CME market data')}</li>
              <li><Check size={15} /> {t('Connect a futures brokerage account')}</li>
              <li><Check size={15} /> {t('Per-contract commissions from your broker')}</li>
            </ul>
            <button className="btn-secondary" disabled>
              <Gauge size={16} /> {t('In development')}
            </button>
          </div>
        </div>
      </section>

      <section id="faq" className="l-section l-wrap narrow">
        <div className="section-head">
          <span className="eyebrow">{t('FAQ')}</span>
          <h2>{t('Questions traders ask')}</h2>
        </div>
        <div className="faq">
          {FAQ.map(([q, a]) => (
            <details key={q}>
              <summary>{t(q)}</summary>
              <p>{t(a, { brand: BRAND })}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="cta-band">
        <div className="l-wrap cta-inner">
          <LoopVideo className="cta-art" src="/illustrations/launch-loop.mp4" poster="/illustrations/launch-poster.jpg" still="/illustrations/launch.jpg" width={1600} height={900} />
          <div>
          <h2>{t('Your first futures trade is two minutes away.')}</h2>
          <Link to={cta} className="btn-primary lg">
            {ctaLabel} <ArrowRight size={18} />
          </Link>
          </div>
        </div>
      </section>

      <footer className="l-footer">
        <div className="l-wrap">
          <div className="l-footer-top">
            <Link to="/" className="l-brand">
              <Logo size={22} /> {BRAND}
            </Link>
            <div className="l-footer-links">
              <a href="#platform">{t('Platform')}</a>
              <a href="#markets">{t('Markets')}</a>
              <a href="#pricing">{t('Pricing')}</a>
              <Link to="/login">{t('Log in')}</Link>
              <LanguageMenu up />
            </div>
          </div>
          <p className="disclaimer">
            <b>{t('Risk disclosure.')}</b>{' '}
            {t('Futures trading involves substantial risk of loss and is not suitable for all investors. You can lose more than your initial margin. Past performance, whether actual or simulated, is not indicative of future results. Simulated trading results have inherent limitations: they do not represent actual trading and may not reflect the impact of liquidity, slippage or emotion. {brand} currently offers simulated trading only and does not hold customer funds or execute orders on any exchange. CME Group contract names are used for identification only.', { brand: BRAND })}
          </p>
          <p className="muted small">© {new Date().getFullYear()} {BRAND}</p>
        </div>
      </footer>
    </div>
  )
}
