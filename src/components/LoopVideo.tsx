// A short decorative loop. It plays only while on screen, has a pause button (WCAG 2.2.2),
// and shows the still picture instead for people who have asked for reduced motion.
import { PauseRegular as Pause, PlayRegular as Play } from '@mingcute/react/core-regular'
import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

type Props = { src: string; poster: string; still: string; className?: string; width: number; height: number }

export default function LoopVideo({ src, poster, still, className, width, height }: Props) {
  const ref = useRef<HTMLVideoElement>(null)
  const userPaused = useRef(false)
  const [reduced, setReduced] = useState(reduceMotion)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  // Play while visible, pause when scrolled away (saves battery and data).
  useEffect(() => {
    const v = ref.current
    if (!v || typeof IntersectionObserver !== 'function') return
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && !userPaused.current) void v.play().catch(() => {})
        else if (!e.isIntersecting) v.pause()
      },
      { threshold: 0.25 },
    )
    io.observe(v)
    return () => io.disconnect()
  }, [reduced])

  if (reduced) return <img className={className} src={still} alt="" width={width} height={height} loading="lazy" decoding="async" />

  const toggle = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) {
      userPaused.current = false
      void v.play()
    } else {
      userPaused.current = true
      v.pause()
    }
  }

  return (
    <div className={`loop-video ${className ?? ''}`}>
      <video
        ref={ref}
        src={src}
        poster={poster}
        width={width}
        height={height}
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button type="button" className="loop-toggle" onClick={toggle} aria-label={playing ? t('Pause animation') : t('Play animation')}>
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </button>
    </div>
  )
}
