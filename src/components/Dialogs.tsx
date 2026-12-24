import {
  CloseRegular as X,
} from '@mingcute/react/core-regular'
import { useEffect, useState, type ReactNode } from 'react'
import { deleteAccount, updateUser, useUser } from '../lib/auth'
import { BRAND } from '../lib/brand'
import { usePendingOrder } from '../lib/confirm'
import { AvatarPicker, defaultAvatar } from './Avatar'
import { LANGUAGES, setLang, t, useLang } from '../lib/i18n'
import { fmtPrice, inst } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { quote } from '../lib/prices'
import { navigate } from '../lib/router'
import { notify, resetAccount, setDailyLossLimit, useSim } from '../lib/sim'

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [onClose])
  return (
    <div className="modal-scrim" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('Close')}>
            <X size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** Shown before an order is sent when "Confirm orders" is on. */
export function ConfirmOrderDialog() {
  const p = usePendingOrder()
  useEffect(() => {
    if (!p) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Enter') p.resolve(true)
      if (e.key === 'Escape') p.resolve(false)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [p])
  if (!p) return null
  const o = p.order
  const spec = inst(o.symbol)
  const q = quote(o.symbol)
  const px = o.type === 'market' ? (o.side === 'buy' ? q?.ask : q?.bid) : o.price
  const b = o.bracket
  const usd = (t: number) => formatUsd(t * spec.tickValue * o.qty)
  return (
    <div className="modal-scrim" onMouseDown={() => p.resolve(false)}>
      <div className="modal confirm" role="alertdialog" aria-modal="true" onMouseDown={(e) => e.stopPropagation()}>
        <div className={`confirm-banner ${o.side}`}>
          {o.side === 'buy' ? t('Buy') : t('Sell')} {o.qty} {o.symbol}
          <span>
            {o.type === 'market' ? t('Market') : o.type === 'limit' ? t('Limit') : t('Stop')}
            {px !== undefined && ` @ ${fmtPrice(o.symbol, px)}`}
          </span>
        </div>
        <dl className="confirm-rows">
          <div><dt>{t('Contract')}</dt><dd>{t(spec.name)} · {spec.month}</dd></div>
          <div><dt>{t('Time in force')}</dt><dd>{o.tif ?? 'DAY'}</dd></div>
          <div><dt>{t('Day margin')}</dt><dd>{formatUsd(spec.dayMargin * o.qty)}</dd></div>
          <div><dt>{t('Commission')}</dt><dd>{t('{amount} per side', { amount: formatUsd(spec.commission * o.qty) })}</dd></div>
          <div><dt>{t('Value of 1 tick')}</dt><dd>{formatUsd(spec.tickValue * o.qty)}</dd></div>
          {b?.tpTicks && <div><dt>{t('Profit target')}</dt><dd className="up">{t('{n} ticks', { n: b.tpTicks })} · {usd(b.tpTicks)}</dd></div>}
          {b?.slTicks && <div><dt>{t('Stop loss')}</dt><dd className="down">{t('{n} ticks', { n: b.slTicks })} · −{usd(b.slTicks)}</dd></div>}
          {b?.trailTicks && <div><dt>{t('Trailing stop')}</dt><dd>{t('{n} ticks behind', { n: b.trailTicks })}</dd></div>}
          {b?.beTicks && <div><dt>{t('Breakeven')}</dt><dd>{t('after +{n} ticks', { n: b.beTicks })}</dd></div>}
        </dl>
        <div className="modal-actions">
          <button className="btn-secondary" onClick={() => p.resolve(false)}>{t('Cancel')}</button>
          <button className={o.side === 'buy' ? 'btn-buy' : 'btn-sell'} onClick={() => p.resolve(true)} autoFocus>
            {o.side === 'buy' ? t('Confirm buy') : t('Confirm sell')}
          </button>
        </div>
      </div>
    </div>
  )
}

type SettingsTab = 'profile' | 'risk' | 'account'

export function SettingsDialog({ initial, onClose }: { initial: SettingsTab; onClose: () => void }) {
  const user = useUser()!
  const s = useSim()
  const lang = useLang()
  const [tab, setTab] = useState<SettingsTab>(initial)
  const [name, setName] = useState(user.name)
  const [limit, setLimit] = useState(String(s.dailyLossLimit || ''))
  const [balance, setBalance] = useState(user.startingCash)
  const [confirmReset, setConfirmReset] = useState(false)
  const [deleteText, setDeleteText] = useState('')
  const [saved, setSaved] = useState('')

  const flash = (msg: string) => {
    setSaved(msg)
    setTimeout(() => setSaved(''), 2200)
  }

  return (
    <Modal title={t('Settings')} onClose={onClose} wide>
      <div className="settings">
        <nav className="settings-nav">
          {(['profile', 'risk', 'account'] as SettingsTab[]).map((tab_) => (
            <button key={tab_} className={tab === tab_ ? 'on' : ''} onClick={() => setTab(tab_)}>
              {tab_ === 'profile' ? t('Profile & trading') : tab_ === 'risk' ? t('Risk & sim account') : t('Account')}
            </button>
          ))}
        </nav>
        <div className="settings-body">
          {tab === 'profile' && (
            <>
              <div className="setting-row col">
                <b>{t('Profile picture')}</b>
                <AvatarPicker
                  value={user.avatar ?? (user.picture ? '' : defaultAvatar(user.id))}
                  onChange={(id) => (updateUser({ avatar: id }), flash(t('Picture saved')))}
                  picture={user.picture}
                />
              </div>
              <label className="form-field">
                <span>{t('Display name')}</span>
                <input value={name} onChange={(e) => setName(e.target.value)} />
              </label>
              <label className="form-field">
                <span>{t('Email')}</span>
                <input value={user.email} disabled />
              </label>
              <button className="btn-primary sm" disabled={!name.trim() || name === user.name} onClick={() => (updateUser({ name: name.trim() }), flash(t('Name saved')))}>
                {t('Save name')}
              </button>
              <div className="setting-row">
                <div>
                  <b>{t('Confirm orders')}</b>
                  <p>{t('Show a summary with margin, commission and exits before every order is sent.')}</p>
                </div>
                <button
                  role="switch"
                  aria-label={t('Confirm orders')}
                  aria-checked={user.prefs.confirmOrders}
                  className={`switch ${user.prefs.confirmOrders ? 'on up' : ''}`}
                  onClick={() => updateUser({ prefs: { confirmOrders: !user.prefs.confirmOrders } })}
                >
                  <i />
                </button>
              </div>
              <label className="form-field setting-row col">
                <b>{t('Language')}</b>
                <select className="select" value={lang} onChange={(e) => setLang(e.target.value as typeof lang)}>
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}

          {tab === 'risk' && (
            <>
              <div className="setting-row col">
                <b>{t('Daily loss limit')}</b>
                <p>{t('When today’s P&L (realized, open and commissions) drops to this loss, {brand} flattens every position, cancels working orders and blocks new entries until the next CME session. Leave empty to turn off.', { brand: BRAND })}</p>
                <div className="inline-form">
                  <div className="money-input">
                    <span>$</span>
                    <input inputMode="numeric" placeholder={t('e.g. 1000')} value={limit} onChange={(e) => setLimit(e.target.value.replace(/[^\d]/g, ''))} />
                  </div>
                  <button className="btn-primary sm" onClick={() => (setDailyLossLimit(Number(limit) || 0), flash(Number(limit) ? t('Loss limit saved') : t('Loss limit off')))}>
                    {t('Save')}
                  </button>
                </div>
              </div>
              <div className="setting-row col">
                <b>{t('Reset sim account')}</b>
                <p>{t('Closes everything and starts over with a fresh balance. Your trade history is cleared.')}</p>
                <div className="chips">
                  {[25_000, 50_000, 100_000, 150_000].map((v) => (
                    <button key={v} className={balance === v ? 'on' : ''} onClick={() => setBalance(v)}>
                      ${v / 1000}k
                    </button>
                  ))}
                </div>
                {confirmReset ? (
                  <div className="inline-form">
                    <span className="muted">{t('Reset to {amount}?', { amount: formatUsd(balance) })}</span>
                    <button className="btn-secondary sm" onClick={() => setConfirmReset(false)}>{t('Keep')}</button>
                    <button
                      className="btn-danger sm"
                      onClick={() => {
                        updateUser({ startingCash: balance })
                        resetAccount(balance)
                        setConfirmReset(false)
                        flash(t('Account reset'))
                      }}
                    >
                      {t('Reset account')}
                    </button>
                  </div>
                ) : (
                  <button className="btn-secondary sm" onClick={() => setConfirmReset(true)}>{t('Reset to {amount}', { amount: formatUsd(balance) })}</button>
                )}
              </div>
            </>
          )}

          {tab === 'account' && (
            <>
              <div className="setting-row col">
                <b>{t('Live trading')}</b>
                <p>{t('{brand} currently runs on a simulated account and a simulated market data feed. Connecting a live futures broker and CME data feed is on the roadmap.', { brand: BRAND })}</p>
              </div>
              <div className="setting-row col danger-zone">
                <b>{t('Delete account')}</b>
                <p>{t('Permanently deletes your account, profile and sim account. This can’t be undone.')}</p>
                <div className="inline-form">
                  <input placeholder={t('Type "delete" to confirm')} value={deleteText} onChange={(e) => setDeleteText(e.target.value)} />
                  <button
                    className="btn-danger sm"
                    disabled={!['delete', t('delete').toLowerCase()].includes(deleteText.trim().toLowerCase())}
                    onClick={async () => {
                      try {
                        await deleteAccount()
                        navigate('/')
                      } catch (e) {
                        notify(e instanceof Error ? t(e.message) : t('Something went wrong'), 'error')
                      }
                    }}
                  >
                    {t('Delete account')}
                  </button>
                </div>
              </div>
            </>
          )}
          {saved && <div className="saved">{saved}</div>}
        </div>
      </div>
    </Modal>
  )
}

export function HelpDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal title={t('Help & shortcuts')} onClose={onClose} wide>
      <div className="help">
        <section>
          <h3>{t('Placing orders')}</h3>
          <ul>
            <li>{t('Order entry panel: choose Market, Limit or Stop, set contracts, then Buy or Sell.')}</li>
            <li>{t('Chart: right-click any price for Buy/Sell Limit and Stop. Drag an order line to move it.')}</li>
            <li>{t('DOM: click the Buy column to buy at that price, Sell column to sell. Click an order to cancel it.')}</li>
            <li>{t('Market orders fill at the ask (buys) or bid (sells). Limits fill at your price or better.')}</li>
          </ul>
        </section>
        <section>
          <h3>{t('ATM exits')}</h3>
          <ul>
            <li>{t('Profit target and stop loss are set in ticks and attach to every entry as an OCO pair.')}</li>
            <li>{t('Trailing stop follows price by a fixed number of ticks. Breakeven moves the stop to entry +1 tick after the profit you set.')}</li>
          </ul>
        </section>
        <section>
          <h3>{t('Keyboard')}</h3>
          <div className="keys">
            <span><kbd>B</kbd> {t('Buy market')}</span>
            <span><kbd>S</kbd> {t('Sell market')}</span>
            <span><kbd>F</kbd> {t('Flatten this contract')}</span>
            <span><kbd>C</kbd> {t('Cancel orders on this contract')}</span>
            <span><kbd>Esc</kbd> {t('Close dialogs')}</span>
          </div>
          <p className="muted small">{t('Shortcuts work when you’re not typing in a field.')}</p>
        </section>
        <section>
          <h3>{t('Futures basics')}</h3>
          <ul>
            <li>{t('Each contract moves in ticks with a fixed dollar value, e.g. ES: 0.25 = $12.50, MES: 0.25 = $1.25.')}</li>
            <li>{t('Day margin is the cash held per open contract. Commission is charged per contract, per side.')}</li>
            <li>{t('Micros (MES, MNQ, MCL, MGC) are 1/10 the size of the full contract: the best place to start.')}</li>
          </ul>
        </section>
      </div>
    </Modal>
  )
}
