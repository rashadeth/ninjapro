import {
  ArrowLeftRegular as ArrowLeft,
  CheckRegular as Check,
  EyeCloseRegular as EyeOff,
  EyeRegular as Eye,
  GoogleRegular as Google,
  LockRegular as Lock,
  MailRegular as Mail,
} from '@mingcute/react/core-regular'
import { useState, type FormEvent, type ReactNode } from 'react'
import LanguageMenu from '../components/LanguageMenu'
import Logo from '../components/Logo'
import MiniChart from '../components/MiniChart'
import { AuthError, logIn, passwordStrength, requestPasswordReset, signInWithGoogle, signUp, updatePassword, useUser, validEmail } from '../lib/auth'
import { BRAND } from '../lib/brand'
import { t } from '../lib/i18n'
import { Link, navigate, queryParam } from '../lib/router'

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="auth">
      <div className="auth-form-side">
        <div className="auth-top">
          <Link to="/" className="auth-brand">
            <Logo size={26} /> {BRAND}
          </Link>
          <LanguageMenu />
        </div>
        <div className="auth-card">
          <h1>{title}</h1>
          <p className="auth-sub">{subtitle}</p>
          {children}
        </div>
        <p className="auth-legal">{t('Futures trading involves substantial risk of loss. {brand} is a simulated trading platform.', { brand: BRAND })}</p>
      </div>
      <aside className="auth-art" aria-hidden="true">
        <div className="auth-art-inner">
          <h2>{t('Built for futures traders.')}</h2>
          <ul>
            <li><Check size={16} /> {t('Chart trading and a tick-by-tick DOM')}</li>
            <li><Check size={16} /> {t('ATM brackets with trailing and breakeven stops')}</li>
            <li><Check size={16} /> {t('Daily loss limit and margin checks')}</li>
            <li><Check size={16} /> {t('ES, NQ, CL, GC and their micros')}</li>
          </ul>
          <div className="auth-chart">
            <div className="muted small">MESH7 · {t('Micro E-mini S&P 500')} · 1m</div>
            <MiniChart symbol="MESH7" />
          </div>
        </div>
      </aside>
    </div>
  )
}

/** "Continue with Google" plus an "or" divider above the email form. */
function GoogleButton({ onError }: { onError: (msg: string) => void }) {
  const [busy, setBusy] = useState(false)
  const go = async () => {
    onError('')
    setBusy(true)
    try {
      // Leaves for Google's sign-in page; Google sends the browser back to /login signed in.
      await signInWithGoogle(queryParam('next'))
    } catch (e) {
      onError(e instanceof AuthError ? t(e.message) : t('Google sign-in failed. Please try again.'))
      setBusy(false)
    }
  }
  return (
    <>
      <button type="button" className="btn-google" onClick={go} disabled={busy} aria-busy={busy}>
        <Google size={18} />
        {busy ? t('Connecting to Google…') : t('Continue with Google')}
      </button>
      <div className="or">
        <span>{t('or')}</span>
      </div>
    </>
  )
}

function Field(p: {
  label: string
  type?: string
  value: string
  onChange: (v: string) => void
  error?: string
  autoComplete?: string
  icon?: ReactNode
  right?: ReactNode
  autoFocus?: boolean
  id: string
}) {
  const id = `f-${p.id}`
  return (
    <div className={`form-field ${p.error ? 'invalid' : ''}`}>
      <label htmlFor={id}>{p.label}</label>
      <div className="input-wrap">
        {p.icon}
        <input
          id={id}
          type={p.type ?? 'text'}
          value={p.value}
          autoComplete={p.autoComplete}
          autoFocus={p.autoFocus}
          aria-invalid={!!p.error}
          aria-describedby={p.error ? `${id}-err` : undefined}
          onChange={(e) => p.onChange(e.target.value)}
        />
        {p.right}
      </div>
      {p.error && (
        <span className="field-error" id={`${id}-err`}>
          {p.error}
        </span>
      )}
    </div>
  )
}

