// Tiny client-side router (history API). Paths: /, /login, /signup, /forgot, /onboarding, /app
import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from 'react'

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())
window.addEventListener('popstate', notify)

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (to === location.pathname + location.search && !location.hash) return
  history[opts.replace ? 'replaceState' : 'pushState'](null, '', to)
  if (!to.includes('#')) window.scrollTo(0, 0)
  notify()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export const usePath = () => useSyncExternalStore(subscribe, () => location.pathname)

export const queryParam = (name: string) => new URLSearchParams(location.search).get(name)

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

/** In-app link: plain <a> for accessibility and new-tab support, no page reload. */
export function Link({ to, onClick, ...rest }: LinkProps) {
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
    if (to.startsWith('#')) return // in-page anchor
    e.preventDefault()
    navigate(to)
  }
  return <a href={to} onClick={handle} {...rest} />
}
