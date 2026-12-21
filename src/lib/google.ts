// "Continue with Google" using Google Identity Services (OAuth 2.0 token flow).
//
// Setup: create an OAuth client ID (type "Web application") in Google Cloud Console →
// APIs & Services → Credentials, add http://localhost:5173 (and your live domain) under
// "Authorized JavaScript origins", then put the ID in .env.local:
//   VITE_GOOGLE_CLIENT_ID=1234567890-abc.apps.googleusercontent.com
//
// PROTOTYPE: the profile is read in the browser. With a real backend, send the token to the
// server and verify it there before creating the session.

export const GOOGLE_CLIENT_ID: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined

export type GoogleProfile = { sub: string; email: string; name: string; picture?: string }

type TokenResponse = { access_token?: string; error?: string; error_description?: string }
type TokenClient = { requestAccessToken: (o?: { prompt?: string }) => void }
type GoogleNS = {
  accounts: {
    oauth2: {
      initTokenClient: (cfg: {
        client_id: string
        scope: string
        callback: (r: TokenResponse) => void
        error_callback?: (e: { type: string; message?: string }) => void
      }) => TokenClient
    }
  }
}
declare global {
  interface Window {
    google?: GoogleNS
  }
}

let scriptPromise: Promise<void> | null = null
function loadScript() {
  if (window.google?.accounts) return Promise.resolve()
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      scriptPromise = null
      reject(new Error('Could not reach Google. Check your connection and try again.'))
    }
    document.head.appendChild(s)
  })
  return scriptPromise
}

/** Opens Google's account picker and resolves with the signed-in Google profile. */
export async function googleSignIn(): Promise<GoogleProfile> {
  if (!GOOGLE_CLIENT_ID) throw new Error('google-not-configured')
  await loadScript()
  const token = await new Promise<string>((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile',
      callback: (r) => (r.access_token ? resolve(r.access_token) : reject(new Error(r.error_description || 'Google sign-in failed'))),
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'google-cancelled' : e.message || 'Google sign-in failed')),
    })
    client.requestAccessToken({ prompt: 'select_account' })
  })
  const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error('Google sign-in failed')
  const p = await res.json()
  if (!p.email || p.email_verified === false) throw new Error('Your Google account has no verified email')
  return { sub: p.sub, email: p.email, name: p.name || p.email.split('@')[0], picture: p.picture }
}
