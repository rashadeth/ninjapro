// Supabase client (accounts and saved sim data).
//
// Setup: create a project at supabase.com, run supabase/migrations/*.sql in its SQL Editor,
// then put the project URL and publishable (anon) key in .env.local:
//   VITE_SUPABASE_URL=https://xxxx.supabase.co
//   VITE_SUPABASE_ANON_KEY=sb_publishable_...
// The key is meant for browsers: row-level security keeps each user to their own rows.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { STORAGE_PREFIX } from './brand'

const url: string | undefined = import.meta.env.VITE_SUPABASE_URL || undefined
const key: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY || undefined

const REMEMBER_KEY = `${STORAGE_PREFIX}-remember`

/** "Keep me logged in": off keeps the session in sessionStorage, so it ends with the tab. */
export function setRemember(remember: boolean) {
  localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0')
}

const sessionStore = {
  getItem: (k: string) => localStorage.getItem(k) ?? sessionStorage.getItem(k),
  setItem: (k: string, v: string) => {
    const keep = localStorage.getItem(REMEMBER_KEY) !== '0'
    ;(keep ? localStorage : sessionStorage).setItem(k, v)
    ;(keep ? sessionStorage : localStorage).removeItem(k)
  },
  removeItem: (k: string) => {
    localStorage.removeItem(k)
    sessionStorage.removeItem(k)
  },
}

/** Null when the env vars are missing: the site still runs, and sign-in explains what to set. */
export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          flowType: 'pkce',
          storage: sessionStore,
          storageKey: `${STORAGE_PREFIX}-auth`,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
        },
      })
    : null
