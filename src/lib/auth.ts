// Accounts and sessions.
//
// PROTOTYPE ONLY: users live in this browser's localStorage. Passwords are salted and
// hashed (PBKDF2) so they are never stored in plain text, but this is not real security:
// before launch, replace this file with a real auth backend (e.g. Supabase Auth, Clerk,
// Auth0) that verifies email and stores accounts on a server. The rest of the app only
// uses the functions exported here, so swapping is contained.
import { STORAGE_PREFIX } from './brand'
import { createStore, useStore } from './store'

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

type StoredUser = User & { salt: string; hash: string }

const USERS_KEY = `${STORAGE_PREFIX}-users`
const SESSION_KEY = `${STORAGE_PREFIX}-session`

const readUsers = (): Record<string, StoredUser> => {
  try {
    return JSON.parse(localStorage.getItem(USERS_KEY) ?? '{}')
  } catch {
    return {}
  }
}
const writeUsers = (u: Record<string, StoredUser>) => localStorage.setItem(USERS_KEY, JSON.stringify(u))

const publicUser = ({ salt: _s, hash: _h, ...u }: StoredUser): User => u

function currentSession(): User | null {
  const email = localStorage.getItem(SESSION_KEY) ?? sessionStorage.getItem(SESSION_KEY)
  const u = email ? readUsers()[email] : undefined
  return u ? publicUser(u) : null
}

export const authStore = createStore<{ user: User | null }>({ user: currentSession() })
export const useUser = () => useStore(authStore, (s) => s.user)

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

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')

async function hashPassword(password: string, salt: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: 150_000 },
    key,
    256,
  )
  return hex(bits)
}

function startSession(email: string, remember: boolean) {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
  ;(remember ? localStorage : sessionStorage).setItem(SESSION_KEY, email)
  authStore.set({ user: currentSession() })
}

export class AuthError extends Error {
  field?: 'name' | 'email' | 'password'
  constructor(message: string, field?: AuthError['field']) {
    super(message)
    this.field = field
  }
}

export async function signUp(input: { name: string; email: string; password: string }) {
  const email = normEmail(input.email)
  if (!input.name.trim()) throw new AuthError('Enter your name', 'name')
  if (!validEmail(email)) throw new AuthError('Enter a valid email address', 'email')
  if (passwordStrength(input.password).score < 2)
    throw new AuthError('Use at least 8 characters with a mix of letters, numbers or symbols', 'password')
  const users = readUsers()
  if (users[email]) throw new AuthError('An account with this email already exists. Log in instead.', 'email')

  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer)
  users[email] = {
    id: hex(crypto.getRandomValues(new Uint8Array(8)).buffer),
    name: input.name.trim(),
    email,
    createdAt: Date.now(),
    onboarded: false,
    startingCash: 100_000,
    prefs: { confirmOrders: false },
    salt,
    hash: await hashPassword(input.password, salt),
  }
  writeUsers(users)
  startSession(email, true)
}

export async function logIn(input: { email: string; password: string; remember: boolean }) {
  const email = normEmail(input.email)
  const u = readUsers()[email]
  // Same message either way, so the form does not reveal which emails have accounts.
  if (!u || !u.hash || (await hashPassword(input.password, u.salt)) !== u.hash)
    throw new AuthError('Incorrect email or password')
  startSession(email, input.remember)
}

/** Sign in or sign up with a verified Google profile (see ./google.ts). */
export function signInWithGoogle(p: { sub: string; email: string; name: string; picture?: string }) {
  const email = normEmail(p.email)
  const users = readUsers()
  if (!users[email]) {
    users[email] = {
      id: hex(crypto.getRandomValues(new Uint8Array(8)).buffer),
      name: p.name,
      email,
      provider: 'google',
      picture: p.picture,
      createdAt: Date.now(),
      onboarded: false,
      startingCash: 100_000,
      prefs: { confirmOrders: false },
      // No password: this account signs in through Google only (until a password is set).
      salt: '',
      hash: '',
    }
    writeUsers(users)
  } else if (p.picture && users[email].picture !== p.picture) {
    // Keep the Google photo current; a chosen cartoon still takes priority.
    users[email].picture = p.picture
    writeUsers(users)
  }
  startSession(email, true)
  return authStore.get().user!
}

export function logOut() {
  localStorage.removeItem(SESSION_KEY)
  sessionStorage.removeItem(SESSION_KEY)
  authStore.set({ user: null })
}

/** Prototype: no email is sent. A real backend would email a one-time reset link. */
export async function requestPasswordReset(email: string) {
  if (!validEmail(email)) throw new AuthError('Enter a valid email address', 'email')
  await new Promise((r) => setTimeout(r, 600))
}

export function updateUser(patch: Partial<Omit<User, 'id' | 'email' | 'createdAt'>>) {
  const cur = authStore.get().user
  if (!cur) return
  const users = readUsers()
  users[cur.email] = { ...users[cur.email], ...patch, prefs: { ...users[cur.email].prefs, ...patch.prefs } }
  writeUsers(users)
  authStore.set({ user: publicUser(users[cur.email]) })
}

export function deleteAccount() {
  const cur = authStore.get().user
  if (!cur) return
  const users = readUsers()
  delete users[cur.email]
  writeUsers(users)
  localStorage.removeItem(`${STORAGE_PREFIX}-sim-${cur.id}`)
  logOut()
}

/** Prototype: open the platform straight away on a practice account, no sign-up. */
export const GUEST_EMAIL = 'guest@ninjapro.local'
export function startGuest() {
  const users = readUsers()
  if (!users[GUEST_EMAIL]) {
    users[GUEST_EMAIL] = {
      id: hex(crypto.getRandomValues(new Uint8Array(8)).buffer),
      name: 'Guest trader',
      email: GUEST_EMAIL,
      createdAt: Date.now(),
      onboarded: true,
      experience: 'some',
      startingCash: 50_000,
      prefs: { confirmOrders: false },
      salt: '',
      hash: '',
    }
    writeUsers(users)
  }
  startSession(GUEST_EMAIL, true)
}
