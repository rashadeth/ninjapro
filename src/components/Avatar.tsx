// Original cartoon avatars, drawn in code (no image files, no outside character art).
// Each preset mixes a skin tone, hairstyle, hair colour, top and an optional accessory.
// A user's picture is: their chosen preset → their Google photo → a preset picked from
// their account id, so nobody is left with bare initials.
import { useId } from 'react'
import type { User } from '../lib/auth'
import { t } from '../lib/i18n'

type Hair = 'short' | 'buzz' | 'long' | 'bun' | 'curly' | 'spiky' | 'side' | 'none'
type Extra = 'headband' | 'glasses' | 'cap' | 'beard' | 'earrings' | 'none'

type Look = { skin: string; hair: Hair; hairColor: string; top: string; bg: string; extra: Extra }

const SKIN = ['#f6d3b3', '#eab98f', '#c98d5e', '#a26a42', '#7a4b2c', '#5a3620']
const HAIR = { black: '#1b1b1f', dark: '#3b2416', brown: '#6b3e1f', blonde: '#d39b45', red: '#b8432e', silver: '#dcdce2', lime: '#b5dc12' }
const BG = { lime: '#1f2a0a', orange: '#2e170c', blue: '#0f1f33', purple: '#221636', grey: '#1d1d23', teal: '#0d2626' }

export const AVATARS: { id: string; look: Look }[] = [
  { id: 'a1', look: { skin: SKIN[1], hair: 'short', hairColor: HAIR.dark, top: '#c8f31d', bg: BG.lime, extra: 'headband' } },
  { id: 'a2', look: { skin: SKIN[4], hair: 'curly', hairColor: HAIR.black, top: '#ff5a1f', bg: BG.orange, extra: 'earrings' } },
  { id: 'a3', look: { skin: SKIN[0], hair: 'long', hairColor: HAIR.blonde, top: '#4ea8ff', bg: BG.blue, extra: 'none' } },
  { id: 'a4', look: { skin: SKIN[3], hair: 'buzz', hairColor: HAIR.black, top: '#26262c', bg: BG.grey, extra: 'beard' } },
  { id: 'a5', look: { skin: SKIN[2], hair: 'bun', hairColor: HAIR.dark, top: '#c678ff', bg: BG.purple, extra: 'glasses' } },
  { id: 'a6', look: { skin: SKIN[0], hair: 'spiky', hairColor: HAIR.red, top: '#c8f31d', bg: BG.teal, extra: 'none' } },
  { id: 'a7', look: { skin: SKIN[5], hair: 'none', hairColor: HAIR.black, top: '#f5f5f7', bg: BG.blue, extra: 'glasses' } },
  { id: 'a8', look: { skin: SKIN[1], hair: 'side', hairColor: HAIR.brown, top: '#ff5a1f', bg: BG.grey, extra: 'cap' } },
  { id: 'a9', look: { skin: SKIN[2], hair: 'long', hairColor: HAIR.black, top: '#c8f31d', bg: BG.purple, extra: 'earrings' } },
  { id: 'a10', look: { skin: SKIN[3], hair: 'spiky', hairColor: HAIR.lime, top: '#26262c', bg: BG.lime, extra: 'headband' } },
  { id: 'a11', look: { skin: SKIN[0], hair: 'side', hairColor: HAIR.silver, top: '#4ea8ff', bg: BG.grey, extra: 'beard' } },
  { id: 'a12', look: { skin: SKIN[4], hair: 'bun', hairColor: HAIR.black, top: '#ff5a1f', bg: BG.teal, extra: 'none' } },
  { id: 'a13', look: { skin: SKIN[2], hair: 'short', hairColor: HAIR.black, top: '#c678ff', bg: BG.orange, extra: 'glasses' } },
  { id: 'a14', look: { skin: SKIN[1], hair: 'curly', hairColor: HAIR.red, top: '#f5f5f7', bg: BG.lime, extra: 'none' } },
  { id: 'a15', look: { skin: SKIN[5], hair: 'short', hairColor: HAIR.black, top: '#c8f31d', bg: BG.purple, extra: 'cap' } },
  { id: 'a16', look: { skin: SKIN[3], hair: 'long', hairColor: HAIR.dark, top: '#4ea8ff', bg: BG.orange, extra: 'headband' } },
]

const byId = (id?: string) => AVATARS.find((a) => a.id === id)

/** Pick a stable preset from any string (the account id), for users who never chose one. */
export function defaultAvatar(seed: string) {
  let h = 0
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return AVATARS[h % AVATARS.length].id
}

const shade = (hex: string, f: number) => {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.max(0, Math.min(255, Math.round(v * f))))
  return `rgb(${c.join(',')})`
}

