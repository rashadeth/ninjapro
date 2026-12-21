const BLADE = 'M12.6 15.6 L14.6 3.4 C17.6 7.6 20.6 10.6 25 11.6 L17 17 Z'

/** Brand mark: a four-blade throwing star with hooked blades, so it reads as spinning. */
export default function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo">
      <rect width="32" height="32" rx="8" fill="#c8f31d" />
      <g fill="#000">
        {[0, 90, 180, 270].map((r) => (
          <path key={r} d={BLADE} transform={`rotate(${r} 16 16)`} />
        ))}
      </g>
      <circle cx="16" cy="16" r="2.1" fill="#c8f31d" />
    </svg>
  )
}
