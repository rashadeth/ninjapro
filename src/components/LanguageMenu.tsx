import { CheckRegular as Check, TranslateRegular as Translate } from '@mingcute/react/core-regular'
import { useEffect, useRef, useState } from 'react'
import { LANGUAGES, setLang, t, useLang } from '../lib/i18n'

/** Language picker: a globe-style button that opens the list of interface languages. */
export default function LanguageMenu({ compact, up }: { compact?: boolean; up?: boolean }) {
  const lang = useLang()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const current = LANGUAGES.find((l) => l.code === lang)!
  return (
    <div className={`lang-menu ${up ? 'up' : ''}`} ref={ref}>
      <button className="lang-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="listbox" aria-expanded={open} aria-label={t('Language')}>
        <Translate size={17} />
        {!compact && <span>{current.label}</span>}
      </button>
      {open && (
        <ul className="lang-list" role="listbox" aria-label={t('Language')}>
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button
                role="option"
                aria-selected={l.code === lang}
                lang={l.code}
                onClick={() => {
                  setLang(l.code)
                  setOpen(false)
                }}
              >
                {l.label}
                {l.code === lang && <Check size={15} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
