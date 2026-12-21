import {
  ArrowLeftRegular as ArrowLeft,
  BankCardRegular as CardIcon,
  BankRegular as BankIcon,
  CloseRegular as X,
  Transfer3Regular as WireIcon,
} from '@mingcute/react/core-regular'
import { CheckCircleFilled as Check, CheckFilled as Tick } from '@mingcute/react/core-filled'
import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { closeDeposit, useDepositFlow } from '../lib/depositFlow'
import { formatUsd } from '../lib/market'
import { accountSummary, deposit, notify, useSim } from '../lib/sim'

type Step = 'amount' | 'method' | 'review' | 'status'
type Method = 'bank' | 'wire' | 'card'

const MIN = 100
const MAX = 250_000
const PRESETS = [1_000, 5_000, 10_000, 25_000]

const METHODS: { id: Method; icon: typeof BankIcon; name: string; speed: string; fee: (a: number) => number; feeText: string }[] = [
  { id: 'bank', icon: BankIcon, name: 'Bank transfer', speed: '1 to 3 business days', fee: () => 0, feeText: 'Free' },
  { id: 'wire', icon: WireIcon, name: 'Wire transfer', speed: 'Same business day', fee: () => 25, feeText: '$25 fee' },
  { id: 'card', icon: CardIcon, name: 'Debit card', speed: 'Instant', fee: (a) => Math.round(a * 0.029 * 100) / 100, feeText: '2.9% fee' },
]

export default function DepositFlow() {
  return useDepositFlow() ? <Flow /> : null
}