function PasswordField(p: { value: string; onChange: (v: string) => void; error?: string; autoComplete: string }) {
  const [show, setShow] = useState(false)
  return (
    <Field
      id="password"
      label={t('Password')}
      type={show ? 'text' : 'password'}
      value={p.value}
      onChange={p.onChange}
      error={p.error}
      autoComplete={p.autoComplete}
      icon={<Lock size={16} />}
      right={
        <button type="button" className="icon-btn" onClick={() => setShow((s) => !s)} aria-label={show ? t('Hide password') : t('Show password')}>
          {show ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      }
    />
  )
}

type Errors = Partial<Record<'name' | 'email' | 'password' | 'terms' | 'form', string>>

/** Setter that also clears that field's error (and the form-level one) while the user types. */
const clearing =
  <T,>(set: (v: T) => void, setErrors: (f: (e: Errors) => Errors) => void, key: keyof Errors) =>
  (v: T) => {
    set(v)
    setErrors((e) => (e[key] || e.form ? { ...e, [key]: undefined, form: undefined } : e))
  }

const authMessage = (e: unknown) => (e instanceof Error ? t(e.message) : t('Something went wrong'))

/** Error Supabase sends back in the URL when a Google sign-in or email link fails. */
const returnedError = () => {
  const p = new URLSearchParams(location.search || location.hash.slice(1))
  if (!p.get('error')) return undefined
  return p.get('error_code') === 'otp_expired' ? t('That link has expired. Please try again.') : t('Sign-in failed. Please try again.')
}

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [remember, setRemember] = useState(true)
  const [errors, setErrors] = useState<Errors>(() => ({ form: returnedError() }))
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Errors = {}
    if (!validEmail(email)) errs.email = t('Enter a valid email address')
    if (!password) errs.password = t('Enter your password')
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const user = await logIn({ email, password, remember })
      const next = queryParam('next')
      navigate(!user.onboarded ? '/onboarding' : next?.startsWith('/') && !next.startsWith('//') ? next : '/app', { replace: true })
    } catch (err) {
      setErrors({ form: authMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout
      title={t('Log in')}
      subtitle={
        <>
          {t('New to {brand}?', { brand: BRAND })} <Link to="/signup">{t('Create an account')}</Link>
        </>
      }
    >
      <GoogleButton onError={(m) => setErrors({ form: m || undefined })} />
      <form onSubmit={submit} noValidate>
        {errors.form && <div className="form-alert">{errors.form}</div>}
        <Field id="email" label={t('Email')} type="email" value={email} onChange={clearing(setEmail, setErrors, 'email')} error={errors.email} autoComplete="email" icon={<Mail size={16} />} />
        <PasswordField value={password} onChange={clearing(setPassword, setErrors, 'password')} error={errors.password} autoComplete="current-password" />
        <div className="form-row">
          <label className="check">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t('Keep me logged in')}
          </label>
          <Link to="/forgot">{t('Forgot password?')}</Link>
        </div>
        <button className="btn-primary block" disabled={busy} aria-busy={busy}>
          {busy ? t('Logging in…') : t('Log in')}
        </button>
      </form>
    </AuthLayout>
  )
}

