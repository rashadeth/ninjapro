// A short decorative loop that plays on its own, with a pause button (WCAG 2.2.2) and a
// still picture instead for people who have asked their device for reduced motion.
import { PauseRegular as Pause, PlayRegular as Play } from '@mingcute/react/core-regular'
import { useEffect, useRef, useState } from 'react'
import { t } from '../lib/i18n'

const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches

export default function LoopVideo({ src, poster, still, className }: { src: string; poster: string; still: string; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null)
  const [reduced, setReduced] = useState(reduceMotion)
  const [playing, setPlaying] = useState(true)

  useEffect(() => {
    if (typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-reduced-motion: reduce)')
    const on = () => setReduced(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])

  if (reduced) return <img className={className} src={still} alt="" loading="lazy" decoding="async" />

  const toggle = () => {
    const v = ref.current
    if (!v) return
    if (v.paused) void v.play()
    else v.pause()
  }

  return (
    <div className={`loop-video ${className ?? ''}`}>
      <video
        ref={ref}
        src={src}
        poster={poster}
        autoPlay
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
