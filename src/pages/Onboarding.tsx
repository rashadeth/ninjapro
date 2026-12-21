import {
  ArrowLeftRegular as ArrowLeft,
  ArrowRightRegular as ArrowRight,
  CheckRegular as Check,
} from '@mingcute/react/core-regular'
import { useState } from 'react'
import Logo from '../components/Logo'
import { logOut, updateUser, useUser, type Experience } from '../lib/auth'
import LanguageMenu from '../components/LanguageMenu'
import { AvatarArt, AvatarPicker, defaultAvatar } from '../components/Avatar'
import { BRAND } from '../lib/brand'
import { t } from '../lib/i18n'
import { navigate } from '../lib/router'
import { resetAccount, setDailyLossLimit, sim } from '../lib/sim'

const EXPERIENCE: { id: Experience; title: string; text: string }[] = [
  { id: 'new', title: 'New to futures', text: "I'm learning how contracts, ticks and margin work." },
  { id: 'some', title: 'Traded a little', text: "I've traded stocks, crypto or a few futures trades." },
  { id: 'active', title: 'Active futures trader', text: 'I trade ES, NQ, CL or similar regularly.' },
]

const BALANCES = [
  { v: 25_000, note: 'Tight risk, like a small funded account' },
  { v: 50_000, note: 'The most common evaluation size' },
  { v: 100_000, note: 'Room for full-size contracts' },
  { v: 150_000, note: 'Multiple contracts across markets' },
]

const LIMITS = [0, 500, 1_000, 2_000, 3_000]

export default function Onboarding() {
  const user = useUser()!
  const [step, setStep] = useState(0)
  const [exp, setExp] = useState<Experience | null>(null)
  const [balance, setBalance] = useState(50_000)
  const [limit, setLimit] = useState(1_000)
  const [ack, setAck] = useState(false)
  const [avatar, setAvatar] = useState(user.avatar ?? (user.picture ? '' : defaultAvatar(user.id)))

  const finish = () => {
    updateUser({ onboarded: true, avatar, experience: exp ?? 'new', startingCash: balance })
    // updateUser loads this user's account; start it at the chosen balance and limit.
    if (sim.get().startingCash !== balance) resetAccount(balance)
    setDailyLossLimit(limit)
    navigate('/app', { replace: true })
  }

  const steps = [t('Profile picture'), t('Experience'), t('Sim account'), t('Risk')]
  const last = steps.length - 1
  const canNext = step === 1 ? !!exp : step === last ? ack : true

  return (
    <div className="onboarding">
      <header className="ob-top">
        <span className="auth-brand">
          <Logo size={24} /> {BRAND}
        </span>
        <div className="row-gap center-y">
        <LanguageMenu />
        <button
          className="link"
          onClick={() => {
            logOut()
            navigate('/')
          }}
        >
          {t('Log out')}
        </button>
        </div>
      </header>

      <div className="ob-card">
        <ol className="ob-steps">
          {steps.map((s, i) => (
            <li key={s} className={i < step ? 'done' : i === step ? 'on' : ''}>
              <span>{i < step ? <Check size={13} /> : i + 1}</span>
              {s}
            </li>
          ))}
        </ol>

        {step === 0 && (
          <>
            <h1>{t('Welcome, {name}. Pick your trader character.', { name: user.name.split(' ')[0] })}</h1>
            <p className="muted">{t('It shows in the top bar and on your account. You can change it any time in Settings.')}</p>
            <div className="avatar-preview">
              {avatar ? <AvatarArt id={avatar} size={72} /> : <img className="avatar-img" src={user.picture} width={72} height={72} alt="" referrerPolicy="no-referrer" />}
              <b>{user.name}</b>
            </div>
            <AvatarPicker value={avatar} onChange={setAvatar} picture={user.picture} />
          </>
        )}

        {step === 1 && (
          <>
            <h1>{t('Welcome, {name}. How much futures experience do you have?', { name: user.name.split(' ')[0] })}</h1>
            <p className="muted">{t('We’ll suggest a starting contract to match.')}</p>
            <div className="choice-list">
              {EXPERIENCE.map((e) => (
                <button key={e.id} className={`choice ${exp === e.id ? 'on' : ''}`} onClick={() => setExp(e.id)}>
                  <b>{t(e.title)}</b>
                  <span>{t(e.text)}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1>{t('Choose your sim account balance')}</h1>
            <p className="muted">{t('Practice money for your simulated account. You can reset it any time in Settings.')}</p>
            <div className="choice-grid">
              {BALANCES.map((b) => (
                <button key={b.v} className={`choice ${balance === b.v ? 'on' : ''}`} onClick={() => setBalance(b.v)}>
                  <b>${b.v.toLocaleString()}</b>
                  <span>{t(b.note)}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h1>{t('Set a daily loss limit')}</h1>
            <p className="muted">
              {t('Professional traders cap their losses each day. If today’s P&L reaches this loss, {brand} flattens your positions and pauses trading until the next session.', { brand: BRAND })}
            </p>
            <div className="chips big">
              {LIMITS.map((l) => (
                <button key={l} className={limit === l ? 'on' : ''} onClick={() => setLimit(l)}>
                  {l ? `$${l.toLocaleString()}` : t('No limit')}
                </button>
              ))}
            </div>
            <div className="ob-suggest">
              <b>{t('Suggested first contract:')}</b>{' '}
              {exp === 'active'
                ? t('ES or NQ: you know the size. Keep the loss limit on.')
                : t('MES (Micro E-mini S&P 500). Each 0.25 tick is $1.25, with $50 day margin.')}
            </div>
            <label className="check terms">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              <span>{t('I understand this is a simulated account. Simulated results don’t reflect real trading, and real futures trading can lose more than the initial margin.')}</span>
            </label>
          </>
        )}

        <div className="ob-actions">
          {step > 0 ? (
            <button className="btn-secondary" onClick={() => setStep(step - 1)}>
              <ArrowLeft size={16} /> {t('Back')}
            </button>
          ) : (
            <span />
          )}
          {step < last ? (
            <button className="btn-primary" disabled={!canNext} onClick={() => setStep(step + 1)}>
              {t('Continue')} <ArrowRight size={16} />
            </button>
          ) : (
            <button className="btn-primary" disabled={!canNext} onClick={finish}>
              {t('Open the platform')} <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