function Flow() {
  const sum = accountSummary(useSim())
  const [step, setStep] = useState<Step>('amount')
  const [text, setText] = useState('5000')
  const [method, setMethod] = useState<Method>('bank')
  const [stage, setStage] = useState(0) // status: 0 requested, 1 processing, 2 available

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDeposit()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const amount = Math.round((parseFloat(text.replace(/,/g, '')) || 0) * 100) / 100
  const m = METHODS.find((x) => x.id === method)!
  const fee = m.fee(amount)
  const valid = amount >= MIN && amount <= MAX
  const stepNo = { amount: 1, method: 2, review: 3, status: 4 }[step]
  const back = step === 'method' ? 'amount' : step === 'review' ? 'method' : null

  const submit = () => {
    setStep('status')
    setStage(0)
    // Sim: no real money moves; walk the status through so the flow feels like the real thing.
    setTimeout(() => setStage(1), 700)
    setTimeout(() => {
      deposit(amount)
      setStage(2)
      notify(t('Deposit of {amount} is ready to trade', { amount: formatUsd(amount) }), 'info')
    }, 2200)
  }

  const STATUS = [t('Deposit requested'), t('Processing'), t('Available to trade')]

  return (
    <div className="flow-scrim" onMouseDown={() => step !== 'status' && closeDeposit()}>
      <div className="flow deposit" role="dialog" aria-modal="true" aria-label={t('Deposit funds')} onMouseDown={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        <header className="flow-head">
          {back ? (
            <button className="icon-btn" onClick={() => setStep(back)} aria-label={t('Back')}><ArrowLeft size={20} /></button>
          ) : (
            <span className="flow-head-gap" />
          )}
          <div className="flow-title">
            <b>{step === 'status' ? t('Deposit status') : step === 'review' ? t('Review deposit') : step === 'method' ? t('Choose how to pay') : t('Deposit funds')}</b>
            <span>{t('Step {n} of 4', { n: stepNo })}</span>
          </div>
          <button className="icon-btn" onClick={closeDeposit} aria-label={t('Close')}><X size={20} /></button>
        </header>
        <div className="flow-progress" aria-hidden="true"><i style={{ width: `${(stepNo / 4) * 100}%` }} /></div>

        {step === 'amount' && (
          <div className="flow-body">
            <div className="dep-amount">
              <label htmlFor="dep-amt">{t('How much do you want to add?')}</label>
              <div className="dep-input">
                <span>$</span>
                <input id="dep-amt" inputMode="decimal" value={text} autoFocus onChange={(e) => setText(e.target.value.replace(/[^\d.,]/g, ''))} />
              </div>
              <p className={`flow-help ${text && !valid ? 'down' : ''}`}>
                {text && !valid ? t('Enter between {min} and {max}', { min: formatUsd(MIN), max: formatUsd(MAX) }) : t('Cash balance now {amount}', { amount: formatUsd(sum.cash) })}
              </p>
            </div>
            <div className="qty-presets dep-presets">
              {PRESETS.map((p) => (
                <button key={p} className={amount === p ? 'on' : ''} onClick={() => setText(String(p))}>{formatUsd(p).replace('.00', '')}</button>
              ))}
            </div>
          </div>
        )}

        {step === 'method' && (
          <div className="flow-body">
            <div className="dep-methods" role="radiogroup" aria-label={t('Payment method')}>
              {METHODS.map((x) => (
                <button key={x.id} role="radio" aria-checked={method === x.id} className={`dep-method ${method === x.id ? 'on' : ''}`} onClick={() => setMethod(x.id)}>
                  <span className="dep-method-icon"><x.icon size={22} /></span>
                  <span className="dep-method-text">
                    <b>{t(x.name)}</b>
                    <small>{t(x.speed)} · {t(x.feeText)}</small>
                  </span>
                  <span className="dep-radio" />
                </button>
              ))}
            </div>
            <p className="flow-help">{t('Deposits come from an account in your own name.')}</p>
          </div>
        )}

        {step === 'review' && (
          <div className="flow-body">
            <div className="flow-banner buy">
              <span>{t('You are adding')}</span>
              <b>{formatUsd(amount)}</b>
            </div>
            <dl className="confirm-rows">
              <div><dt>{t('From')}</dt><dd>{t(m.name)}</dd></div>
              <div><dt>{t('To')}</dt><dd>Sim101</dd></div>
              <div><dt>{t('Fee')}</dt><dd>{fee ? formatUsd(fee) : t('Free')}</dd></div>
              <div><dt>{t('Total charged')}</dt><dd>{formatUsd(amount + fee)}</dd></div>
              <div><dt>{t('Arrives')}</dt><dd>{t(m.speed)}</dd></div>
              <div><dt>{t('Cash balance after')}</dt><dd>{formatUsd(sum.cash + amount)}</dd></div>
            </dl>
            <p className="flow-help">{t('Sim account: this adds practice money only. No real payment is made.')}</p>
          </div>
        )}

        {step === 'status' && (
          <div className="flow-body flow-done">
            {stage === 2 ? <span className="flow-icon up"><Check size={56} /></span> : <span className="dep-spinner" aria-hidden="true" />}
            <h3>{stage === 2 ? t('Funds available') : t('Adding {amount}', { amount: formatUsd(amount) })}</h3>
            <ol className="dep-timeline" aria-live="polite">
              {STATUS.map((label, i) => (
                <li key={label} className={i < stage || stage === 2 ? 'done' : i === stage ? 'now' : ''}>
                  <i>{(i < stage || stage === 2) && <Tick size={12} />}</i>
                  {label}
                </li>
              ))}
            </ol>
            {stage === 2 && <p>{t('Cash balance {amount}', { amount: formatUsd(sum.cash) })}</p>}
          </div>
        )}

        <footer className="flow-foot">
          {step === 'amount' && <button className="btn-primary" disabled={!valid} onClick={() => setStep('method')}>{t('Continue')}</button>}
          {step === 'method' && <button className="btn-primary" onClick={() => setStep('review')}>{t('Continue')}</button>}
          {step === 'review' && (
            <>
              <button className="btn-secondary" onClick={() => setStep('amount')}>{t('Edit')}</button>
              <button className="btn-primary" onClick={submit} autoFocus>{t('Deposit {amount}', { amount: formatUsd(amount) })}</button>
            </>
          )}
          {step === 'status' && (
            <button className="btn-primary" disabled={stage < 2} onClick={closeDeposit}>{stage < 2 ? t('Processing') : t('Start trading')}</button>
          )}
        </footer>
      </div>
    </div>
  )
}
