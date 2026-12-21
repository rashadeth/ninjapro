import {
  ArrowLeftRegular as ArrowLeft,
  BankCardRegular as CardIcon,
  BankRegular as BankIcon,
  CloseRegular as X,
  CopyRegular as CopyIcon,
  CurrencyBitcoinRegular as BtcIcon,
  CurrencyDollarRegular as CashIcon,
  EthereumRegular as EthIcon,
  PaypalRegular as PaypalIcon,
  AppleRegular as AppleIcon,
  SafeAlertRegular as AlertIcon,
  Transfer3Regular as WireIcon,
  UsdCoinUsdcRegular as UsdcIcon,
} from '@mingcute/react/core-regular'
import { CheckCircleFilled as Check, CheckFilled as Tick } from '@mingcute/react/core-filled'
import { useEffect, useState } from 'react'
import { t } from '../lib/i18n'
import { closeDeposit, useDepositFlow } from '../lib/depositFlow'
import { formatUsd } from '../lib/market'
import { accountSummary, deposit, notify, useSim } from '../lib/sim'

type Step = 'amount' | 'method' | 'review' | 'send' | 'status'
type Kind = 'app' | 'crypto' | 'bank'
type Method = {
  id: string
  kind: Kind
  icon: typeof BankIcon
  name: string
  speed: string
  fee: (a: number) => number
  feeText: string
  coin?: { code: string; network: string; rate: number; confirms: number }
}

const MIN = 100
const MAX = 250_000
const PRESETS = [1_000, 5_000, 10_000, 25_000]

// Example fees and timings for the prototype; a real provider sets these.
const METHODS: Method[] = [
  { id: 'cashapp', kind: 'app', icon: CashIcon, name: 'Cash App', speed: 'Instant', fee: () => 0, feeText: 'Free' },
  { id: 'paypal', kind: 'app', icon: PaypalIcon, name: 'PayPal', speed: 'Instant', fee: (a) => Math.round(a * 0.015 * 100) / 100, feeText: '1.5% fee' },
  { id: 'applepay', kind: 'app', icon: AppleIcon, name: 'Apple Pay', speed: 'Instant', fee: () => 0, feeText: 'Free' },
  { id: 'card', kind: 'app', icon: CardIcon, name: 'Debit card', speed: 'Instant', fee: (a) => Math.round(a * 0.029 * 100) / 100, feeText: '2.9% fee' },
  { id: 'btc', kind: 'crypto', icon: BtcIcon, name: 'Bitcoin', speed: 'About 20 minutes', fee: () => 0, feeText: 'Network fee only',
    coin: { code: 'BTC', network: 'Bitcoin', rate: 100_000, confirms: 2 } },
  { id: 'usdc', kind: 'crypto', icon: UsdcIcon, name: 'USDC', speed: 'About 2 minutes', fee: () => 0, feeText: 'Network fee only',
    coin: { code: 'USDC', network: 'Ethereum', rate: 1, confirms: 12 } },
  { id: 'eth', kind: 'crypto', icon: EthIcon, name: 'Ethereum', speed: 'About 2 minutes', fee: () => 0, feeText: 'Network fee only',
    coin: { code: 'ETH', network: 'Ethereum', rate: 4_000, confirms: 12 } },
  { id: 'bank', kind: 'bank', icon: BankIcon, name: 'Bank transfer', speed: '1 to 3 business days', fee: () => 0, feeText: 'Free' },
  { id: 'wire', kind: 'bank', icon: WireIcon, name: 'Wire transfer', speed: 'Same business day', fee: () => 25, feeText: '$25 fee' },
]
const GROUPS: [Kind, string][] = [['app', 'Instant'], ['crypto', 'Crypto'], ['bank', 'Bank']]

// Deliberately not a valid address on any network: this is practice only.
const practiceAddress = (code: string) => `practice-${code.toLowerCase()}-7f3a9c21e4b8d06f5a1c9e3b72d4`

export default function DepositFlow() {
  return useDepositFlow() ? <Flow /> : null
}

