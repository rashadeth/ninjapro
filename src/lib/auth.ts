// Accounts and sessions, backed by Supabase Auth (see ./supabase.ts and supabase/migrations).
//
// Supabase holds the login (email + password or Google) and sends the confirmation and
// password-reset emails; the `profiles` table holds everything else about the user. The rest
// of the app only uses the functions exported here.
import type { AuthError as SupabaseAuthError, User as AuthUser } from '@supabase/supabase-js'
import { STORAGE_PREFIX } from './brand'
import { t } from './i18n'
import { flushSim, forgetSim, notify } from './sim'
import { createStore, useStore } from './store'
import { setRemember, supabase } from './supabase'

export type Experience = 'new' | 'some' | 'active'

export type Prefs = {
  confirmOrders: boolean
}

export type User = {
  id: string
  name: string
  email: string
  provider?: 'password' | 'google'
  picture?: string
  /** Chosen cartoon preset id (see components/Avatar). Empty: Google photo, else a default preset. */
  avatar?: string
  createdAt: number
  onboarded: boolean
  experience?: Experience
  startingCash: number
  prefs: Prefs
}

type ProfileRow = {
  id: string
  name: string
  avatar: string | null
  picture: string | null
  onboarded: boolean
  experience: Experience | null
  starting_cash: number
  prefs: Partial<Prefs> | null
  created_at: string
}

/** `ready` turns true once the saved session (if any) has been checked and its profile loaded. */
export const authStore = createStore<{ user: User | null; ready: boolean }>({ user: null, ready: !supabase })
export const useUser = () => useStore(authStore, (s) => s.user)
export const useAuthReady = () => useStore(authStore, (s) => s.ready)

const normEmail = (e: string) => e.trim().toLowerCase()
export const validEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim())

/** 0–4 score with a label, for the sign-up strength meter. */
export function passwordStrength(p: string) {
  let score = 0
  if (p.length >= 8) score++
  if (p.length >= 12) score++
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) score++
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) score++
  return { score, label: ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][score] }
}

export class AuthError extends Error {
  field?: 'name' | 'email' | 'password'
  constructor(message: string, field?: AuthError['field']) {
    super(message)
    this.field = field
  }
}

function client() {
  if (!supabase) throw new AuthError('Sign-in isn’t set up yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable it.')
  return supabase
}

/** Turns a Supabase error into a message the forms can show (and translate). */
function friendly(e: SupabaseAuthError | Error): AuthError {
  const code = 'code' in e ? (e.code as string | undefined) : undefined
  const msg = e.message ?? ''
  if (code === 'invalid_credentials' || /invalid login credentials/i.test(msg)) return new AuthError('Incorrect email or password')
  if (code === 'email_not_confirmed') return new AuthError('Confirm your email first: open the link we sent you, then log in.')
  if (code === 'user_already_exists' || code === 'email_exists')
    return new AuthError('An account with this email already exists. Log in instead.', 'email')
  if (code === 'weak_password')
    return new AuthError('Use at least 8 characters with a mix of letters, numbers or symbols', 'password')
  if (code === 'email_address_invalid') return new AuthError('Enter a valid email address', 'email')
  if (code === 'same_password') return new AuthError('Choose a password you haven’t used for this account', 'password')
  if (code?.startsWith('over_') || e.name === 'AuthApiError' && /rate limit/i.test(msg))
    return new AuthError('Too many attempts. Wait a minute and try again.')
  if (e.name === 'AuthRetryableFetchError' || e instanceof TypeError)
    return new AuthError('Couldn’t reach the server. Check your connection and try again.')
  return new AuthError('Something went wrong. Please try again.')
}

// ---- Profile loading ----------------------------------------------------------

const cacheKey = (id: string) => `${STORAGE_PREFIX}-profile-${id}`

function toUser(row: ProfileRow, au: AuthUser): User {
  return {
    id: row.id,
    name: row.name,
    email: au.email ?? '',
    provider: au.app_metadata?.provider === 'google' ? 'google' : 'password',
    picture: row.picture ?? undefined,
    avatar: row.avatar ?? undefined,
    createdAt: Date.parse(row.created_at),
    onboarded: row.onboarded,
    experience: row.experience ?? undefined,
    startingCash: row.starting_cash,
    prefs: { confirmOrders: false, ...row.prefs },
  }
}

