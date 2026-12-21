// Interface languages. The English text is the key: t('Log in') returns the translation for
// the current language, or the English text when a translation is missing. Prices, contract
// symbols and numbers stay in exchange format in every language.
import { STORAGE_PREFIX } from './brand'
import { createStore, useStore } from './store'
import ar from '../locales/ar'
import bn from '../locales/bn'
import de from '../locales/de'
import es from '../locales/es'
import fr from '../locales/fr'
import hi from '../locales/hi'
import id from '../locales/id'
import it from '../locales/it'
import ja from '../locales/ja'
import ko from '../locales/ko'
import nl from '../locales/nl'
import pl from '../locales/pl'
import pt from '../locales/pt'
import ru from '../locales/ru'
import th from '../locales/th'
import tr from '../locales/tr'
import uk from '../locales/uk'
import vi from '../locales/vi'
import zh from '../locales/zh'

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'it', label: 'Italiano' },
  { code: 'nl', label: 'Nederlands' },
  { code: 'pl', label: 'Polski' },
  { code: 'tr', label: 'Türkçe' },
  { code: 'ru', label: 'Русский' },
  { code: 'uk', label: 'Українська' },
  { code: 'ar', label: 'العربية' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'bn', label: 'বাংলা' },
  { code: 'zh', label: '中文 (简体)' },
  { code: 'ja', label: '日本語' },
  { code: 'ko', label: '한국어' },
  { code: 'id', label: 'Bahasa Indonesia' },
  { code: 'vi', label: 'Tiếng Việt' },
  { code: 'th', label: 'ไทย' },
] as const
export type Lang = (typeof LANGUAGES)[number]['code']

const DICTS: Record<Lang, Record<string, string>> = { en: {}, es, pt, fr, de, it, ru, uk, ar, hi, bn, zh, ja, ko, tr, id, vi, th, nl, pl }
const KEY = `${STORAGE_PREFIX}-lang`

function initial(): Lang {
  const saved = localStorage.getItem(KEY) as Lang | null
  if (saved && saved in DICTS) return saved
  for (const l of navigator.languages ?? [navigator.language]) {
    const code = l.slice(0, 2).toLowerCase() as Lang
    if (code in DICTS) return code
  }
  return 'en'
}

export const langStore = createStore<Lang>(initial())
const RTL = new Set<Lang>(['ar'])
/** Set <html lang> and the reading direction (Arabic reads right to left). */
function apply(l: Lang) {
  document.documentElement.lang = l === 'zh' ? 'zh-Hans' : l
  document.documentElement.dir = RTL.has(l) ? 'rtl' : 'ltr'
}
apply(langStore.get())

export function setLang(l: Lang) {
  localStorage.setItem(KEY, l)
  apply(l)
  langStore.set(l)
}

export const useLang = () => useStore(langStore, (l) => l)

/** Translate `s`, filling {placeholders} from `vars`. */
export function t(s: string, vars?: Record<string, string | number>) {
  let out = DICTS[langStore.get()][s] ?? s
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.replaceAll(`{${k}}`, String(v))
  return out
}