function Flow() {
  const sum = accountSummary(useSim())
  const [step, setStep] = useState<Step>('amount')
  const [text, setText] = useState('5000')
  const [methodId, setMethodId] = useState('cashapp')
  const [stage, setStage] = useState(0)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeDeposit()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const amount = Math.round((parseFloat(text.replace(/,/g, '')) || 0) * 100) / 100
  const m = METHODS.find((x) => x.id === methodId)!
  const coin = m.coin
  const coinAmount = coin ? amount / coin.rate : 0
  const coinText = coin ? `${coinAmount.toLocaleString('en-US', { maximumFractionDigits: coin.rate > 1 ? 6 : 2 })} ${coin.code}` : ''
  const fee = m.fee(amount)
  const valid = amount >= MIN && amount <= MAX
  const order: Step[] = coin ? ['amount', 'method', 'review', 'send', 'status'] : ['amount', 'method', 'review', 'status']
  const stepNo = order.indexOf(step) + 1
  const back = step === 'method' || step === 'review' || step === 'send' ? order[order.indexOf(step) - 1] : null

  // Status steps by method type. Sim: no real money moves; the status walks through on timers.
  const STATUS = coin
    ? [t('Payment seen on the network'), t('Confirming: {n} confirmations', { n: coin.confirms }), t('Available to trade')]
    : m.kind === 'app'
      ? [t('Approve in {app}', { app: t(m.name) }), t('Payment approved'), t('Available to trade')]
      : [t('Deposit requested'), t('Processing'), t('Available to trade')]

  const run = () => {
    setStep('status')
    setStage(0)
    setTimeout(() => setStage(1), 900)
    setTimeout(() => {
      deposit(amount)
      setStage(2)
      notify(t('Deposit of {amount} is ready to trade', { amount: formatUsd(amount) }), 'info')
    }, 2600)
  }
  const copy = () => {
    navigator.clipboard?.writeText(practiceAddress(coin!.code)).catch(() => {})
    setCopied(true)
    setTimeout(() => setCopied(false), 1600)
  }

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
            <b>{step === 'status' ? t('Deposit status') : step === 'send' ? t('Send {coin}', { coin: coin?.code ?? '' }) : step === 'review' ? t('Review deposit') : step === 'method' ? t('Choose how to pay') : t('Deposit funds')}</b>
            <span>{t('Step {n} of {total}', { n: stepNo, total: order.length })}</span>
          </div>
          <button className="icon-btn" onClick={closeDeposit} aria-label={t('Close')}><X size={20} /></button>
        </header>
        <div className="flow-progress" aria-hidden="true"><i style={{ width: `${(stepNo / order.length) * 100}%` }} /></div>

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
            {GROUPS.map(([kind, label]) => (
              <div key={kind} className="dep-group">
                <h4>{t(label)}</h4>
                <div className="dep-methods" role="radiogroup" aria-label={t(label)}>
                  {METHODS.filter((x) => x.kind === kind).map((x) => (
                    <button key={x.id} role="radio" aria-checked={methodId === x.id} className={`dep-method ${methodId === x.id ? 'on' : ''}`} onClick={() => setMethodId(x.id)}>
                      <span className="dep-method-icon"><x.icon size={22} /></span>
                      <span className="dep-method-text">
                        <b>{t(x.name)}</b>
                        <small>{t(x.speed)} · {t(x.feeText)}</small>
                      </span>
                      <span className="dep-radio" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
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
              {coin && <div><dt>{t('You send')}</dt><dd>{coinText}</dd></div>}
              {coin && <div><dt>{t('Network')}</dt><dd>{coin.network}</dd></div>}
              <div><dt>{t('To')}</dt><dd>Sim101</dd></div>
              <div><dt>{t('Fee')}</dt><dd>{fee ? formatUsd(fee) : t('Free')}</dd></div>
              {!coin && <div><dt>{t('Total charged')}</dt><dd>{formatUsd(amount + fee)}</dd></div>}
              <div><dt>{t('Arrives')}</dt><dd>{t(m.speed)}</dd></div>
              <div><dt>{t('Cash balance after')}</dt><dd>{formatUsd(sum.cash + amount)}</dd></div>
            </dl>
            <p className="flow-help">
              {coin
                ? t('Practice rate: 1 {coin} = {rate}. No real crypto is sent.', { coin: coin.code, rate: formatUsd(coin.rate) })
                : t('Sim account: this adds practice money only. No real payment is made.')}
            </p>
          </div>
        )}

        {step === 'send' && coin && (
          <div className="flow-body">
            <div className="dep-send">
              <span className="dep-method-icon big"><m.icon size={30} /></span>
              <p>{t('Send exactly')}</p>
              <b className="dep-coin">{coinText}</b>
              <span className="muted small">{t('on the {network} network', { network: coin.network })}</span>
            </div>
            <div className="dep-address">
              <span>{t('Deposit address')}</span>
              <code>{practiceAddress(coin.code)}</code>
              <button className="btn-secondary sm" onClick={copy}><CopyIcon size={15} /> {copied ? t('Copied') : t('Copy address')}</button>
            </div>
            <div className="dep-warn">
              <AlertIcon size={18} />
              <p>{t('Practice address. Never send real {coin} here: it is not a real wallet and anything sent would be lost.', { coin: coin.code })}</p>
            </div>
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
              <button className="btn-primary" onClick={() => (coin ? setStep('send') : run())} autoFocus>
                {coin ? t('Get deposit address') : m.kind === 'app' ? t('Pay with {app}', { app: t(m.name) }) : t('Deposit {amount}', { amount: formatUsd(amount) })}
              </button>
            </>
          )}
          {step === 'send' && <button className="btn-primary" onClick={run}>{t('I have sent it')}</button>}
          {step === 'status' && (
            <button className="btn-primary" disabled={stage < 2} onClick={closeDeposit}>{stage < 2 ? t('Processing') : t('Start trading')}</button>
          )}
        </footer>
      </div>
    </div>
  )
}
