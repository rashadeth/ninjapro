import {
  DownSmallRegular as ChevronDown,
  QuestionRegular as CircleHelp,
  AddCircleRegular as AddIcon,
  ExitRegular as LogOut,
  Refresh2Regular as RotateCcw,
  Settings3Regular as Settings,
} from '@mingcute/react/core-regular'
import { useEffect, useRef, useState } from 'react'
import { logOut, useUser } from '../lib/auth'
import { BRAND } from '../lib/brand'
import { t } from '../lib/i18n'
import { UserAvatar } from './Avatar'
import LanguageMenu from './LanguageMenu'
import { sessionStatus } from '../lib/instruments'
import { formatUsd } from '../lib/market'
import { useFeedSource } from '../lib/liveFeed'
import { useFeedStatus, useQuotes } from '../lib/prices'
import { navigate } from '../lib/router'
import { accountSummary, unloadAccount, useSim } from '../lib/sim'
import Logo from './Logo'
import { openDeposit } from '../lib/depositFlow'

type Props = { onSettings: (tab?: 'profile' | 'risk' | 'account') => void; onHelp: () => void }

export default function TopBar({ onSettings, onHelp }: Props) {
  const s = useSim()
  useQuotes() // keep P&L live
  const user = useUser()
  const feed = useFeedStatus()
  const source = useFeedSource()
  const sum = accountSummary(s)
  const session = sessionStatus()
  const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '')
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  return (
    <header className="topbar">
      <a className="brand" href="/" aria-label={t('Home')} onClick={(e) => (e.preventDefault(), navigate('/'))}>
        <Logo />
        <span className="brand-name">{BRAND}</span>
      </a>

      <div className="account-pill" title={t('Practice account: simulated money, live-style fills')}>
        <span className="sim-badge">{t('Sim')}</span>
        Sim101
      </div>
      <button className="deposit-btn hide-sm" onClick={openDeposit}>
        <AddIcon size={15} /> {t('Deposit')}
      </button>

      <div className="kpis">
        <div className="kpi">
          <span>{t('Net liq')}</span>
          <b>{formatUsd(sum.equity)}</b>
        </div>
        <div className="kpi">
          <span>{t('Day P&L')}</span>
          <b className={tone(sum.dayPnl)}>{formatUsd(sum.dayPnl, true)}</b>
        </div>
        <div className="kpi hide-sm">
          <span>{t('Open P&L')}</span>
          <b className={tone(sum.open)}>{formatUsd(sum.open, true)}</b>
        </div>
        <div className="kpi hide-md">
          <span>{t('Excess margin')}</span>
          <b>{formatUsd(sum.excess)}</b>
        </div>
        {sum.dailyLossLimit > 0 && (
          <div className="kpi hide-md">
            <span>{t('Loss limit left')}</span>
            <b className={sum.locked ? 'down' : ''}>{sum.locked ? t('Locked') : formatUsd(Math.max(0, sum.lossLimitLeft))}</b>
          </div>
        )}
      </div>

      <div className={`session hide-sm ${session.open ? 'open' : 'closed'}`} title={t('CME Globex session (sim feed trades around the clock)')}>
        CME {t(session.label)}
      </div>
      <div
        className={`status ${feed} ${source.state === 'live' ? (source.delayMin ? 'real delayed' : 'real') : ''}`}
        title={
          source.state === 'live'
            ? source.delayMin
              ? t('CME prices delayed {n} minutes. Real-time prices come with a live brokerage connection.', { n: source.delayMin })
              : t('Live CME prices from Databento')
            : source.state === 'sim' && source.reason === 'no-key'
              ? t('Live prices are not set up yet: add a Databento API key to the price server.')
              : source.state === 'sim' && source.reason === 'error'
                ? `${t('Live prices unavailable')}: ${source.message ?? ''}`
                : t('Simulated prices')
        }
      >
        <span className="dot" />
        {source.state === 'live' && source.delayMin > 0 && feed === 'live' && <span className="show-sm">{t('Delayed {n} min', { n: source.delayMin })}</span>}
        <span className="hide-sm">
          {feed !== 'live' ? (feed === 'connecting' ? t('Connecting') : t('Reconnecting')) : source.state === 'live' ? (source.delayMin ? t('Delayed {n} min · CME', { n: source.delayMin }) : t('Live · CME')) : t('Sim feed')}
        </span>
      </div>

      <LanguageMenu compact />
      <div className="user-menu" ref={menuRef}>
        <button className="avatar-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={t('Account menu')}>
          <span className="avatar">{user && <UserAvatar user={user} size={30} />}</span>
          <ChevronDown size={14} className="hide-sm" />
        </button>
        {open && (
          <div className="menu" role="menu">
            <div className="menu-head">
              {user && <UserAvatar user={user} size={40} />}
              <div>
                <b>{user?.name}</b>
                <span>{user?.email}</span>
              </div>
            </div>
            <button role="menuitem" onClick={() => (setOpen(false), openDeposit())}>
              <AddIcon size={15} /> {t('Deposit funds')}
            </button>
            <button role="menuitem" onClick={() => (setOpen(false), onSettings('profile'))}>
              <Settings size={15} /> {t('Settings')}
            </button>
            <button role="menuitem" onClick={() => (setOpen(false), onSettings('risk'))}>
              <RotateCcw size={15} /> {t('Risk & sim account')}
            </button>
            <button role="menuitem" onClick={() => (setOpen(false), onHelp())}>
              <CircleHelp size={15} /> {t('Help & shortcuts')}
            </button>
            <hr />
            <button
              role="menuitem"
              onClick={() => {
                unloadAccount()
                logOut()
                navigate('/')
              }}
            >
              <LogOut size={15} /> {t('Log out')}
            </button>
          </div>
        )}
      </div>
    </header>
  )
}