function HairBack({ look }: { look: Look }) {
  if (look.hair !== 'long') return null
  return <path d="M17 46 C14.5 27 20 13 32 13 C44 13 49.5 27 47 46 C45 49 42 49 41 46 L41 30 L23 30 L23 46 C22 49 19 49 17 46 Z" fill={look.hairColor} />
}

function HairFront({ look }: { look: Look }) {
  const c = look.hairColor
  switch (look.hair) {
    case 'short':
      return <path d="M19.5 30 C19 18 25 13.5 32 13.5 C40 13.5 45 18 44.5 30 C43 24.5 40.5 21.5 36.5 21 C31 23 25.5 22.5 22.5 21.2 C20.8 24 20 27 19.5 30 Z" fill={c} />
    case 'buzz':
      return <path d="M20.3 26.5 C20.8 18.5 25.8 15.2 32 15.2 C38.2 15.2 43.2 18.5 43.7 26.5 C40 21.6 24 21.6 20.3 26.5 Z" fill={c} opacity={0.9} />
    case 'long':
      return <path d="M20 29 C20 18 25.5 14 32 14 C38.5 14 44 18 44 29 C41 23 36 21.5 33 19 C30 22.5 24.5 24 20 29 Z" fill={c} />
    case 'bun':
      return (
        <>
          <circle cx="32" cy="11" r="5.5" fill={c} />
          <path d="M19.8 28 C19.8 18.5 25 14.5 32 14.5 C39 14.5 44.2 18.5 44.2 28 C41 22.5 36 21 32 21 C28 21 23 22.5 19.8 28 Z" fill={c} />
        </>
      )
    case 'curly':
      return (
        <g fill={c}>
          {[
            [20, 26], [21, 20], [25, 16], [30, 14], [35, 14], [40, 16], [43.5, 20], [44.5, 26],
            [23.5, 21.5], [28, 18.5], [33, 18], [38, 19.5], [41.5, 23],
          ].map(([x, y], i) => (
            <circle key={i} cx={x} cy={y} r={4.6} />
          ))}
        </g>
      )
    case 'spiky':
      return <path d="M19.5 29.5 L18.5 20 L23 21.5 L23.5 13.5 L28 18 L31 10.5 L34 17 L38.5 12.5 L39.5 19 L45 18 L44.5 29.5 C42.5 23.5 38 21.5 32 21.5 C26 21.5 21.8 23.5 19.5 29.5 Z" fill={c} />
    case 'side':
      return <path d="M19.5 31 C18 19 24 13 33 13.5 C41 14 46 19 44.5 31 C44 25.5 42.3 22.5 40 21.2 C35 22.2 27.5 20.5 24.3 17.2 C22 21 20.2 25 19.5 31 Z" fill={c} />
    default:
      return null
  }
}

function Extra({ look }: { look: Look }) {
  switch (look.extra) {
    case 'headband':
      return (
        <g fill="#c8f31d">
          <path d="M19.7 23.6 C26 20.8 38 20.8 44.3 23.6 L44.1 27.2 C38 24.6 26 24.6 19.9 27.2 Z" />
          <path d="M43.6 24.6 L51.5 21.2 L50 26.4 Z" />
          <path d="M43.6 26 L50.6 29.6 L46.8 31 Z" />
          <rect x="30" y="22.6" width="4" height="3.4" rx="0.8" fill="#0e0e0a" opacity={0.35} />
        </g>
      )
    case 'glasses':
      return (
        <g fill="none" stroke="#0e0e0a" strokeWidth="1.3">
          <rect x="22.4" y="28" width="8.2" height="6.4" rx="2.6" fill="rgba(255,255,255,0.18)" />
          <rect x="33.4" y="28" width="8.2" height="6.4" rx="2.6" fill="rgba(255,255,255,0.18)" />
          <path d="M30.6 30.6 C31.6 29.8 32.4 29.8 33.4 30.6" />
        </g>
      )
    case 'cap':
      return (
        <g>
          <path d="M19 26 C19 16 25 12 32 12 C39 12 45 16 45 26 Z" fill={look.top === '#f5f5f7' ? '#26262c' : look.top} />
          <path d="M17.5 26 C24 23.4 40 23.4 46.5 26 C46.5 28.2 40 27.6 32 27.6 C24 27.6 17.5 28.2 17.5 26 Z" fill={shade(look.top === '#f5f5f7' ? '#26262c' : look.top, 0.75)} />
          <circle cx="32" cy="12.6" r="1.4" fill={shade(look.top === '#f5f5f7' ? '#26262c' : look.top, 0.75)} />
        </g>
      )
    case 'beard':
      return <path d="M20.4 32 C20.6 41.5 25.5 46 32 46 C38.5 46 43.4 41.5 43.6 32 C42.4 37 39.6 39.6 35.5 39.6 C33.5 38.2 30.5 38.2 28.5 39.6 C24.4 39.6 21.6 37 20.4 32 Z" fill={look.hairColor} />
    case 'earrings':
      return (
        <g fill="#f2c94c">
          <circle cx="20" cy="35.4" r="1.4" />
          <circle cx="44" cy="35.4" r="1.4" />
        </g>
      )
    default:
      return null
  }
}