async function fetchProfile(au: AuthUser): Promise<User> {
  const sb = client()
  let { data, error } = await sb.from('profiles').select('*').eq('id', au.id).maybeSingle<ProfileRow>()
  if (!data && !error) {
    // No row: the user predates the sign-up trigger. Create it now.
    const meta = au.user_metadata ?? {}
    ;({ data, error } = await sb
      .from('profiles')
      .insert({ id: au.id, name: (meta.name || meta.full_name || au.email?.split('@')[0] || '').slice(0, 100), picture: meta.avatar_url ?? null })
      .select()
      .single<ProfileRow>())
  }
  if (data) {
    const user = toUser(data, au)
    localStorage.setItem(cacheKey(au.id), JSON.stringify(user))
    return user
  }
  // Offline or the server is down: fall back to the last copy this browser saw.
  const cached = localStorage.getItem(cacheKey(au.id))
  if (cached) return JSON.parse(cached) as User
  console.error('Could not load profile', error)
  throw new AuthError('Couldn’t load your account. Check your connection and try again.')
}

let inflight: { id: string; p: Promise<User> } | null = null

/** Load the profile for this auth user into authStore (deduplicated per user). */
function applyUser(au: AuthUser | null): Promise<User | null> {
  if (!au) {
    inflight = null
    const cur = authStore.get().user
    authStore.set({ user: isGuest(cur) ? cur : null, ready: true }) // no Supabase session doesn't end a guest visit
    return Promise.resolve(null)
  }
  if (inflight?.id === au.id) return inflight.p
  const p: Promise<User> = fetchProfile(au).then(
    (user) => {
      if (inflight?.p === p) authStore.set({ user, ready: true })
      return user
    },
    (e) => {
      if (inflight?.p === p) {
        inflight = null
        authStore.set({ user: null, ready: true })
      }
      throw e
    },
  )
  inflight = { id: au.id, p }
  return p
}

if (supabase) {
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'TOKEN_REFRESHED') return
    // Supabase advises against awaiting its own calls inside this callback.
    setTimeout(() => void applyUser(session?.user ?? null).catch(() => {}), 0)
  })
}

// ---- Sign up, log in, log out ---------------------------------------------------

/** Creates the account. `confirmEmail` is true when Supabase wants the address confirmed first. */
export async function signUp(input: { name: string; email: string; password: string }): Promise<{ confirmEmail: boolean }> {
  const email = normEmail(input.email)
  if (!input.name.trim()) throw new AuthError('Enter your name', 'name')
  if (!validEmail(email)) throw new AuthError('Enter a valid email address', 'email')
  if (passwordStrength(input.password).score < 2)
    throw new AuthError('Use at least 8 characters with a mix of letters, numbers or symbols', 'password')
  const sb = client()
  setRemember(true)
  const { data, error } = await sb.auth.signUp({
    email,
    password: input.password,
    options: { data: { name: input.name.trim() }, emailRedirectTo: `${location.origin}/login` },
  })
  if (error) throw friendly(error)
  // With email confirmation on, an existing address comes back as a user with no identities.
  if (data.user && data.user.identities?.length === 0)
    throw new AuthError('An account with this email already exists. Log in instead.', 'email')
  if (!data.session) return { confirmEmail: true }
  await applyUser(data.session.user)
  return { confirmEmail: false }
}

export async function logIn(input: { email: string; password: string; remember: boolean }) {
  const sb = client()
  setRemember(input.remember)
  const { data, error } = await sb.auth.signInWithPassword({ email: normEmail(input.email), password: input.password })
  if (error) throw friendly(error)
  return (await applyUser(data.user))!
}

/** Sends the browser to Google; it comes back to /login signed in (or with an error). */
export async function signInWithGoogle(next?: string | null) {
  const sb = client()
  setRemember(true)
  const back = `${location.origin}/login${next ? `?next=${encodeURIComponent(next)}` : ''}`
  const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: back } })
  if (error) throw friendly(error)
}

export async function logOut() {
  const saving = flushSim() // save the sim account while the session is still valid
  inflight = null
  authStore.set({ user: null, ready: true })
  await saving
  await supabase?.auth.signOut()
}

