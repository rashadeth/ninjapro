import { useEffect } from 'react'
import { authStore, isGuest, startGuest, useAuthReady, useUser } from './lib/auth'
import { BRAND } from './lib/brand'
import { t, useLang } from './lib/i18n'
import { startLiveFeed } from './lib/liveFeed'
import { startQuotes } from './lib/prices'
import { navigate, queryParam, usePath } from './lib/router'
import { loadAccount, unloadAccount } from './lib/sim'
import { ForgotPage, LoginPage, ResetPage, SignupPage } from './pages/Auth'
import Landing from './pages/Landing'
import NotFound from './pages/NotFound'
import Onboarding from './pages/Onboarding'
import Terminal from './pages/Terminal'
import './App.css'
import './pages/pages.css'
import './interactions.css'

// Keep the sim account in step with who is signed in.
let loadedFor: string | null = null
function syncAccount() {
  const u = authStore.get().user
  const id = u?.onboarded ? u.id : null
  if (id === loadedFor) return
  loadedFor = id
  if (u && id) loadAccount(u.id, u.startingCash, isGuest(u))
  else unloadAccount()
}
syncAccount()
authStore.subscribe(syncAccount)
startQuotes()
startLiveFeed()

const TITLES: Record<string, () => string> = {
  '/': () => `${BRAND} · ${t('Futures trading platform')}`,
  '/login': () => `${t('Log in')} · ${BRAND}`,
  '/signup': () => `${t('Create account')} · ${BRAND}`,
  '/forgot': () => `${t('Reset your password')} · ${BRAND}`,
  '/reset': () => `${t('Choose a new password')} · ${BRAND}`,
  '/onboarding': () => `${t('Set up')} · ${BRAND}`,
  '/app': () => `${BRAND} · ${t('Trading')}`,
}

/** Same-site path from ?next=, or the trading screen. */
const nextPath = () => {
  const next = queryParam('next')
  return next?.startsWith('/') && !next.startsWith('//') ? next : '/app'
}

/** Prototype: no login wall. Opening the platform signs the visitor into a practice account. */
function GuestEntry() {
  useEffect(() => startGuest(), [])
  return null
}

/** Redirect without rendering the protected page first. */
function Redirect({ to }: { to: string }) {
  useEffect(() => navigate(to, { replace: true }), [to])
  return null
}

export default function App() {
  const path = usePath().replace(/\/+$/, '') || '/'
  const user = useUser()
  const ready = useAuthReady()
  const lang = useLang() // re-render the whole app when the language changes

  useEffect(() => {
    document.title = TITLES[path]?.() ?? `${t('Page not found')} · ${BRAND}`
  }, [path, lang])

  // Until the saved session is checked, don't redirect anyone away from a page.
  if (!ready && path !== '/') return <div className="auth-loading" aria-busy="true" />

  switch (path) {
    case '/':
      return <Landing />
    case '/reset':
      return <ResetPage />
    case '/login':
    case '/signup':
    case '/forgot':
      // A guest can still sign up or log in; doing so replaces the guest with a real account.
      if (user && !isGuest(user)) return <Redirect to={user.onboarded ? nextPath() : '/onboarding'} />
      return path === '/login' ? <LoginPage /> : path === '/signup' ? <SignupPage /> : <ForgotPage />
    case '/onboarding':
      if (!user) return <Redirect to="/signup" />
      if (user.onboarded) return <Redirect to="/app" />
      return <Onboarding />
    case '/app':
      if (!user) return <GuestEntry />
      if (!user.onboarded) return <Redirect to="/onboarding" />
      return <Terminal />
    default:
      return <NotFound />
  }
}