/** One avatar preset as an SVG. `label` names it for screen readers; omit to hide it (decorative). */
export function AvatarArt({ id, size = 30, label }: { id: string; size?: number; label?: string }) {
  const clip = useId()
  const look = (byId(id) ?? AVATARS[0]).look
  const skinShadow = shade(look.skin, 0.86)
  const bearded = look.extra === 'beard'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <clipPath id={clip}>
          <circle cx="32" cy="32" r="32" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="64" height="64" fill={look.bg} />
        <HairBack look={look} />
        {/* shoulders and neck */}
        <path d="M9 66 C9 53 19.5 47.5 32 47.5 C44.5 47.5 55 53 55 66 Z" fill={look.top} />
        <path d="M26 48.4 C28 51.6 36 51.6 38 48.4" fill="none" stroke={shade(look.top, 0.7)} strokeWidth="1.4" strokeLinecap="round" />
        <rect x="27.8" y="39" width="8.4" height="10" rx="3" fill={skinShadow} />
        {/* head */}
        <circle cx="20" cy="31.5" r="3.2" fill={skinShadow} />
        <circle cx="44" cy="31.5" r="3.2" fill={skinShadow} />
        <ellipse cx="32" cy="30" rx="12.2" ry="14.2" fill={look.skin} />
        <HairFront look={look} />
        {/* face */}
        <g stroke="#2a1a12" strokeWidth="1.3" strokeLinecap="round" fill="none" opacity={0.85}>
          <path d="M24.8 26.8 C26 26 27.6 26 28.8 26.6" />
          <path d="M35.2 26.6 C36.4 26 38 26 39.2 26.8" />
        </g>
        <ellipse cx="26.8" cy="31.2" rx="1.7" ry="2.1" fill="#1a1210" />
        <ellipse cx="37.2" cy="31.2" rx="1.7" ry="2.1" fill="#1a1210" />
        <circle cx="27.4" cy="30.5" r="0.6" fill="#fff" />
        <circle cx="37.8" cy="30.5" r="0.6" fill="#fff" />
        <circle cx="24.4" cy="35.6" r="2" fill="#ff7a59" opacity={0.22} />
        <circle cx="39.6" cy="35.6" r="2" fill="#ff7a59" opacity={0.22} />
        <path d="M31 33.6 C31.6 34.3 32.4 34.3 33 33.6" fill="none" stroke={shade(look.skin, 0.7)} strokeWidth="1.1" strokeLinecap="round" />
        <Extra look={look} />
        <path d="M28.2 37.4 C30.4 39.8 33.6 39.8 35.8 37.4" fill="none" stroke={bearded ? '#f5e6d8' : '#5a2a1c'} strokeWidth="1.4" strokeLinecap="round" />
      </g>
    </svg>
  )
}

/** The signed-in user's picture, at any size. */
export function UserAvatar({ user, size = 30 }: { user: Pick<User, 'id' | 'name' | 'avatar' | 'picture'>; size?: number }) {
  if (!user.avatar && user.picture)
    return <img className="avatar-img" src={user.picture} width={size} height={size} alt="" referrerPolicy="no-referrer" />
  return <AvatarArt id={user.avatar || defaultAvatar(user.id)} size={size} />
}

/** Grid to choose a preset (or keep the Google photo). `value` '' means the Google photo. */
export function AvatarPicker({ value, onChange, picture }: { value: string; onChange: (id: string) => void; picture?: string }) {
  return (
    <div className="avatar-grid" role="radiogroup" aria-label={t('Profile picture')}>
      {picture && (
        <button type="button" role="radio" aria-checked={value === ''} className={value === '' ? 'on' : ''} onClick={() => onChange('')} aria-label={t('Google photo')} title={t('Google photo')}>
          <img className="avatar-img" src={picture} width={56} height={56} alt="" referrerPolicy="no-referrer" />
        </button>
      )}
      {AVATARS.map((a, i) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={value === a.id}
          className={value === a.id ? 'on' : ''}
          onClick={() => onChange(a.id)}
          aria-label={t('Character {n}', { n: i + 1 })}
        >
          <AvatarArt id={a.id} size={56} />
        </button>
      ))}
    </div>
  )
}