// ---- Passwords ----------------------------------------------------------------------

/** Emails a link to /reset, where the user picks a new password. */
export async function requestPasswordReset(email: string) {
  if (!validEmail(email)) throw new AuthError('Enter a valid email address', 'email')
  const { error } = await client().auth.resetPasswordForEmail(normEmail(email), { redirectTo: `${location.origin}/reset` })
  // Rate limits aside, report success either way so the form doesn't reveal which emails have accounts.
  if (error && (error.code?.startsWith('over_') || error.name === 'AuthRetryableFetchError')) throw friendly(error)
}

/** Sets a new password for the signed-in user (after following a reset link). */
export async function updatePassword(password: string) {
  if (passwordStrength(password).score < 2)
    throw new AuthError('Use at least 8 characters with a mix of letters, numbers or symbols', 'password')
  const { error } = await client().auth.updateUser({ password })
  if (error) throw friendly(error)
}

// ---- Profile -------------------------------------------------------------------------

/** Updates the profile right away in the app, then saves it to the server. */
export function updateUser(patch: Partial<Omit<User, 'id' | 'email' | 'createdAt' | 'provider'>>) {
  const cur = authStore.get().user
  if (!cur || (!supabase && !isGuest(cur))) return
  const next: User = { ...cur, ...patch, prefs: { ...cur.prefs, ...patch.prefs } }
  authStore.set({ user: next, ready: true })
  if (isGuest(cur)) {
    localStorage.setItem(guestKey, JSON.stringify(next))
    return
  }
  if (!supabase) return
  localStorage.setItem(cacheKey(cur.id), JSON.stringify(next))

  const row: Record<string, unknown> = {}
  if ('name' in patch) row.name = next.name
  if ('avatar' in patch) row.avatar = next.avatar ?? null
  if ('picture' in patch) row.picture = next.picture ?? null
  if ('onboarded' in patch) row.onboarded = next.onboarded
  if ('experience' in patch) row.experience = next.experience ?? null
  if ('startingCash' in patch) row.starting_cash = next.startingCash
  if ('prefs' in patch) row.prefs = next.prefs
  void supabase
    .from('profiles')
    .update(row)
    .eq('id', cur.id)
    .then(({ error }) => {
      if (error) {
        console.error('Could not save profile', error)
        notify(t('Couldn’t save your changes. Check your connection and try again.'), 'error')
      }
    })
}

/** Permanently deletes the account on the server (profile and sim account cascade). */
export async function deleteAccount() {
  const cur = authStore.get().user
  if (!cur) return
  if (isGuest(cur)) {
    forgetSim(cur.id)
    localStorage.removeItem(guestKey)
    authStore.set({ user: null, ready: true })
    return
  }
  const { error } = await client().rpc('delete_my_account')
  if (error) {
    console.error('Could not delete account', error)
    throw new AuthError('Couldn’t delete your account. Check your connection and try again.')
  }
  forgetSim(cur.id)
  localStorage.removeItem(cacheKey(cur.id))
  inflight = null
  authStore.set({ user: null, ready: true })
  await supabase?.auth.signOut({ scope: 'local' })
}

// ---- Guest ---------------------------------------------------------------------------
// Prototype: open the platform straight away on a practice account, no sign-up. The guest
// lives only in this browser: it has no Supabase account, and its profile and sim account
// are kept in localStorage. Signing up or logging in replaces it with a real account.

export const GUEST_ID = 'guest'
export const isGuest = (u: User | null | undefined) => u?.id === GUEST_ID
const guestKey = `${STORAGE_PREFIX}-guest`

export function startGuest() {
  if (authStore.get().user) return
  let user: User | null = null
  try {
    user = JSON.parse(localStorage.getItem(guestKey) ?? 'null') as User | null
  } catch {
    // corrupt data: start a new guest
  }
  if (!isGuest(user)) {
    user = {
      id: GUEST_ID,
      name: 'Guest trader',
      email: '',
      createdAt: Date.now(),
      onboarded: true,
      experience: 'some',
      startingCash: 50_000,
      prefs: { confirmOrders: false },
    }
    localStorage.setItem(guestKey, JSON.stringify(user))
  }
  authStore.set({ user, ready: true })
}