export function SignupPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [terms, setTerms] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [confirmSent, setConfirmSent] = useState(false)
  const strength = passwordStrength(password)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const errs: Errors = {}
    if (!name.trim()) errs.name = t('Enter your name')
    if (!validEmail(email)) errs.email = t('Enter a valid email address')
    if (strength.score < 2) errs.password = t('Use at least 8 characters with a mix of letters, numbers or symbols')
    if (!terms) errs.terms = t('Please confirm to continue')
    setErrors(errs)
    if (Object.keys(errs).length) return
    setBusy(true)
    try {
      const { confirmEmail } = await signUp({ name, email, password })
      if (confirmEmail) setConfirmSent(true)
      else navigate('/onboarding', { replace: true })
    } catch (err) {
      if (err instanceof AuthError && err.field) setErrors({ [err.field]: t(err.message) })
      else setErrors({ form: authMessage(err) })
    } finally {
      setBusy(false)
    }
  }

  if (confirmSent)
    return (
      <AuthLayout title={t('Check your email')} subtitle="">
        <div className="sent">
          <p>{t('We sent a confirmation link to {email}. Open it to finish creating your account.', { email: email.trim() })}</p>
          <p className="muted small">{t('No email? Check your spam folder, or sign up again in a few minutes.')}</p>
          <Link to="/login" className="btn-primary block">{t('Back to log in')}</Link>
        </div>
      </AuthLayout>
    )

  return (
    <AuthLayout
      title={t('Create your account')}
      subtitle={
        <>
          {t('Already have one?')} <Link to="/login">{t('Log in')}</Link>
        </>
      }
    >
      <GoogleButton onError={(m) => setErrors({ form: m || undefined })} />
      <form onSubmit={submit} noValidate>
        {errors.form && <div className="form-alert">{errors.form}</div>}
        <Field id="name" label={t('Full name')} value={name} onChange={clearing(setName, setErrors, 'name')} error={errors.name} autoComplete="name" />
        <Field id="email" label={t('Email')} type="email" value={email} onChange={clearing(setEmail, setErrors, 'email')} error={errors.email} autoComplete="email" icon={<Mail size={16} />} />
        <PasswordField value={password} onChange={clearing(setPassword, setErrors, 'password')} error={errors.password} autoComplete="new-password" />
        {password && (
          <div className={`strength s${strength.score}`}>
            <div className="bars">
              {[1, 2, 3, 4].map((n) => (
                <i key={n} className={strength.score >= n ? 'on' : ''} />
              ))}
            </div>
            <span>{t(strength.label)}</span>
          </div>
        )}
        <label className={`check terms ${errors.terms ? 'invalid' : ''}`}>
          <input type="checkbox" checked={terms} onChange={(e) => clearing(setTerms, setErrors, 'terms')(e.target.checked)} />
          <span>{t('I understand {brand} is a simulated trading platform and that futures trading involves substantial risk of loss.', { brand: BRAND })}</span>
        </label>
        {errors.terms && <span className="field-error">{errors.terms}</span>}
        <button className="btn-primary block" disabled={busy} aria-busy={busy}>
          {busy ? t('Creating account…') : t('Create account')}
        </button>
      </form>
    </AuthLayout>
  )
}

export function ForgotPage() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await requestPasswordReset(email)
      setSent(true)
    } catch (err) {
      setError(authMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={sent ? t('Check your email') : t('Reset your password')} subtitle={sent ? '' : t('Enter your email and we’ll send you a reset link.')}>
      {sent ? (
        <div className="sent">
          <p>{t('If an account exists for {email}, a password reset link is on its way. The link expires in 30 minutes.', { email })}</p>
          <Link to="/login" className="btn-primary block">{t('Back to log in')}</Link>
        </div>
      ) : (
        <form onSubmit={submit} noValidate>
          <Field id="email" label={t('Email')} type="email" value={email} onChange={setEmail} error={error} autoComplete="email" icon={<Mail size={16} />} autoFocus />
          <button className="btn-primary block" disabled={busy} aria-busy={busy}>
            {busy ? t('Sending…') : t('Send reset link')}
          </button>
          <Link to="/login" className="back-link">
            <ArrowLeft size={15} /> {t('Back to log in')}
          </Link>
        </form>
      )}
    </AuthLayout>
  )
}

/** Reached from the password-reset email: the link signs the user in, then they pick a new password. */
export function ResetPage() {
  const user = useUser()
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const strength = passwordStrength(password)

  if (!user)
    return (
      <AuthLayout title={t('Reset your password')} subtitle="">
        <div className="sent">
          <p>{returnedError() ?? t('This reset link is invalid or has expired.')}</p>
          <Link to="/forgot" className="btn-primary block">{t('Send a new link')}</Link>
        </div>
      </AuthLayout>
    )

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      await updatePassword(password)
      navigate(user.onboarded ? '/app' : '/onboarding', { replace: true })
    } catch (err) {
      setError(authMessage(err))
      setBusy(false)
    }
  }

  return (
    <AuthLayout title={t('Choose a new password')} subtitle={user.email}>
      <form onSubmit={submit} noValidate>
        <PasswordField value={password} onChange={(v) => (setPassword(v), setError(''))} error={error} autoComplete="new-password" />
        {password && (
          <div className={`strength s${strength.score}`}>
            <div className="bars">
              {[1, 2, 3, 4].map((n) => (
                <i key={n} className={strength.score >= n ? 'on' : ''} />
              ))}
            </div>
            <span>{t(strength.label)}</span>
          </div>
        )}
        <button className="btn-primary block" disabled={busy || strength.score < 2} aria-busy={busy}>
          {busy ? t('Saving…') : t('Save new password')}
        </button>
      </form>
    </AuthLayout>
  )
}
